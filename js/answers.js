/* ==========================================================================
   Answer upload — teachers paste or upload CSV / JSON to fill question answers.
   Flow: file → parse → match each row to a question → preview → upload.
   Nothing is written until the preview is confirmed.
   ========================================================================== */

/* ------------------------------------------------------------------ parsing */

/* RFC-4180-ish CSV: quoted fields, escaped quotes, embedded newlines, CRLF,
   BOM and a comma/semicolon/tab delimiter that is auto-detected. */
function parseCSV(text) {
  let src = String(text).replace(/^\uFEFF/, '');
  if (!src.trim()) return { header: [], rows: [] };

  const firstLine = src.slice(0, src.indexOf('\n') === -1 ? src.length : src.indexOf('\n'));
  const counts = { ',': (firstLine.match(/,/g) || []).length, ';': (firstLine.match(/;/g) || []).length, '\t': (firstLine.match(/\t/g) || []).length };
  const delim = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][1] > 0
    ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] : ',';

  const records = [];
  let field = '', row = [], inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') { inQuotes = true; continue; }
    if (ch === delim) { row.push(field); field = ''; continue; }
    if (ch === '\r') continue;
    if (ch === '\n') { row.push(field); records.push(row); row = []; field = ''; continue; }
    field += ch;
  }
  if (field.length || row.length) { row.push(field); records.push(row); }

  const clean = records.filter(r => r.some(c => String(c).trim() !== ''));
  if (!clean.length) return { header: [], rows: [] };
  const header = clean[0].map(h => String(h).trim());
  const rows = clean.slice(1).map(cells => {
    const o = {};
    header.forEach((h, i) => { o[h] = cells[i] === undefined ? '' : String(cells[i]).trim(); });
    return o;
  });
  return { header, rows, delim };
}

/* Accepts a JSON array, {"answers": [...]}, or {"<question id>": "answer"} */
function parseAnswersJSON(text) {
  const raw = JSON.parse(text);
  if (Array.isArray(raw)) return raw;
  if (raw && Array.isArray(raw.answers)) return raw.answers;
  if (raw && Array.isArray(raw.questions)) return raw.questions;
  if (raw && typeof raw === 'object') {
    /* { "t1-q-1": "answer text", ... } */
    return Object.entries(raw).map(([id, v]) => (typeof v === 'string'
      ? { id, answer_bn: v }
      : { id, ...(v || {}) }));
  }
  throw new Error('JSON ফরম্যাট বোঝা যায়নি');
}

/* Column aliases so people can use whatever header their sheet already has */
const COL = {
  id: ['id', 'question_id', 'questionid', 'qid', 'প্রশ্ন আইডি'],
  q_no: ['q_no', 'qno', 'no', 'number', 'ক্রম', 'নম্বর', 'sl', 'sl_no', 'serial'],
  answer_bn: ['answer_bn', 'answer', 'উত্তর', 'answer_bangla', 'bangla_answer', 'ans'],
  answer_en: ['answer_en', 'english_answer', 'answer_english', 'ans_en'],
  question_bn: ['question_bn', 'question', 'প্রশ্ন', 'question_bangla'],
  question_type: ['question_type', 'base_type', 'type', 'প্রশ্নের ধরন', 'ধরন'],
  subject_id: ['subject_id', 'subject', 'বিষয়', 'trade_id'],
  chapter_id: ['chapter_id', 'chapter', 'অধ্যায়', 'chapter_num'],
};

function pickCol(obj, keys) {
  for (const k of keys) {
    const hit = Object.keys(obj).find(h => h.toLowerCase().trim() === k);
    if (hit !== undefined && String(obj[hit]).trim() !== '') return String(obj[hit]).trim();
  }
  return '';
}

/* A type is optional. A plain base type permits both ordinary and extra
   questions; an extra-prefixed type explicitly selects the extra variant. */
function answerTypeFilter(value) {
  const raw = String(value || '').trim().toLocaleLowerCase();
  if (!raw) return null;
  const normal = raw.replace(/\s+/g, ' ');
  for (const [key, meta] of Object.entries(TYPE)) {
    const names = [key, meta.label, meta.short, meta.section].filter(Boolean).map(x => x.toLocaleLowerCase());
    if (names.includes(normal)) return q => q.base_type === key;
    const extraNames = [`extra:${key}`, `অতিরিক্ত ${meta.label}`, `অতিরিক্ত ${meta.short}`, meta.extraSection]
      .filter(Boolean).map(x => x.toLocaleLowerCase());
    if (extraNames.includes(normal)) return q => q.base_type === key && q.is_extra;
  }
  return false;
}

/* ------------------------------------------------------------------ replace policy
   What to do when the question already has an answer:
     'empty'  — only fill gaps, never touch existing answers (default)
     'all'    — replace every answer in the file
     'pick'   — replace only the rows you tick in the preview
   The policy lives in T.answers.mode, is chosen in the preview, and is applied
   both when the preview is painted and when the upload runs — so what the table
   says is exactly what gets written. */
const OVERWRITE_MODES = {
  empty: { label: 'শুধু খালি উত্তর পূরণ করুন', hint: 'যেসব প্রশ্নে আগে থেকেই উত্তর আছে সেগুলো বদলাবে না' },
  all:   { label: 'সব উত্তর প্রতিস্থাপন করুন', hint: 'ফাইলের প্রতিটি উত্তর দিয়ে আগের উত্তরগুলো বদলে যাবে' },
  pick:  { label: 'বেছে নেওয়া উত্তর প্রতিস্থাপন করুন', hint: 'টেবিলে যে সারিগুলো টিক দেবেন, শুধু সেগুলো বদলাবে' },
};
/* Row-level outcomes. 'exists' is the only one the replace policy can change. */
const ROW_STATE = {
  ready:       { label: 'প্রস্তুত', cls: 'green' },
  replace:     { label: 'প্রতিস্থাপন হবে', cls: 'gold' },
  exists:      { label: 'আগে থেকেই উত্তর আছে', cls: 'gray' },
  not_found:   { label: 'প্রশ্ন পাওয়া যায়নি', cls: 'gold' },
  unknown:     { label: 'প্রশ্ন শনাক্ত করা যায়নি', cls: 'gold' },
  no_answer:   { label: 'উত্তরে কিছু নেই', cls: 'gold' },
  type_bad:    { label: 'প্রশ্নের ধরন বোঝা যায়নি', cls: 'gold' },
  type_mismatch: { label: 'প্রশ্নের ধরন মিলছে না', cls: 'gold' },
  ambiguous:   { label: 'একাধিক প্রশ্ন মিলে গেছে — id দিন', cls: 'gold' },
};

/* Turn a parsed row into a match. `mode` decides what happens when the question
   already has an answer. Returns
   {index, row, question, answer_bn, answer_en, hasOld, old_answer, replace, state}
   where `state` is a ROW_STATE key. */
function matchAnswerRows(rows, mode = 'empty') {
  const questions = qs();
  const byId = new Map(questions.map(q => [String(q.id), q]));
  const textKey = value => String(value || '').trim();

  return rows.map((r, i) => {
    const id = pickCol(r, COL.id);
    const answer_bn = pickCol(r, COL.answer_bn);
    const answer_en = pickCol(r, COL.answer_en);
    const typeValue = pickCol(r, COL.question_type);
    const typeFilter = answerTypeFilter(typeValue);
    let q = null;
    let state = '';

    if (typeValue && !typeFilter) state = 'type_bad';
    else if (id) {
      q = byId.get(id) || null;
      if (!q) state = 'not_found';
      else if (typeFilter && !typeFilter(q)) state = 'type_mismatch';
    } else {
      let candidates = typeFilter ? questions.filter(typeFilter) : questions.slice();
      const subj = pickCol(r, COL.subject_id);
      const chapter = pickCol(r, COL.chapter_id);
      const no = pickCol(r, COL.q_no);
      if (subj) {
        const subjId = DB.store.subjects.find(s => s.id === subj || s.name_bn === subj || s.name_en === subj)?.id || subj;
        candidates = candidates.filter(x => x.subject_id === subjId);
      }
      if (chapter) candidates = candidates.filter(x => [x.chapter_id, x.chapter_num, x.chapter_title].some(value => textKey(value) === chapter));
      if (no) candidates = candidates.filter(x => String(x.q_no) === no);
      const qtext = pickCol(r, COL.question_bn);
      if (qtext) {
        const exact = candidates.filter(x => textKey(x.question_bn) === qtext);
        candidates = exact.length ? exact : candidates.filter(x => textKey(x.question_bn).startsWith(qtext.slice(0, 40)));
      } else if (!(subj && no)) candidates = [];
      if (candidates.length === 1) q = candidates[0];
      else if (candidates.length > 1) state = 'ambiguous';
    }

    if (!state && !q) state = 'unknown';
    if (!state && !answer_bn && !answer_en) state = 'no_answer';

    /* an existing answer is only a blocker when the policy says "keep it" */
    const hasOld = !!(q && ((q.answer_bn || '').trim() || (q.answer_en || '').trim()));
    let replace = false;
    if (!state && hasOld) {
      if (mode === 'all') { replace = true; state = 'replace'; }
      else if (mode === 'pick') { replace = false; state = 'exists'; }
      else state = 'exists';
    }
    if (!state) state = 'ready';

    return {
      index: i + 1, row: r, question: q || null, answer_bn, answer_en, state,
      hasOld, replace,
      old_answer: hasOld ? (q.answer_bn || q.answer_en || '') : '',
      /* '' means "nothing in the way" — used by scripts/test-answer-type.cjs */
      get reason() { return (this.state === 'ready' || this.state === 'replace') ? '' : (ROW_STATE[this.state]?.label || ''); },
    };
  });
}

/* Apply a policy change to rows that are already matched (no re-parse needed). */
function reapplyAnswerMode(matched, mode) {
  matched.forEach(r => {
    if (!r.question) return;
    if (!r.hasOld) return;                 // gaps are always written
    if (mode === 'all') { r.replace = true; r.state = 'replace'; }
    else if (mode === 'pick') { r.state = r.replace ? 'replace' : 'exists'; }   // ticks decide
    else { r.replace = false; r.state = 'exists'; }
  });
}

/* Does this row get written under the current policy? */
function answerRowWrites(r) {
  if (!r.question || !(r.answer_bn || r.answer_en)) return false;
  if (!r.hasOld) return true;
  return T.answers.mode === 'all' || (T.answers.mode === 'pick' && !!r.replace);
}

/* ------------------------------------------------------------------ upload */

async function uploadAnswers(rows, { onProgress, mode = 'empty' } = {}) {
  /* Only the rows the policy allows may be sent — that keeps p_overwrite
     accurate for 'pick', where some rows replace and others must not. */
  const usable = rows.filter(r => answerRowWritesFor(r, mode));
  const payload = usable.map(r => ({
    id: r.question.id,
    answer_bn: r.answer_bn || null,
    answer_en: r.answer_en || null,
  }));
  /* rows the preview rejected (unknown question / no answer text) */
  const unmatched = rows.filter(r => !r.question || !(r.answer_bn || r.answer_en)).length;
  if (!payload.length) return { updated: 0, skipped: 0, not_found: 0, unmatched, chunks: 0 };

  const CHUNK = 100;
  const total = { updated: 0, skipped: 0, not_found: 0, unmatched, chunks: 0 };
  for (let i = 0; i < payload.length; i += CHUNK) {
    const slice = payload.slice(i, i + CHUNK);
    const { data, error } = await AUTH.client.rpc('bulk_answers', {
      p_rows: slice,
      p_overwrite: mode === 'all' || mode === 'pick',
    });
    if (error) throw error;
    const res = Array.isArray(data) ? data[0] : data;
    total.updated += Number(res?.updated || 0);
    total.skipped += Number(res?.skipped || 0);
    total.not_found += Number(res?.not_found || 0);
    total.chunks++;
    if (onProgress) onProgress(Math.min(payload.length, i + CHUNK), payload.length);
  }
  await DB.refreshBank();
  return total;
}

/* Same test as answerRowWrites(), but with an explicit policy (used by the
   upload so the mode and the row set can never drift apart). */
function answerRowWritesFor(r, mode) {
  if (!r.question || !(r.answer_bn || r.answer_en)) return false;
  if (!r.hasOld) return true;
  return mode === 'all' || (mode === 'pick' && !!r.replace);
}

/* ------------------------------------------------------------------ UI */

/* Upload page state. `mode` is the replace policy chosen in the preview.
   Assigned defensively so the module also loads under the plain-node test
   harness, where T starts as a bare object. */
T.answers = T.answers || { mode: 'empty' };
if (!T.answers.mode) T.answers.mode = 'empty';

function renderAnswerUpload() {
  if (!staffGate(false)) return;
  $('#view').innerHTML = `
    <div class="view-head"><div><h1>${ic('file-import')} উত্তর আপলোড</h1>
      <p class="muted" style="margin:0">CSV বা JSON ফাইল দিয়ে একসাথে অনেক প্রশ্নের উত্তর দিন</p></div>
      <div class="row"><button class="btn" onclick="go('questions')">${ic('list-check')} প্রশ্ন তালিকা</button>
        <button class="btn" id="au-template">${ic('download')} টেমপ্লেট</button></div></div>

    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
      <div class="card">
        <h3>${ic('upload')} ফাইল বাছাই</h3>
        <label class="dropzone" id="au-drop">
          <span class="big">${ic('file-import')}</span>
          <b>CSV বা JSON ফাইল এখানে ছাড়ুন</b>
          <span class="small muted">অথবা ক্লিক করে বাছাই করুন · সর্বোচ্চ ২ MB</span>
          <input type="file" id="au-file" accept=".csv,.json,.txt,text/csv,application/json" class="hidden">
        </label>
        <label class="f">অথবা সরাসরি পেস্ট করুন</label>
        <textarea class="input" id="au-text" rows="6" placeholder="id,answer&#10;t1-q-1,ইলেকট্রিসিটি হলো…"></textarea>
        <div class="row-end mt"><button class="btn primary" id="au-parse">${ic('eye')} যাচাই করুন</button></div>
      </div>

      <div class="card">
        <h3>${ic('circle-info')} ফরম্যাট</h3>
        <p class="small muted">প্রথম লাইনটি হেডার। কলামের নাম যা খুশি হতে পারে — নিচের যেকোনো একটি ব্যবহার করুন:</p>
        <table class="table small">
          <thead><tr><th>কলাম</th><th>বিকল্প নাম</th></tr></thead>
          <tbody>
            <tr><td><b>id</b></td><td class="muted">question_id, qid</td></tr>
            <tr><td><b>answer_bn</b></td><td class="muted">answer, উত্তর</td></tr>
            <tr><td><b>answer_en</b></td><td class="muted">english_answer</td></tr>
            <tr><td><b>q_no</b> + <b>subject_id</b></td><td class="muted">id না থাকলে এটি দিয়ে মেলানো হয়</td></tr>
            <tr><td><b>question_bn</b></td><td class="muted">id না থাকলে প্রশ্নের লেখা দিয়ে মেলানো হয়</td></tr>
            <tr><td><b>question_type</b></td><td class="muted">প্রশ্নের ধরন, base_type, type, ধরন — ঐচ্ছিক</td></tr>
          </tbody>
        </table>
        <p class="small muted">প্রশ্নের ধরনে অতি সংক্ষিপ্ত, সংক্ষিপ্ত, রচনামূলক, ব্যবহারিক (Practical), নৈর্ব্যক্তিক (MCQ) বা অতিরিক্ত ধরন লিখুন। ধরন প্রশ্ন শনাক্ত করতে সাহায্য করে; প্রশ্নের ধরন পরিবর্তন করে না। পুরোনো ফাইলেও কাজ করবে।</p>
        <p class="small muted">JSON: <code>[]</code> অ্যারে, <code>{"answers":[…]}</code> অথবা <code>{"t1-q-1":"উত্তর"}</code>।</p>
        <p class="small muted" style="margin-top:.8rem">${ic('arrows-rotate')} <b>আগের উত্তর থাকলে?</b>
          যাচাইয়ের পর সিদ্ধান্ত নিতে পারবেন — শুধু খালি উত্তর পূরণ, সব প্রতিস্থাপন, অথবা টেবিল থেকে বেছে বেছে প্রতিস্থাপন।</p>
      </div>
    </div>

    <div id="au-preview" class="mt"></div>`;

  $('#au-template').onclick = downloadAnswerTemplate;

  const fileInput = $('#au-file');
  $('#au-drop').onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const f = fileInput.files[0];
    if (f) await handleAnswerFile(f);
  };
  ['dragover', 'dragenter'].forEach(ev => $('#au-drop').addEventListener(ev, e => {
    e.preventDefault(); $('#au-drop').classList.add('over');
  }));
  ['dragleave', 'drop'].forEach(ev => $('#au-drop').addEventListener(ev, e => {
    e.preventDefault(); $('#au-drop').classList.remove('over');
  }));
  $('#au-drop').addEventListener('drop', async e => {
    const f = e.dataTransfer.files[0];
    if (f) await handleAnswerFile(f);
  });
  $('#au-parse').onclick = () => {
    const text = $('#au-text').value.trim();
    if (!text) return toast('ফাইল বাছাই করুন বা টেক্সট পেস্ট করুন', 'err');
    parseAndPreview(text, /^\s*[[{]/.test(text) ? 'json' : 'csv');
  };
}

async function handleAnswerFile(file) {
  if (file.size > 2 * 1024 * 1024) return toast('ফাইল ২ MB-এর বেশি', 'err');
  const text = await file.text();
  const kind = /\.json$/i.test(file.name) ? 'json' : 'csv';
  parseAndPreview(text, kind);
}

function parseAndPreview(text, kind) {
  let rows = [];
  const done = LOADER.start('ফাইল পড়া হচ্ছে…');
  try {
    if (kind === 'json') rows = parseAnswersJSON(text);
    else {
      const csv = parseCSV(text);
      if (!csv.rows.length) throw new Error('CSV-তে কোনো ডেটা সারি নেই');
      rows = csv.rows;
    }
  } catch (e) {
    done();
    return toast('পড়া যায়নি: ' + (e.message || e), 'err');
  }
  done();

  const matched = matchAnswerRows(rows, T.answers.mode);
  paintAnswerPreview(matched);
}

/* Counts for the preview badges, given the current policy and ticks. */
function answerPreviewCounts(matched) {
  const withText = matched.filter(r => r.question && (r.answer_bn || r.answer_en));
  const willWrite = withText.filter(r => answerRowWrites(r));
  const replacing = willWrite.filter(r => r.hasOld).length;
  const filling = willWrite.length - replacing;
  const skipped = withText.length - willWrite.length;
  const unmatched = matched.length - withText.length;
  return { willWrite: willWrite.length, replacing, filling, skipped, unmatched };
}

function paintAnswerPreview(matched) {
  const box = $('#au-preview');
  const stats = answerPreviewCounts(matched);
  const mode = T.answers.mode;
  const existing = matched.filter(r => r.hasOld && r.question && (r.answer_bn || r.answer_en)).length;
  const showTicks = mode === 'pick';

  box.innerHTML = `<div class="card">
    <div class="spread">
      <h3 style="margin:0">${ic('list-check')} যাচাইয়ের ফলাফল</h3>
      <div class="row">
        <span class="badge green">${num(stats.willWrite)} প্রস্তুত</span>
        ${stats.replacing ? `<span class="badge gold">${num(stats.replacing)} প্রতিস্থাপন</span>` : ''}
        ${stats.skipped ? `<span class="badge gray">${num(stats.skipped)} বাদ যাবে</span>` : ''}
      </div>
    </div>

    ${existing ? `<div class="replace-box">
      <p class="replace-h">${ic('arrows-rotate')} আগে থেকেই উত্তর আছে এমন ${num(existing)}টি প্রশ্ন পাওয়া গেছে — কী করবেন?</p>
      <div class="replace-modes" role="radiogroup" aria-label="প্রতিস্থাপন নীতি">
        ${Object.entries(OVERWRITE_MODES).map(([k, v]) => `
          <label class="replace-opt ${mode === k ? 'on' : ''}">
            <input type="radio" name="au-mode" value="${k}" ${mode === k ? 'checked' : ''}>
            <span><b>${esc(v.label)}</b><span class="tiny muted">${esc(v.hint)}</span></span>
          </label>`).join('')}
      </div>
      ${mode === 'pick' ? `<div class="row" style="gap:.4rem;margin-top:.5rem">
        <button class="btn sm ghost" id="au-pick-all">${ic('check-double')} সবগুলো টিক দিন</button>
        <button class="btn sm ghost" id="au-pick-none">${ic('xmark')} টিক সরান</button>
      </div>` : ''}
    </div>` : ''}

    <div class="table-wrap mt">
      <table class="table">
        <thead><tr>${showTicks ? '<th></th>' : ''}<th>#</th><th>প্রশ্ন</th><th>ধরন</th><th>নতুন উত্তর</th><th>পুরোনো উত্তর</th><th>অবস্থা</th></tr></thead>
        <tbody>${matched.slice(0, 200).map(r => {
          const writes = answerRowWrites(r);
          const st = ROW_STATE[r.state] || ROW_STATE.ready;
          return `<tr class="${writes ? '' : 'muted'}">
            ${showTicks ? `<td>${r.hasOld ? `<input type="checkbox" data-pick="${r.index}" ${r.replace ? 'checked' : ''} aria-label="সারি ${r.index} প্রতিস্থাপন">` : ''}</td>` : ''}
            <td>${num(r.index)}</td>
            <td>${r.question ? esc(r.question.question_bn.slice(0, 70)) : `<span class="tiny">${esc(pickCol(r.row, COL.id) || '—')}</span>`}</td>
            <td class="tiny muted">${esc(r.question ? typeLabel(r.question) : pickCol(r.row, COL.question_type) || '—')}</td>
            <td>${esc((r.__newText || (r.__newText = answerText(r.answer_bn || r.answer_en))).slice(0, 60))}${(r.__newText || '').length > 60 ? '…' : ''}</td>
            <td class="tiny muted">${r.old_answer ? esc((r.__oldText || (r.__oldText = answerText(r.old_answer))).slice(0, 45)) + ((r.__oldText || '').length > 45 ? '…' : '') : '—'}</td>
            <td><span class="badge ${st.cls}">${esc(st.label)}</span></td>
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>
    ${matched.length > 200 ? `<p class="tiny muted">প্রথম ২০০টি দেখানো হচ্ছে (মোট ${num(matched.length)})।</p>` : ''}
    <div class="row-end mt">
      <button class="btn ghost" id="au-cancel">বাতিল</button>
      <button class="btn primary" id="au-upload" ${stats.willWrite ? '' : 'disabled'}>
        ${ic('cloud-arrow-up')} ${num(stats.willWrite)}টি উত্তর ${stats.replacing ? 'লিখুন (প্রতিস্থাপনসহ)' : 'আপলোড করুন'}
      </button>
    </div>
  </div>`;

  $('#au-cancel').onclick = () => { box.innerHTML = ''; };

  /* switching the policy repaints the same table; nothing is written yet */
  box.querySelectorAll('input[name="au-mode"]').forEach(el => {
    el.onchange = () => {
      T.answers.mode = el.value;
      matched.forEach(r => { r.replace = false; });   // pick starts from nothing ticked
      reapplyAnswerMode(matched, el.value);
      paintAnswerPreview(matched);
    };
  });
  const all = box.querySelector('#au-pick-all');
  const none = box.querySelector('#au-pick-none');
  if (all) all.onclick = () => { matched.forEach(r => { if (r.hasOld) r.replace = true; }); reapplyAnswerMode(matched, 'pick'); paintAnswerPreview(matched); };
  if (none) none.onclick = () => { matched.forEach(r => { if (r.hasOld) r.replace = false; }); reapplyAnswerMode(matched, 'pick'); paintAnswerPreview(matched); };
  box.querySelectorAll('[data-pick]').forEach(cb => {
    cb.onchange = () => {
      const row = matched.find(r => r.index === Number(cb.dataset.pick));
      if (row) row.replace = cb.checked;
      reapplyAnswerMode(matched, 'pick');
      paintAnswerPreview(matched);
    };
  });

  const btn = $('#au-upload');
  if (stats.willWrite) btn.onclick = () => doUploadAnswers(matched, btn);
}

async function doUploadAnswers(matched, btn) {
  const stats = answerPreviewCounts(matched);
  btn.disabled = true;
  const done = LOADER.start(`${toBn(stats.willWrite)}টি উত্তর আপলোড হচ্ছে…`);
  try {
    const res = await uploadAnswers(matched, { mode: T.answers.mode, onProgress: () => {} });
    done();
    const parts = [
      res.updated ? `${toBn(res.updated)}টি সংরক্ষিত` : '',
      stats.replacing ? `তন্মধ্যে ${toBn(Math.min(res.updated, stats.replacing))}টি প্রতিস্থাপিত` : '',
      res.skipped ? `${toBn(res.skipped)}টি আগের উত্তর থাকায় বাদ` : '',
      res.not_found ? `${toBn(res.not_found)}টি প্রশ্ন পাওয়া যায়নি` : '',
      res.unmatched ? `${toBn(res.unmatched)}টি সারি বাদ গেছে` : '',
    ].filter(Boolean).join(' · ') || 'কিছু আপডেট হয়নি';
    if (res.updated) {
      DB.forgetAnswer();          // the detail modal must not show the old text
      toast(parts, 'ok');
      go('questions');
    } else toast(parts, 'err');
  } catch (e) {
    done();
    console.error(e);
    const msg = e.message || String(e);
    toast(/permission|policy|not allowed/i.test(msg)
      ? 'অনুমতি নেই — অ্যাডমিন অথবা শিক্ষক হিসেবে সাইন ইন করুন'
      : 'আপলোড ব্যর্থ: ' + msg, 'err');
    btn.disabled = false;
  }
}

/* A ready-to-fill sheet with the current questions, so teachers just add
   answers in the answer_bn column and upload it back. */
function downloadAnswerTemplate() {
  const rows = qs().map(q => ({
    id: q.id,
    subject: subj(q.subject_id)?.name_bn || q.subject_id,
    chapter: q.chapter_title || '',
    q_no: q.q_no,
    question_type: typeLabel(q),
    question_bn: q.question_bn,
    answer_bn: q.answer_bn || '',
  }));
  download('answers-template.csv', toCSV(rows, ['id', 'subject', 'chapter', 'q_no', 'question_type', 'question_bn', 'answer_bn']), 'text/csv;charset=utf-8');
  toast('টেমপ্লেট ডাউনলোড হয়েছে — answer_bn কলাম পূরণ করে আপলোড করুন', 'ok');
}

function toCSV(rows, cols) {
  const cell = v => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
}
