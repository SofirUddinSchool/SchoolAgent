/* ==========================================================================
   Teacher area — Dashboard (question & answer management), Lesson plans,
   Class tools (routine, attendance, marks, notices), Question editor.
   Everything here needs a signed-in account; the admin tools need role admin.
   ========================================================================== */
const T = {
  q: { subject: 'all', status: 'all', answers: 'all', search: '', page: 0, size: 25, sort: 'chapter' },
  lesson: null,           // lesson currently open in the editor
  tool: 'routine',        // active class-tool tab
};

const PB_PER_PAGE = 25;
const sbq = (table) => AUTH.client.from(table);

function staffGate(adminOnly) {
  if (!AUTH.isSignedIn()) {
    $('#view').innerHTML = `<div class="view-head"><h1>${ic('lock')} সাইন ইন দরকার</h1></div>
      <div class="card empty"><span class="big">${ic('right-to-bracket')}</span><b>এই অংশটি শিক্ষকদের জন্য</b>
      <p class="muted">সাইন ইন করলে লেসন প্ল্যান ও ক্লাস টুলস ব্যবহার করতে পারবেন।</p>
      <div class="row" style="justify-content:center"><button class="btn primary" onclick="AUTH_UI.open('in')">সাইন ইন</button>
      <button class="btn" onclick="AUTH_UI.open('up')">অ্যাকাউন্ট খুলুন</button></div></div>`;
    return false;
  }
  if (adminOnly && !AUTH.isAdmin()) {
    $('#view').innerHTML = `<div class="view-head"><h1>${ic('shield-halved')} অনুমতি নেই</h1></div>
      <div class="card empty"><span class="big">${ic('circle-xmark')}</span><b>অ্যাডমিন অ্যাক্সেস দরকার</b>
      <p class="muted">প্রশ্ন ও উত্তর ব্যবস্থাপনা শুধু অ্যাডমিন করতে পারেন। আপনার অ্যাকাউন্টের ভূমিকা: <b>${esc(AUTH.profile?.role || 'teacher')}</b></p>
      <button class="btn" onclick="go('account')">অ্যাকাউন্ট দেখুন</button></div>`;
    return false;
  }
  return true;
}

/* ========================================================== DASHBOARD */
async function renderDashboard() {
  if (!staffGate(true)) return;
  showSkeleton('dashboard');
  $('#view').innerHTML = SKELETON.view('dashboard');

  const done = LOADER.start('ড্যাশবোর্ড লোড হচ্ছে…');
  try {
    const [counts, perSubject, lessons, records] = await Promise.all([
      fetchDashboardCounts(),
      fetchAnswerProgress(),
      sbq('lesson_plans').select('id,title,status,updated_at,class_name').order('updated_at', { ascending: false }).limit(5),
      sbq('teacher_records').select('kind,record_date,title,class_name').order('created_at', { ascending: false }).limit(5),
    ]);
    $('#view').innerHTML = dashboardMarkup(counts, perSubject, lessons.data || [], records.data || []);
    bindDashboard();
  } catch (e) {
    console.error(e);
    $('#view').innerHTML = `<div class="card empty"><span class="big">${ic('triangle-exclamation')}</span>
      <b>ড্যাশবোর্ড লোড হয়নি</b><p class="muted">${esc(e.message || '')}</p>
      <button class="btn" onclick="renderDashboard()">আবার চেষ্টা করুন</button></div>`;
  } finally { done(); }
}

async function fetchDashboardCounts() {
  const head = { count: 'exact', head: true };
  const [all, answered, board, top, custom, drafts] = await Promise.all([
    sbq('questions').select('id', head),
    sbq('questions').select('id', head).not('answer_bn', 'is', null),
    sbq('questions').select('id', head).gt('board_count', 0),
    sbq('questions').select('id', head).eq('importance_tier', 'top'),
    sbq('questions').select('id', head).neq('source', 'bank'),
    sbq('questions').select('id', head).neq('status', 'published'),
  ]);
  return {
    total: all.count || 0, answered: answered.count || 0, board: board.count || 0,
    top: top.count || 0, custom: custom.count || 0, drafts: drafts.count || 0,
  };
}

async function fetchAnswerProgress() {
  const { data } = await sbq('v_answer_progress').select('*').order('total', { ascending: false });
  return data || [];
}

function dashboardMarkup(c, perSubject, lessons, records) {
  const pct = c.total ? Math.round(c.answered / c.total * 100) : 0;
  return `
  <div class="view-head"><div><h1>${ic('gauge')} ড্যাশবোর্ড</h1>
    <p class="muted" style="margin:0">প্রশ্ন, উত্তর ও কনটেন্ট ব্যবস্থাপনা — <b>${esc(AUTH.displayName())}</b></p></div>
    <div class="row"><button class="btn" onclick="go('bank')">${ic('book-open')} ব্যাংক দেখুন</button>
      <button class="btn primary" onclick="openQuestionEditor()">${ic('circle-plus')} নতুন প্রশ্ন</button></div></div>

  <div class="grid stat-grid">
    <div class="card stat"><span class="ic">${ic('book-open')}</span><div class="num">${num(c.total)}</div><div class="lbl">মোট প্রশ্ন</div></div>
    <div class="card stat"><span class="ic">${ic('clipboard-check')}</span><div class="num">${num(c.answered)}</div><div class="lbl">উত্তর লেখা হয়েছে</div></div>
    <div class="card stat"><span class="ic">${ic('triangle-exclamation')}</span><div class="num">${num(c.total - c.answered)}</div><div class="lbl">উত্তর বাকি</div></div>
    <div class="card stat"><span class="ic">${ic('bullseye')}</span><div class="num">${num(c.board)}</div><div class="lbl">বোর্ড প্রশ্ন</div></div>
    <div class="card stat"><span class="ic">${ic('star')}</span><div class="num">${num(c.top)}</div><div class="lbl">অতি গুরুত্বপূর্ণ</div></div>
    <div class="card stat"><span class="ic">${ic('file-pen')}</span><div class="num">${num(c.custom)}</div><div class="lbl">নিজস্ব প্রশ্ন</div></div>
  </div>

  <div class="card mt">
    <div class="spread"><h3 style="margin:0">${ic('chart-line')} উত্তর লেখার অগ্রগতি</h3>
      <b>${num(pct)}%</b></div>
    <div class="progress mt"><i style="width:${pct}%"></i></div>
    <div class="bars mt">
      ${perSubject.map(s => `<div class="bar-row"><span class="small">${esc(s.name_bn)}</span>
        <div class="bar-track"><div class="bar-fill green" style="width:${s.total ? Math.round(s.answered / s.total * 100) : 0}%"></div></div>
        <b class="tiny">${num(s.answered)}/${num(s.total)}</b></div>`).join('')}
    </div>
  </div>

  <div class="grid mt" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
    <div class="card"><div class="spread"><h3 style="margin:0">${ic('book-open-reader')} সাম্প্রতিক লেসন প্ল্যান</h3>
      <button class="btn sm" onclick="go('lessons')">সব দেখুন</button></div>
      ${lessons.length ? lessons.map(l => `<div class="row spread list-row">
        <span><b class="small">${esc(l.title)}</b><br><span class="tiny muted">${esc(l.class_name || '')} · ${timeAgo(l.updated_at)}</span></span>
        <span class="badge ${l.status === 'ready' ? 'green' : l.status === 'taught' ? '' : 'gray'}">${l.status === 'ready' ? 'প্রস্তুত' : l.status === 'taught' ? 'পড়ানো হয়েছে' : 'খসড়া'}</span>
      </div>`).join('') : '<p class="muted small">এখনো কোনো লেসন প্ল্যান নেই।</p>'}
      <div class="row-end mt"><button class="btn primary sm" onclick="newLesson()">${ic('circle-plus')} নতুন লেসন প্ল্যান</button></div>
    </div>

    <div class="card"><div class="spread"><h3 style="margin:0">${ic('clipboard-list')} ক্লাস টুলস</h3>
      <button class="btn sm" onclick="go('tools')">খুলুন</button></div>
      ${records.length ? records.map(r => `<div class="row spread list-row">
        <span class="small">${esc(r.title || r.kind)}</span>
        <span class="tiny muted">${esc(r.class_name || '')} · ${fmtDate(r.record_date)}</span>
      </div>`).join('') : '<p class="muted small">রুটিন, উপস্থিতি বা নম্বর এখনো যোগ করা হয়নি।</p>'}
      <div class="row mt"><button class="btn sm" onclick="go('tools')">${ic('calendar-days')} রুটিন</button>
        <button class="btn sm" onclick="T.tool='attendance';go('tools')">${ic('clipboard-check')} উপস্থিতি</button>
        <button class="btn sm" onclick="T.tool='marks';go('tools')">${ic('square-poll-vertical')} নম্বর</button></div>
    </div>
  </div>

  <div class="card mt">
    <div class="spread"><h3 style="margin:0">${ic('list-check')} প্রশ্ন ও উত্তর ব্যবস্থাপনা</h3>
      <button class="btn sm primary" onclick="go('questions')">সম্পাদনা শুরু করুন</button></div>
    <p class="muted small">যেসব প্রশ্নের উত্তর এখনো লেখা হয়নি সেগুলো এখান থেকে ফিল্টার করে একটার পর একটা লিখে ফেলুন — সব Supabase-এ সংরক্ষিত হবে।</p>
    <div class="row">
      <button class="btn sm" onclick="T.q.answers='missing';go('questions')">${ic('triangle-exclamation')} উত্তর বাকি (${num(c.total - c.answered)})</button>
      <button class="btn sm" onclick="T.q.status='needs_review';go('questions')">${ic('circle-exclamation')} পর্যালোচনা দরকার</button>
      <button class="btn sm" onclick="T.q.answers='all';go('questions')">${ic('book-open')} সব প্রশ্ন</button>
      <button class="btn sm primary" onclick="go('answers')">${ic('file-import')} CSV/JSON থেকে উত্তর আপলোড</button>
    </div>
  </div>`;
}

function bindDashboard() {
  // charts need no handlers; kept for future drill-downs
}

/* ========================================================== QUESTION MANAGER */
async function renderQuestions() {
  if (!staffGate(true)) return;
  const f = T.q;
  $('#view').innerHTML = `
    <div class="view-head"><div><h1>${ic('list-check')} প্রশ্ন ও উত্তর</h1>
      <p class="muted" style="margin:0">সম্পাদনা সরাসরি Supabase-এ সংরক্ষিত হয়</p></div>
      <div class="row"><button class="btn" onclick="go('dashboard')">${ic('arrow-left')} ড্যাশবোর্ড</button>
      <button class="btn primary" onclick="openQuestionEditor()">${ic('circle-plus')} নতুন প্রশ্ন</button></div></div>

    <div class="card mb">
      <div class="filters">
        <select class="input" id="qm-subject"><option value="all">সব বিষয়</option>
          ${DB.store.subjects.map(s => `<option value="${esc(s.id)}" ${f.subject === s.id ? 'selected' : ''}>${esc(s.name_bn)}</option>`).join('')}</select>
        <select class="input" id="qm-answers">
          <option value="all" ${f.answers === 'all' ? 'selected' : ''}>সব উত্তর</option>
          <option value="missing" ${f.answers === 'missing' ? 'selected' : ''}>উত্তর বাকি</option>
          <option value="has" ${f.answers === 'has' ? 'selected' : ''}>উত্তর আছে</option>
        </select>
        <select class="input" id="qm-status">
          <option value="all" ${f.status === 'all' ? 'selected' : ''}>সব স্ট্যাটাস</option>
          <option value="published" ${f.status === 'published' ? 'selected' : ''}>প্রকাশিত</option>
          <option value="draft" ${f.status === 'draft' ? 'selected' : ''}>খসড়া</option>
          <option value="needs_review" ${f.status === 'needs_review' ? 'selected' : ''}>পর্যালোচনা</option>
        </select>
        <input class="input" id="qm-search" placeholder="প্রশ্ন খুঁজুন…" value="${esc(f.search)}" style="min-width:180px">
        <button class="btn" id="qm-go">${ic('magnifying-glass')} খুঁজুন</button>
      </div>
    </div>

    <div id="qm-list"></div>`;
  $('#qm-subject').onchange = e => { T.q.subject = e.target.value; T.q.page = 0; loadQuestionPage(); };
  $('#qm-answers').onchange = e => { T.q.answers = e.target.value; T.q.page = 0; loadQuestionPage(); };
  $('#qm-status').onchange = e => { T.q.status = e.target.value; T.q.page = 0; loadQuestionPage(); };
  $('#qm-search').onkeydown = e => { if (e.key === 'Enter') { T.q.search = e.target.value.trim(); T.q.page = 0; loadQuestionPage(); } };
  $('#qm-go').onclick = () => { T.q.search = $('#qm-search').value.trim(); T.q.page = 0; loadQuestionPage(); };
  await loadQuestionPage();
}

async function loadQuestionPage() {
  const f = T.q;
  const box = $('#qm-list');
  if (!box) return;
  RICH_EDITOR.destroyAll();          // the list (and its editors) is about to be replaced
  box.innerHTML = `<div class="card skl-card">${Array.from({ length: 4 }, () => SKELETON.card()).join('')}</div>`;
  const done = LOADER.start('প্রশ্ন আনা হচ্ছে…');
  try {
    let q = sbq('questions').select('*', { count: 'exact' })
      .order('chapter_num', { ascending: true }).order('q_no', { ascending: true })
      .range(f.page * f.size, f.page * f.size + f.size - 1);
    if (f.subject !== 'all') q = q.eq('subject_id', f.subject);
    if (f.status !== 'all') q = q.eq('status', f.status);
    if (f.answers === 'missing') q = q.is('answer_bn', null);
    if (f.answers === 'has') q = q.not('answer_bn', 'is', null);
    if (f.search) q = q.or(`question_bn.ilike.%${f.search}%,question_en.ilike.%${f.search}%,answer_bn.ilike.%${f.search}%`);

    const { data, error, count } = await q;
    if (error) throw error;
    const total = count || 0;
    const pages = Math.max(1, Math.ceil(total / f.size));
    box.innerHTML = `
      <div class="spread mb"><span class="muted small">${num(total)}টি প্রশ্ন · পৃষ্ঠা ${num(f.page + 1)} / ${num(pages)}</span>
        <div class="row"><button class="btn sm" id="qm-prev" ${f.page === 0 ? 'disabled' : ''}>${ic('chevron-left')}</button>
        <button class="btn sm" id="qm-next" ${f.page >= pages - 1 ? 'disabled' : ''}>${ic('chevron-right')}</button></div></div>
      <div class="grid">${(data || []).map(row => qmRow(row)).join('') || emptyState('কিছু পাওয়া যায়নি', 'ফিল্টার বদলে দেখুন।')}</div>`;
    bindQuestionRows();
    const prev = $('#qm-prev'), next = $('#qm-next');
    if (prev) prev.onclick = () => { T.q.page--; loadQuestionPage(); };
    if (next) next.onclick = () => { T.q.page++; loadQuestionPage(); };
  } catch (e) {
    box.innerHTML = `<div class="card empty"><b>লোড ব্যর্থ</b><p class="muted">${esc(e.message || '')}</p></div>`;
  } finally { done(); }
}

function qmRow(r) {
  const hasAnswer = r.answer_bn && r.answer_bn.trim();
  /* answers are HTML now: show a plain-text excerpt in the list */
  const answerExcerpt = hasAnswer ? answerText(r.answer_bn) : '';
  return `<article class="card qm-row" data-id="${esc(r.id)}">
    <div class="row spread" style="align-items:flex-start">
      <div style="flex:1;min-width:0">
        <div class="row" style="gap:.4rem;margin-bottom:.35rem">
          <span class="badge ${r.status === 'published' ? 'green' : r.status === 'draft' ? 'gray' : 'gold'}">${r.status === 'published' ? 'প্রকাশিত' : r.status === 'draft' ? 'খসড়া' : 'পর্যালোচনা'}</span>
          <span class="badge gray">${esc(typeLabel(r))}</span>
          <span class="badge ${hasAnswer ? 'green' : 'gold'}">${hasAnswer ? ic('check') + ' উত্তর আছে' : ic('triangle-exclamation') + ' উত্তর বাকি'}</span>
          ${r.source !== 'bank' ? '<span class="badge">নিজস্ব</span>' : ''}
        </div>
        <p style="margin:0;font-weight:600">${esc(r.question_bn)}</p>
        ${hasAnswer ? `<p class="small muted" style="margin:.3rem 0 0"><b>উত্তর:</b> ${esc(answerExcerpt.slice(0, 180))}${answerExcerpt.length > 180 ? '…' : ''}</p>` : ''}
      </div>
      <div class="row" style="flex:none">
        <button class="icon-btn" data-act="edit" title="সম্পাদনা">${ic('pen')}</button>
        <button class="icon-btn" data-act="preview" title="দেখুন">${ic('eye')}</button>
      </div>
    </div>
    ${r.answer_bn === null || !hasAnswer ? `<div class="quick-answer mt">
        <div class="rt-host" id="qa-host-${esc(r.id)}"></div>
        <textarea class="input" rows="2" placeholder="এখানে উত্তর লিখে Ctrl+Enter চাপুন…" data-qa="${esc(r.id)}" hidden></textarea>
        <div class="row-end"><button class="btn sm primary" data-act="save-answer">${ic('floppy-disk')} উত্তর সংরক্ষণ</button></div>
      </div>` : ''}
  </article>`;
}

function bindQuestionRows() {
  $$('.qm-row').forEach(row => {
    const id = row.dataset.id;
    row.querySelector('[data-act="edit"]').onclick = () => openQuestionEditor(id);
    row.querySelector('[data-act="preview"]').onclick = () => openQuestion(id);
    const save = row.querySelector('[data-act="save-answer"]');
    const ta = row.querySelector('[data-qa]');
    if (save && ta) {
      /* the quick box is a rich-text editor too; the textarea is the fallback */
      let getHtml = () => ta.value.trim();
      const hostId = `qa-host-${id}`;
      mountAnswerEditor(hostId, {
        value: '',
        placeholder: 'এখানে উত্তর লিখুন… (ছবি, তালিকা, টেবিল যোগ করা যাবে)',
        height: 180,
      }).then(get => {
        if (!get) { ta.hidden = false; return; }
        ta.hidden = true;
        getHtml = () => { const html = get(); return html == null ? ta.value.trim() : html; };
      });
      const doSave = async () => {
        const raw = getHtml();
        if (!raw) return toast('উত্তর লিখুন', 'err');
        const val = answerHTML(raw);
        const done = LOADER.start('সংরক্ষণ হচ্ছে…');
        try {
          const { error } = await sbq('questions').update({
            answer_bn: val, status: 'published', reviewed_at: new Date().toISOString(),
            reviewed_by: AUTH.user.id, answer_updated_at: new Date().toISOString(),
          }).eq('id', id);
          if (error) throw error;
          const local = DB.store.questions.find(q => q.id === id);
          if (local) { local.answer_bn = val; local.status = 'published'; DB.saveLocal(); }
          done(); toast('উত্তর সংরক্ষিত', 'ok'); loadQuestionPage();
        } catch (e) { done(); toast(e.message || 'ব্যর্থ', 'err'); }
      };
      save.onclick = doSave;
      ta.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) doSave(); };
    }
  });
}

/* ---------------------------------------------------------- question editor */
async function openQuestionEditor(id) {
  if (!staffGate(true)) return;
  let row = null;
  const done = LOADER.start(id ? 'প্রশ্ন আনা হচ্ছে…' : '');
  if (id) {
    try { const { data } = await sbq('questions').select('*').eq('id', id).maybeSingle(); row = data; } catch {}
  }
  done();
  row = row || {
    id: '', subject_id: DB.store.subjects[0]?.id || 'trade-1', chapter_id: '', chapter_num: 1,
    base_type: 'very_short', section: 'অতি সংক্ষিপ্ত প্রশ্নোত্তর', q_no: 1,
    question_bn: '', question_en: '', answer_bn: '', answer_en: '',
    alternatives: [], board_years: [], importance_tier: 'normal', importance_score: 0,
    topic_tags: [], status: 'draft', source: 'custom', is_extra: false,
  };
  const subjects = DB.store.subjects;
  $('#modal-root').innerHTML = `<div class="overlay" data-close><div class="dialog wide" role="dialog" aria-modal="true">
    <div class="spread"><h3 style="margin:0">${ic('file-pen')} ${id ? 'প্রশ্ন সম্পাদনা' : 'নতুন প্রশ্ন'}</h3>
      <button class="icon-btn" data-x aria-label="বন্ধ">${GLYPH.cross}</button></div>

    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:.5rem">
      <label class="small">বিষয়<select class="input" id="e-subject">${subjects.map(s => `<option value="${esc(s.id)}" ${row.subject_id === s.id ? 'selected' : ''}>${esc(s.name_bn)}</option>`).join('')}</select></label>
      <label class="small">অধ্যায়<select class="input" id="e-chapter"></select></label>
      <label class="small">ধরন<select class="input" id="e-type">${Object.entries(TYPE).map(([k, v]) => `<option value="${k}" ${row.base_type === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      <label class="small">স্ট্যাটাস<select class="input" id="e-status">
        <option value="draft" ${row.status === 'draft' ? 'selected' : ''}>খসড়া</option>
        <option value="published" ${row.status === 'published' ? 'selected' : ''}>প্রকাশিত</option>
        <option value="needs_review" ${row.status === 'needs_review' ? 'selected' : ''}>পর্যালোচনা</option></select></label>
    </div>

    <label class="f">প্রশ্ন (বাংলা) *</label>
    <textarea class="input" id="e-qbn" rows="2">${esc(row.question_bn)}</textarea>
    <label class="f">প্রশ্ন (English)</label>
    <textarea class="input" id="e-qen" rows="2">${esc(row.question_en || '')}</textarea>

    <label class="f">উত্তর (বাংলা) ${IMAGE_HOST.enabled() ? `<span class="tiny muted">${ic('image')} ছবি যোগ করা যাবে</span>` : ''}</label>
    <div id="e-abn-host" class="rt-host"></div>
    <textarea class="input" id="e-abn" rows="4" placeholder="উত্তর লিখুন…" hidden>${esc(row.answer_bn || '')}</textarea>
    <label class="f">উত্তর (English)</label>
    <textarea class="input" id="e-aen" rows="2">${esc(row.answer_en || '')}</textarea>

    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:.5rem">
      <label class="small">বোর্ড সাল (কমা)<input class="input" id="e-years" value="${(row.board_years || []).join(', ')}"></label>
      <label class="small">গুরুত্ব<select class="input" id="e-tier">${Object.entries(TIER).map(([k, v]) => `<option value="${k}" ${row.importance_tier === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      <label class="small">ট্যাগ (কমা)<input class="input" id="e-tags" value="${(row.topic_tags || []).join(', ')}"></label>
    </div>
    <label class="f">বিকল্প (অথবা) — প্রতি লাইনে একটি</label>
    <textarea class="input" id="e-alts" rows="2">${(row.alternatives || []).map(a => a.text).join('\n')}</textarea>

    <div class="row-end mt">
      ${id ? `<button class="btn danger" id="e-del">${ic('trash')} মুছুন</button>` : ''}
      <button class="btn ghost" data-x>বাতিল</button>
      <button class="btn primary" id="e-save">${ic('floppy-disk')} সংরক্ষণ</button>
    </div>
  </div></div>`;

  const root = $('#modal-root');
  /* The answer box is a rich-text editor. Keep the textarea in the DOM as the
     fallback: getAnswer() reads the editor when it mounted, the textarea
     otherwise, and saving never depends on the editor being available. */
  let getAnswer = () => $('#e-abn').value.trim();
  mountAnswerEditor('e-abn-host', {
    value: row.answer_bn || '',
    placeholder: 'উত্তর লিখুন… (ছবি, তালিকা, টেবিল যোগ করা যাবে)',
    height: 260,
  }).then(get => {
    if (!get) return;                       // fallback: the textarea stays visible
    $('#e-abn').hidden = true;
    getAnswer = () => {
      const html = get();                   // '' when the editor is empty
      return html == null ? $('#e-abn').value.trim() : html;
    };
  });
  const close = () => { RICH_EDITOR.destroy('e-abn-host'); root.innerHTML = ''; };
  const fillChapters = () => {
    const sid = $('#e-subject').value;
    $('#e-chapter').innerHTML = DB.store.chapters.filter(c => c.subject_id === sid)
      .map(c => `<option value="${esc(c.id)}" data-num="${c.chapter_num}" ${row.chapter_id === c.id ? 'selected' : ''}>${esc(c.title_bn)}</option>`).join('');
  };
  fillChapters();
  $('#e-subject').onchange = fillChapters;
  root.querySelector('[data-x]').onclick = close;
  root.querySelector('[data-close]').onclick = e => { if (e.target === e.currentTarget) close(); };
  root.querySelectorAll('[data-x]').forEach(b => { if (b.tagName === 'BUTTON' && !b.classList.contains('icon-btn')) b.onclick = close; });

  $('#e-save').onclick = async () => {
    const qbn = $('#e-qbn').value.trim();
    if (!qbn) return toast('প্রশ্ন লিখুন', 'err');
    const chapEl = $('#e-chapter');
    const years = $('#e-years').value.split(',').map(x => parseInt(x.trim())).filter(Number.isFinite);
    const payload = {
      subject_id: $('#e-subject').value,
      chapter_id: chapEl.value || null,
      chapter_num: +(chapEl.selectedOptions[0]?.dataset.num || 1),
      base_type: $('#e-type').value,
      section: TYPE[$('#e-type').value]?.label || 'সাধারণ',
      status: $('#e-status').value,
      question_bn: qbn,
      question_en: $('#e-qen').value.trim() || null,
      answer_bn: (a => a ? answerHTML(a) : null)(getAnswer()),
      answer_en: $('#e-aen').value.trim() || null,
      board_years: years, board_count: years.length,
      importance_tier: $('#e-tier').value,
      topic_tags: $('#e-tags').value.split(',').map(x => x.trim()).filter(Boolean),
      alternatives: $('#e-alts').value.split('\n').map(x => x.trim()).filter(Boolean).map(text => ({ text, years: [] })),
      answer_updated_at: new Date().toISOString(),
      reviewed_by: AUTH.user.id, reviewed_at: new Date().toISOString(),
    };
    const d = LOADER.start('সংরক্ষণ হচ্ছে…');
    try {
      if (id) {
        const { error } = await sbq('questions').update(payload).eq('id', id);
        if (error) throw error;
      } else {
        payload.id = 'c-' + uid();
        payload.source = 'custom';
        payload.q_no = 999;
        const { error } = await sbq('questions').insert(payload);
        if (error) throw error;
      }
      d(); close(); toast('সংরক্ষিত', 'ok');
      T.q.page = 0;
      if ($('#qm-list')) loadQuestionPage();
      DB.refreshBank().catch(() => {});
    } catch (e) { d(); toast(e.message || 'সংরক্ষণ ব্যর্থ', 'err'); }
  };

  const del = $('#e-del');
  if (del) del.onclick = async () => {
    if (!await confirmDlg('প্রশ্ন মুছুন?', 'এই প্রশ্ন স্থায়ীভাবে মুছে যাবে।', 'মুছুন')) return;
    const d = LOADER.start('মুছে ফেলা হচ্ছে…');
    try {
      const { error } = await sbq('questions').delete().eq('id', id);
      if (error) throw error;
      d(); close(); toast('মুছে ফেলা হয়েছে'); loadQuestionPage(); DB.refreshBank().catch(() => {});
    } catch (e) { d(); toast(e.message || 'ব্যর্থ', 'err'); }
  };
}

/* ========================================================== LESSON PLANS */
async function renderLessons() {
  if (!staffGate(false)) return;
  $('#view').innerHTML = SKELETON.view('default');
  const done = LOADER.start('লেসন প্ল্যান লোড হচ্ছে…');
  try {
    const { data, error } = await sbq('lesson_plans').select('*').order('updated_at', { ascending: false });
    if (error) throw error;
    const list = data || [];
    $('#view').innerHTML = `
      <div class="view-head"><div><h1>${ic('book-open-reader')} লেসন প্ল্যান</h1>
        <p class="muted" style="margin:0">${num(list.length)}টি প্ল্যান · পাঠ পরিকল্পনা তৈরি করুন, প্রিন্ট করুন</p></div>
        <div class="row"><button class="btn" onclick="go('dashboard')">${ic('arrow-left')} ড্যাশবোর্ড</button>
        <button class="btn primary" onclick="newLesson()">${ic('circle-plus')} নতুন লেসন প্ল্যান</button></div></div>
      ${list.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">
        ${list.map(l => `<div class="card lesson-card">
          <div class="row spread"><span class="badge ${l.status === 'ready' ? 'green' : l.status === 'taught' ? '' : 'gray'}">${l.status === 'ready' ? 'প্রস্তুত' : l.status === 'taught' ? 'পড়ানো হয়েছে' : 'খসড়া'}</span>
            <span class="tiny muted">${timeAgo(l.updated_at)}</span></div>
          <h3 style="margin:.5rem 0 .2rem">${esc(l.title)}</h3>
          <p class="small muted" style="margin:0">${esc(subj(l.subject_id)?.name_bn || '—')} · ${esc(l.class_name || 'শ্রেণি নেই')} · ${num(l.duration_min || 45)} মিনিট</p>
          <p class="tiny muted" style="margin:.4rem 0">${ic('bullseye')} ${num((l.objectives || []).length)}টি উদ্দেশ্য · ${num((l.stages || []).length)}টি ধাপ</p>
          <div class="row"><button class="btn sm" data-open-lesson="${l.id}">${ic('pen')} খুলুন</button>
            <button class="btn sm ghost" data-print-lesson="${l.id}">${ic('print')} প্রিন্ট</button></div>
        </div>`).join('')}</div>`
      : `<div class="card empty"><span class="big">${ic('book-open-reader')}</span><b>এখনো কোনো লেসন প্ল্যান নেই</b>
          <p class="muted">প্রশ্নব্যাংক থেকে প্রশ্ন বেছে নিয়ে কয়েক ক্লিকে পাঠ পরিকল্পনা তৈরি করুন।</p>
          <button class="btn primary" onclick="newLesson()">শুরু করুন</button></div>`}`;
    $$('[data-open-lesson]').forEach(b => b.onclick = () => openLesson(b.dataset.openLesson));
    $$('[data-print-lesson]').forEach(b => b.onclick = async () => {
      const l = list.find(x => x.id === b.dataset.printLesson);
      printLesson(l);
    });
  } catch (e) {
    $('#view').innerHTML = `<div class="card empty"><b>লোড ব্যর্থ</b><p class="muted">${esc(e.message || '')}</p></div>`;
  } finally { done(); }
}

const LESSON_DEFAULT = () => ({
  id: null, title: '', subject_id: DB.store.subjects[0]?.id || '', chapter_id: '',
  class_name: 'নবম শ্রেণি', duration_min: 45, status: 'draft',
  objectives: ['শিক্ষার্থীরা বিষয়টির মূল ধারণা ব্যাখ্যা করতে পারবে'],
  materials: ['বোর্ড ও মার্কার', 'মাল্টিমিডিয়া প্রজেক্টর'],
  stages: [
    { name: 'সূচনা (Warm-up)', minutes: 5, teacher: 'আগের ক্লাসের প্রশ্নে আলোচনা', student: 'উত্তর দেবে', questions: [] },
    { name: 'উপস্থাপন (Presentation)', minutes: 15, teacher: 'নতুন ধারণা ব্যাখ্যা', student: 'নোট নেবে', questions: [] },
    { name: 'অনুশীলন (Practice)', minutes: 15, teacher: 'প্রশ্ন ছুড়ে দেবে', student: 'দলে আলোচনা করবে', questions: [] },
    { name: 'মূল্যায়ন (Assessment)', minutes: 8, teacher: 'প্রশ্নপত্র দেবে', student: 'লিখে উত্তর দেবে', questions: [] },
    { name: 'গৃহকর্ম (Homework)', minutes: 2, teacher: 'বাড়ির কাজ দেবে', student: 'লিখে আনবে', questions: [] },
  ],
  homework: '', notes: '',
});

async function newLesson() {
  if (!staffGate(false)) return;
  T.lesson = LESSON_DEFAULT();
  openLessonEditor();
}

async function openLesson(id) {
  if (!staffGate(false)) return;
  const done = LOADER.start('লেসন প্ল্যান আনা হচ্ছে…');
  try {
    const { data, error } = await sbq('lesson_plans').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    T.lesson = data || LESSON_DEFAULT();
    done();
    openLessonEditor();
  } catch (e) { done(); toast(e.message || 'লোড ব্যর্থ', 'err'); }
}

function openLessonEditor() {
  const L = T.lesson;
  const chapters = DB.store.chapters.filter(c => c.subject_id === L.subject_id);
  $('#view').innerHTML = `
    <div class="view-head"><div><h1>${ic('book-open-reader')} ${L.id ? 'লেসন প্ল্যান সম্পাদনা' : 'নতুন লেসন প্ল্যান'}</h1>
      <p class="muted" style="margin:0">লক্ষ্য, ধাপ ও প্রশ্ন — সব এক জায়গায়</p></div>
      <div class="row"><button class="btn" onclick="go('lessons')">${ic('arrow-left')} ফিরুন</button>
        <button class="btn" id="l-print">${ic('print')} প্রিন্ট</button>
        <button class="btn primary" id="l-save">${ic('floppy-disk')} সংরক্ষণ</button></div></div>

    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
      <div class="card">
        <label class="f">শিরোনাম *</label>
        <input class="input" id="l-title" value="${esc(L.title)}" placeholder="যেমন: সেন্সর ও অ্যাকচুয়েটর পরিচিতি">
        <label class="f">বিষয়</label>
        <select class="input" id="l-subject">${DB.store.subjects.map(s => `<option value="${esc(s.id)}" ${L.subject_id === s.id ? 'selected' : ''}>${esc(s.name_bn)}</option>`).join('')}</select>
        <label class="f">অধ্যায়</label>
        <select class="input" id="l-chapter"><option value="">(সম্পূর্ণ বিষয়)</option>
          ${chapters.map(c => `<option value="${esc(c.id)}" ${L.chapter_id === c.id ? 'selected' : ''}>${esc(c.title_bn)}</option>`).join('')}</select>
        <div class="grid" style="grid-template-columns:1fr 1fr;gap:.5rem">
          <label class="small">শ্রেণি<input class="input" id="l-class" value="${esc(L.class_name || '')}"></label>
          <label class="small">সময় (মিনিট)<input class="input" type="number" id="l-dur" value="${L.duration_min || 45}"></label>
        </div>
        <label class="f">স্ট্যাটাস</label>
        <select class="input" id="l-status">
          <option value="draft" ${L.status === 'draft' ? 'selected' : ''}>খসড়া</option>
          <option value="ready" ${L.status === 'ready' ? 'selected' : ''}>প্রস্তুত</option>
          <option value="taught" ${L.status === 'taught' ? 'selected' : ''}>পড়ানো হয়েছে</option></select>
      </div>

      <div class="card">
        <h3>${ic('bullseye')} শিখনফল</h3>
        <div id="l-objectives"></div>
        <button class="btn sm ghost mt" id="l-add-obj">${ic('circle-plus')} শিখনফল যোগ</button>
        <h3 class="mt">${ic('layer-group')} উপকরণ</h3>
        <div id="l-materials"></div>
        <button class="btn sm ghost mt" id="l-add-mat">${ic('circle-plus')} উপকরণ যোগ</button>
      </div>
    </div>

    <div class="card mt">
      <div class="spread"><h3 style="margin:0">${ic('rectangle-list')} পাঠের ধাপ</h3>
        <button class="btn sm" id="l-add-stage">${ic('circle-plus')} ধাপ যোগ</button></div>
      <div id="l-stages" class="mt"></div>
    </div>

    <div class="grid mt" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
      <div class="card"><h3>${ic('house')} বাড়ির কাজ</h3><textarea class="input" id="l-hw" rows="3">${esc(L.homework || '')}</textarea></div>
      <div class="card"><h3>${ic('note-sticky')} শিক্ষকের নোট</h3><textarea class="input" id="l-notes" rows="3">${esc(L.notes || '')}</textarea></div>
    </div>`;

  const paintLists = () => {
    $('#l-objectives').innerHTML = L.objectives.map((o, i) => `<div class="row" style="margin-bottom:.4rem">
      <span class="tiny muted">${num(i + 1)}.</span><input class="input" data-obj="${i}" value="${esc(o)}">
      <button class="icon-btn" data-rmobj="${i}" aria-label="মুছুন">${GLYPH.cross}</button></div>`).join('');
    $('#l-materials').innerHTML = L.materials.map((m, i) => `<div class="row" style="margin-bottom:.4rem">
      <input class="input" data-mat="${i}" value="${esc(m)}">
      <button class="icon-btn" data-rmmat="${i}" aria-label="মুছুন">${GLYPH.cross}</button></div>`).join('');
    $('#l-stages').innerHTML = L.stages.map((s, i) => `<div class="stage" data-stage="${i}">
        <div class="row" style="margin-bottom:.4rem">
          <input class="input" style="flex:1" data-sname="${i}" value="${esc(s.name)}">
          <input class="input" type="number" style="width:88px" data-smin="${i}" value="${s.minutes}" title="মিনিট">
          <button class="icon-btn" data-rmstage="${i}" aria-label="মুছুন">${GLYPH.cross}</button>
        </div>
        <div class="grid" style="grid-template-columns:1fr 1fr;gap:.4rem">
          <input class="input" data-steacher="${i}" value="${esc(s.teacher || '')}" placeholder="শিক্ষকের কাজ">
          <input class="input" data-sstudent="${i}" value="${esc(s.student || '')}" placeholder="শিক্ষার্থীর কাজ">
        </div>
        <div class="row mt"><button class="btn sm ghost" data-spick="${i}">${ic('book-open')} প্রশ্ন যোগ (${num((s.questions || []).length)})</button>
          <span class="tiny muted">${(s.questions || []).map(id => esc(qById(id)?.question_bn?.slice(0, 28) || '')).filter(Boolean).join(' · ')}</span></div>
      </div>`).join('');
    $$('[data-obj]').forEach(i => i.oninput = () => L.objectives[+i.dataset.obj] = i.value);
    $$('[data-mat]').forEach(i => i.oninput = () => L.materials[+i.dataset.mat] = i.value);
    $$('[data-sname]').forEach(i => i.oninput = () => L.stages[+i.dataset.sname].name = i.value);
    $$('[data-smin]').forEach(i => i.oninput = () => L.stages[+i.dataset.smin].minutes = +i.value || 0);
    $$('[data-steacher]').forEach(i => i.oninput = () => L.stages[+i.dataset.steacher].teacher = i.value);
    $$('[data-sstudent]').forEach(i => i.oninput = () => L.stages[+i.dataset.sstudent].student = i.value);
    $$('[data-rmobj]').forEach(b => b.onclick = () => { L.objectives.splice(+b.dataset.rmobj, 1); paintLists(); });
    $$('[data-rmmat]').forEach(b => b.onclick = () => { L.materials.splice(+b.dataset.rmmat, 1); paintLists(); });
    $$('[data-rmstage]').forEach(b => b.onclick = () => { L.stages.splice(+b.dataset.rmstage, 1); paintLists(); });
    $$('[data-spick]').forEach(b => b.onclick = () => pickQuestionsForStage(+b.dataset.spick));
  };
  paintLists();

  $('#l-add-obj').onclick = () => { L.objectives.push(''); paintLists(); };
  $('#l-add-mat').onclick = () => { L.materials.push(''); paintLists(); };
  $('#l-add-stage').onclick = () => { L.stages.push({ name: 'নতুন ধাপ', minutes: 5, teacher: '', student: '', questions: [] }); paintLists(); };
  $('#l-subject').onchange = e => {
    L.subject_id = e.target.value; L.chapter_id = '';
    $('#l-chapter').innerHTML = `<option value="">(সম্পূর্ণ বিষয়)</option>` + DB.store.chapters.filter(c => c.subject_id === L.subject_id)
      .map(c => `<option value="${esc(c.id)}">${esc(c.title_bn)}</option>`).join('');
  };
  $('#l-save').onclick = saveLesson;
  $('#l-print').onclick = () => printLesson(collectLesson());
  window.__collectLesson = collectLesson;

  function collectLesson() {
    return {
      ...L,
      title: $('#l-title').value.trim(),
      class_name: $('#l-class').value.trim(),
      duration_min: +$('#l-dur').value || 45,
      chapter_id: $('#l-chapter').value || null,
      status: $('#l-status').value,
      homework: $('#l-hw').value.trim(),
      notes: $('#l-notes').value.trim(),
    };
  }
}

async function saveLesson() {
  const L = window.__collectLesson ? window.__collectLesson() : T.lesson;
  if (!L.title) return toast('শিরোনাম দিন', 'err');
  const payload = {
    title: L.title, subject_id: L.subject_id || null, chapter_id: L.chapter_id || null,
    class_name: L.class_name, duration_min: L.duration_min, status: L.status,
    objectives: L.objectives.filter(Boolean), materials: L.materials.filter(Boolean),
    stages: L.stages, homework: L.homework, notes: L.notes, owner_id: AUTH.user.id,
  };
  const done = LOADER.start('সংরক্ষণ হচ্ছে…');
  try {
    if (T.lesson.id) {
      const { error } = await sbq('lesson_plans').update(payload).eq('id', T.lesson.id);
      if (error) throw error;
    } else {
      const { data, error } = await sbq('lesson_plans').insert(payload).select().single();
      if (error) throw error;
      T.lesson.id = data.id;
    }
    done(); toast('লেসন প্ল্যান সংরক্ষিত', 'ok'); go('lessons');
  } catch (e) { done(); toast(e.message || 'সংরক্ষণ ব্যর্থ', 'err'); }
}

/* pick bank questions for a lesson stage */
function pickQuestionsForStage(stageIdx) {
  const L = T.lesson;
  const stage = L.stages[stageIdx];
  const chosen = new Set(stage.questions || []);
  const pool = qs().filter(q => !L.subject_id || q.subject_id === L.subject_id);
  $('#modal-root').innerHTML = `<div class="overlay" data-close><div class="dialog wide">
    <div class="spread"><h3 style="margin:0">${ic('book-open')} প্রশ্ন বাছাই — ${esc(stage.name)}</h3>
      <button class="icon-btn" data-x aria-label="বন্ধ">${GLYPH.cross}</button></div>
    <input class="input mt" id="pk-search" placeholder="খুঁজুন…">
    <div id="pk-list" class="pick-list mt"></div>
    <div class="row-end mt"><span class="tiny muted" id="pk-count"></span>
      <button class="btn" data-x>বাতিল</button><button class="btn primary" id="pk-ok">যোগ করুন</button></div>
  </div></div>`;
  const root = $('#modal-root');
  const close = () => root.innerHTML = '';
  const paint = (term = '') => {
    const terms = searchTerms(term);
    const rows = pool.filter(q => matchesSearch(q, terms)).slice(0, 60);
    $('#pk-list').innerHTML = rows.map(q => `<label class="pick-row ${chosen.has(q.id) ? 'on' : ''}">
        <input type="checkbox" value="${esc(q.id)}" ${chosen.has(q.id) ? 'checked' : ''}>
        <span class="small">${esc(q.question_bn)}</span></label>`).join('') || '<p class="muted small">পাওয়া যায়নি</p>';
    $$('#pk-list input').forEach(cb => cb.onchange = () => {
      cb.checked ? chosen.add(cb.value) : chosen.delete(cb.value);
      cb.closest('.pick-row').classList.toggle('on', cb.checked);
      $('#pk-count').textContent = `${toBn(chosen.size)}টি নির্বাচিত`;
    });
    $('#pk-count').textContent = `${toBn(chosen.size)}টি নির্বাচিত`;
  };
  paint();
  $('#pk-search').oninput = debounce(e => paint(e.target.value.trim()), 200);
  root.querySelector('[data-x]').onclick = close;
  root.querySelector('[data-close]').onclick = e => { if (e.target === e.currentTarget) close(); };
  root.querySelectorAll('[data-x]').forEach(b => { if (b.tagName === 'BUTTON' && !b.classList.contains('icon-btn')) b.onclick = close; });
  $('#pk-ok').onclick = () => {
    L.stages[stageIdx].questions = [...chosen];
    close();
    openLessonEditor();
    toast(`${toBn(chosen.size)}টি প্রশ্ন যোগ হয়েছে`, 'ok');
  };
}

function printLesson(L) {
  if (!L || !L.title) return toast('আগে সংরক্ষণ করুন', 'err');
  const totalMin = L.stages.reduce((a, s) => a + (+s.minutes || 0), 0);
  $('#print-sheet').innerHTML = `
    <div class="print-head">
      <h1>${esc(L.title)}</h1>
      <p><b>বিষয়:</b> ${esc(subj(L.subject_id)?.name_bn || '')} &nbsp;|&nbsp;
         <b>শ্রেণি:</b> ${esc(L.class_name || '')} &nbsp;|&nbsp;
         <b>সময়:</b> ${num(L.duration_min || 45)} মিনিট</p>
    </div>
    ${L.objectives.length ? `<h3>শিখনফল</h3><ol>${L.objectives.map(o => `<li>${esc(o)}</li>`).join('')}</ol>` : ''}
    ${L.materials.length ? `<h3>উপকরণ</h3><p>${L.materials.map(esc).join(' · ')}</p>` : ''}
    <h3>পাঠ পরিকল্পনা</h3>
    <table class="print-table"><thead><tr><th>ধাপ</th><th>সময়</th><th>শিক্ষকের কাজ</th><th>শিক্ষার্থীর কাজ</th></tr></thead>
    <tbody>${L.stages.map(s => `<tr><td>${esc(s.name)}</td><td>${num(s.minutes)} মিনিট</td>
      <td>${esc(s.teacher || '')}</td><td>${esc(s.student || '')}</td></tr>`).join('')}
      <tr><td colspan="1"><b>মোট</b></td><td><b>${num(totalMin)} মিনিট</b></td><td colspan="2"></td></tr></tbody></table>
    ${L.stages.some(s => (s.questions || []).length) ? `<h3>প্রশ্ন</h3>${L.stages.filter(s => (s.questions || []).length).map(s =>
        `<p><b>${esc(s.name)}</b></p><ol>${s.questions.map(id => qById(id)).filter(Boolean).map(q => `<li>${esc(q.question_bn)}</li>`).join('')}</ol>`).join('')}` : ''}
    ${L.homework ? `<h3>বাড়ির কাজ</h3><p>${esc(L.homework)}</p>` : ''}
    <p class="tiny" style="margin-top:18px">My School · Teacher Assistant দিয়ে তৈরি</p>`;
  window.print();
}

/* ========================================================== CLASS TOOLS */
const TOOL_DEFS = {
  routine: { label: 'রুটিন', icon: 'calendar-days' },
  attendance: { label: 'উপস্থিতি', icon: 'clipboard-check' },
  marks: { label: 'নম্বর', icon: 'square-poll-vertical' },
  notice: { label: 'নোটিশ', icon: 'envelope' },
};

async function renderTools() {
  if (!staffGate(false)) return;
  const kind = T.tool;
  $('#view').innerHTML = `
    <div class="view-head"><div><h1>${ic('chalkboard-user')} ক্লাস টুলস</h1>
      <p class="muted" style="margin:0">রুটিন, উপস্থিতি, নম্বর ও নোটিশ — সব Supabase-এ</p></div>
      <button class="btn" onclick="go('dashboard')">${ic('arrow-left')} ড্যাশবোর্ড</button></div>
    <div class="chip-row mb">
      ${Object.entries(TOOL_DEFS).map(([k, v]) => `<button class="chip ${kind === k ? 'on' : ''}" data-tool="${k}">${ic(v.icon)} ${v.label}</button>`).join('')}
    </div>
    <div id="tool-body"></div>`;
  $$('#view [data-tool]').forEach(b => b.onclick = () => { T.tool = b.dataset.tool; renderTools(); });
  const body = $('#tool-body');
  body.innerHTML = `<div class="card skl-card">${SKELETON.card()}${SKELETON.card()}</div>`;
  const done = LOADER.start('লোড হচ্ছে…');
  try {
    const { data } = await sbq('teacher_records').select('*').eq('kind', kind).order('created_at', { ascending: false });
    done();
    body.innerHTML = toolMarkup(kind, data || []);
    bindTool(kind, data || []);
  } catch (e) { done(); body.innerHTML = `<div class="card empty"><b>লোড ব্যর্থ</b><p class="muted">${esc(e.message || '')}</p></div>`; }
}

function toolMarkup(kind, rows) {
  if (kind === 'routine') {
    const days = ['শনিবার', 'রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার'];
    const periods = ['১ম', '২য়', '৩য়', '৪র্থ', '৫ম', '৬ষ্ঠ'];
    const cell = (d, p) => {
      const r = rows.find(x => x.payload?.day === d && x.payload?.period === p);
      return `<td><button class="routine-cell" data-cell="${d}|${p}">${r ? esc(r.payload.subject || r.title || '') : '<span class="muted">+</span>'}</button></td>`;
    };
    return `<div class="card"><div class="spread mb"><h3 style="margin:0">${ic('calendar-days')} সাপ্তাহিক রুটিন</h3>
        <button class="btn sm" id="routine-add">${ic('circle-plus')} ক্লাস যোগ</button></div>
      <div class="table-wrap"><table class="table routine-table">
        <thead><tr><th>দিন</th>${periods.map(p => `<th>${p} ঘণ্টা</th>`).join('')}</tr></thead>
        <tbody>${days.map(d => `<tr><th>${d}</th>${periods.map(p => cell(d, p)).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <p class="tiny muted">কোনো ঘরে চাপ দিয়ে বিষয়/শিক্ষক বসান।</p></div>`;
  }
  if (kind === 'attendance') {
    const students = rows.filter(r => r.title);
    return `<div class="card"><div class="spread mb"><h3 style="margin:0">${ic('clipboard-check')} উপস্থিতি</h3>
        <div class="row"><span class="badge">${num(students.length)}টি রেকর্ড</span></div></div>
      <div class="row mb"><input class="input" id="att-class" placeholder="শ্রেণি (যেমন নবম)" style="max-width:220px">
        <input class="input" id="att-names" placeholder="শিক্ষার্থীর নাম, কমা দিয়ে" style="flex:1">
        <button class="btn primary" id="att-save">${ic('floppy-disk')} আজকের উপস্থিতি</button></div>
      ${students.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>শ্রেণি</th><th>তারিখ</th><th>উপস্থিত</th><th>অনুপস্থিত</th></tr></thead>
        <tbody>${students.map(r => `<tr><td>${esc(r.class_name || '')}</td><td>${fmtDate(r.record_date)}</td>
          <td>${num((r.payload?.present || []).length)}</td><td>${num((r.payload?.absent || []).length)}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="muted small">এখনো উপস্থিতি নেওয়া হয়নি।</p>'}
      </div>`;
  }
  if (kind === 'marks') {
    return `<div class="card"><div class="spread mb"><h3 style="margin:0">${ic('square-poll-vertical')} নম্বর শিট</h3></div>
      <div class="grid" style="grid-template-columns:1fr 1fr;gap:.5rem">
        <label class="small">শ্রেণি<input class="input" id="mk-class" placeholder="নবম"></label>
        <label class="small">পরীক্ষা<input class="input" id="mk-exam" placeholder="বার্ষিক"></label>
      </div>
      <label class="f">নম্বরের তালিকা (প্রতি লাইনে: নাম, নম্বর)</label>
      <textarea class="input" id="mk-rows" rows="6" placeholder="রহিম, 85&#10;করিম, 72"></textarea>
      <div class="row-end mt"><button class="btn primary" id="mk-save">${ic('floppy-disk')} সংরক্ষণ</button></div>
      ${rows.length ? `<div class="table-wrap mt"><table class="table"><thead><tr><th>পরীক্ষা</th><th>শ্রেণি</th><th>শিক্ষার্থী</th><th>গড়</th><th>সর্বোচ্চ</th></tr></thead>
        <tbody>${rows.map(r => { const m = (r.payload?.scores || []).map(s => +s.mark || 0);
          const avg = m.length ? Math.round(m.reduce((a, b) => a + b, 0) / m.length) : 0;
          return `<tr><td>${esc(r.title || '')}</td><td>${esc(r.class_name || '')}</td><td>${num(m.length)}</td>
            <td>${num(avg)}</td><td>${num(m.length ? Math.max(...m) : 0)}</td></tr>`; }).join('')}</tbody></table></div>`
        : '<p class="muted small mt">এখনো নম্বর নেই।</p>'}
      </div>`;
  }
  return `<div class="card"><div class="spread mb"><h3 style="margin:0">${ic('envelope')} নোটিশ বোর্ড</h3></div>
    <label class="f">নোটিশ লিখুন</label><textarea class="input" id="nt-text" rows="3" placeholder="আগামীকাল অভিভাবক সভা…"></textarea>
    <div class="row-end mt"><button class="btn primary" id="nt-save">${ic('floppy-disk')} প্রকাশ করুন</button></div>
    <div class="mt">${rows.map(r => `<div class="notice"><div class="spread"><b>${esc(r.title || '')}</b>
      <span class="tiny muted">${fmtDate(r.record_date)}</span></div>
      <p class="small" style="margin:.3rem 0 0">${esc(r.payload?.body || '')}</p></div>`).join('') || '<p class="muted small">কোনো নোটিশ নেই।</p>'}</div>
  </div>`;
}

function bindTool(kind, rows) {
  const save = async payload => {
    const done = LOADER.start('সংরক্ষণ হচ্ছে…');
    try {
      const { error } = await sbq('teacher_records').insert({ ...payload, kind, owner_id: AUTH.user.id });
      if (error) throw error;
      done(); toast('সংরক্ষিত', 'ok'); renderTools();
    } catch (e) { done(); toast(e.message || 'ব্যর্থ', 'err'); }
  };
  if (kind === 'routine') {
    $$('[data-cell]').forEach(b => b.onclick = async () => {
      const [day, period] = b.dataset.cell.split('|');
      const existing = rows.find(x => x.payload?.day === day && x.payload?.period === period);
      const subject = prompt(`${day} · ${period} ঘণ্টা — বিষয়`, existing?.payload?.subject || '');
      if (subject === null) return;
      const class_name = existing?.class_name || prompt('শ্রেণি', 'নবম') || '';
      if (existing) {
        const { error } = await sbq('teacher_records').update({ title: subject, payload: { ...existing.payload, subject }, class_name }).eq('id', existing.id);
        if (error) return toast(error.message, 'err');
        toast('আপডেট হয়েছে', 'ok'); renderTools();
      } else {
        await save({ title: subject, class_name, payload: { day, period, subject } });
      }
    });
  }
  if (kind === 'attendance') {
    $('#att-save').onclick = () => {
      const names = $('#att-names').value.split(',').map(s => s.trim()).filter(Boolean);
      if (!names.length) return toast('শিক্ষার্থীর নাম দিন', 'err');
      save({ title: `উপস্থিতি — ${names.length} জন`, class_name: $('#att-class').value.trim(),
        payload: { present: names, absent: [] } });
    };
  }
  if (kind === 'marks') {
    $('#mk-save').onclick = () => {
      const scores = $('#mk-rows').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        const [name, mark] = l.split(',');
        return { name: (name || '').trim(), mark: +(mark || 0) };
      });
      if (!scores.length) return toast('নম্বর দিন', 'err');
      save({ title: $('#mk-exam').value.trim() || 'পরীক্ষা', class_name: $('#mk-class').value.trim(), payload: { scores } });
    };
  }
  if (kind === 'notice') {
    $('#nt-save').onclick = () => {
      const t = $('#nt-text').value.trim();
      if (!t) return toast('নোটিশ লিখুন', 'err');
      save({ title: t.slice(0, 60), payload: { body: t } });
    };
  }
}
