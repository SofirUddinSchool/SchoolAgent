/* ==========================================================================
   My School · Studio views — Practice · Builder · Saved · Insights · Create
   ========================================================================== */

/* ------------------------------------------------------------- PRACTICE */
function startPractice(ids, mode) {
  let pool;
  if (ids) pool = ids.map(qById).filter(Boolean);
  else if (mode === 'weak') pool = qs().filter(q => mastery(q.id).level === 0 && DB.store.practice.some(p => p.question_id === q.id));
  else if (mode === 'board') pool = qs().filter(q => q.board_count > 0);
  else if (mode === 'top') pool = qs().filter(q => q.importance_tier === 'top');
  else pool = [...qs()].sort(() => Math.random() - .5);
  if (!pool.length) { toast('এই মোডে কোনো প্রশ্ন নেই', 'err'); return; }
  S.practice = { queue: pool, idx: 0, revealed: false, mode: mode || 'mixed', subjectId: 'all', chapterId: 'all' };
  renderPractice();
}
function renderPractice() {
  const P = S.practice;
  if (!P.queue.length) {
    $('#view').innerHTML = `<div class="view-head"><h1>${ic('brain')} প্র্যাকটিস</h1></div>
      <div class="card"><h3>সেশন শুরু করুন</h3><p class="muted">ফ্ল্যাশকার্ড মোডে প্রশ্ন দেখুন, মনে মনে উত্তর ভাবুন, তারপর নিজেকে গ্রেড দিন।</p>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
        <button class="btn primary" onclick="quickPractice('mixed')">${ic('dice')} মিশ্র রিভিশন</button>
        <button class="btn" onclick="quickPractice('board')">${ic('bullseye')} বোর্ড প্রশ্ন</button>
        <button class="btn" onclick="quickPractice('top')">${ic('star')} অতি গুরুত্বপূর্ণ</button>
        <button class="btn" onclick="quickPractice('weak')">${ic('arrow-rotate-left')} দুর্বল প্রশ্ন</button>
      </div>
      <div class="row mt"><select class="input" id="p-subject" style="width:auto"><option value="all">সব বিষয়</option>
        ${DB.store.subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name_bn)}</option>`).join('')}</select>
        <button class="btn" id="p-start-subject">এই বিষয়ে শুরু করুন</button></div></div>
      ${practiceStats()}`;
    $('#p-start-subject').onclick = () => {
      const sid = $('#p-subject').value;
      startPractice(qs().filter(q => sid === 'all' || q.subject_id === sid).sort(() => Math.random() - .5), 'subject');
    };
    return;
  }
  const q = P.queue[P.idx];
  const m = mastery(q.id);
  $('#view').innerHTML = `
  <div class="view-head"><div><h1>${ic('brain')} প্র্যাকটিস</h1><p class="muted" style="margin:0">প্রশ্ন ${num(P.idx + 1)} / ${num(P.queue.length)} · ${esc(q.subject_name || '')}</p></div>
    <button class="btn ghost" id="p-end">সেশন শেষ</button></div>
  <div class="progress mb"><i style="width:${Math.round(P.idx / P.queue.length * 100)}%"></i></div>
  <div class="card flashcard">
    <div class="row" style="justify-content:center">
      <span class="badge gray">${esc(typeLabel(q))}</span>
      <span class="stars ${TIER[q.importance_tier]?.cls}">${tierStars(q.importance_tier)}</span>
      ${(q.board_years || []).length ? `<span class="badge green">বোর্ড: ${q.board_years.map(num).join(', ')}</span>` : ''}
      ${m.count ? `<span class="badge">আগে ${num(m.count)} বার প্র্যাকটিস</span>` : ''}
    </div>
    <p class="q">${esc(q.question_bn)}</p>
    ${(q.alternatives || []).length ? `<div class="alt-box" style="text-align:left">${q.alternatives.map(a => `<div class="alt"><span class="badge gold">অথবা</span> ${esc(a.text)}</div>`).join('')}</div>` : ''}
    ${P.revealed
      ? `<div style="text-align:left" class="p-answer"><div class="qd-ans-text">${q.answer_bn ? answerHTML(q.answer_bn) : 'উত্তর এখনো যোগ করা হয়নি।'}</div></div>
         <div class="grade-row">
           <button class="btn danger" data-grade="again">${GLYPH.again} আবার</button>
           <button class="btn" data-grade="good">${GLYPH.good} ভালো</button>
           <button class="btn primary" data-grade="easy">${GLYPH.check} সহজ</button>
         </div>`
      : `<button class="btn primary" id="p-reveal" style="align-self:center">${ic('eye')} উত্তর দেখুন</button>`}
    <div class="row" style="justify-content:center">
      <button class="btn sm ghost" id="p-skip">${ic('forward-step')} পরেরটি</button>
      <button class="btn sm ghost" id="p-open">বিস্তারিত</button>
      <button class="btn sm ghost" id="p-star">${ic('star')} ${DB.isBookmarked(q.id) ? 'সংরক্ষিত' : 'সংরক্ষণ'}</button>
    </div>
  </div>
  ${practiceStats()}`;
  $('#p-end').onclick = () => { S.practice.queue = []; renderPractice(); };
  $('#p-skip').onclick = () => { P.idx = (P.idx + 1) % P.queue.length; P.revealed = false; renderPractice(); };
  $('#p-open').onclick = () => openQuestion(q.id);
  $('#p-star').onclick = async () => { await DB.toggleBookmark(q.id); refreshCounts(); renderPractice(); };
  const rv = $('#p-reveal'); if (rv) rv.onclick = () => { P.revealed = true; renderPractice(); };
  $$('#view [data-grade]').forEach(b => b.onclick = async () => {
    await DB.logPractice(q.id, b.dataset.grade);
    refreshCounts();
    if (P.idx + 1 >= P.queue.length) { S.practice.queue = []; toast('সেশন সম্পন্ন!'); renderPractice(); }
    else { P.idx++; P.revealed = false; renderPractice(); }
  });
}
function practiceStats() {
  const total = qs().length;
  const learned = qs().filter(q => mastery(q.id).level === 2).length;
  const weak = qs().filter(q => mastery(q.id).level === 0 && DB.store.practice.some(p => p.question_id === q.id)).length;
  return `<div class="grid stat-grid mt">
    <div class="card stat"><span class="ic">${GLYPH.check}</span><div class="num">${num(learned)}</div><div class="lbl">শেখা প্রশ্ন</div></div>
    <div class="card stat"><span class="ic">${GLYPH.again}</span><div class="num">${num(weak)}</div><div class="lbl">আবার দরকার</div></div>
    <div class="card stat"><span class="ic">${ic('brain')}</span><div class="num">${num(subjectMastery('all'))}%</div><div class="lbl">সামগ্রিক মাস্টারি</div></div>
    <div class="card stat"><span class="ic">${ic('fire')}</span><div class="num">${num(streakDays())}</div><div class="lbl">স্ট্রিক (দিন)</div></div>
  </div>`;
}

/* ------------------------------------------------------------- BUILDER */
function paperTotal() { return S.paper.items.reduce((a, it) => a + (+it.marks || 0), 0); }
function renderBuilder() {
  const P = S.paper;
  const pool = filteredQuestions({ subjectId: P.subjectId, chapterId: 'all', query: '', type: 'all', tier: 'all',
    year: 'all', boardOnly: false, extraOnly: false, starredOnly: false, sort: 'importance' });
  const poolList = pool.filter(q => !P.items.some(it => it.qid === q.id)).slice(0, 40);
  $('#view').innerHTML = `
  <div class="view-head"><div><h1>${ic('file-pen')} প্রশ্নপত্র বিল্ডার</h1><p class="muted" style="margin:0">${num(P.items.length)}টি প্রশ্ন · মোট নম্বর ${num(paperTotal())}</p></div>
    <div class="row">
      <button class="btn" id="b-save">${ic('floppy-disk')} সংরক্ষণ</button>
      <button class="btn" id="b-load">${ic('folder-open')} সংরক্ষিত পেপার</button>
      <button class="btn primary" id="b-print">${ic('print')} প্রিন্ট / PDF</button>
    </div></div>
  <div class="builder-grid">
    <div class="card">
      <h3>প্রশ্ন পুল</h3>
      <label class="f">বিষয়</label>
      <select class="input" id="b-subject"><option value="all">সব বিষয়</option>
        ${DB.store.subjects.map(s => `<option value="${esc(s.id)}" ${P.subjectId === s.id ? 'selected' : ''}>${esc(s.name_bn)}</option>`).join('')}</select>
      <label class="f">অটো-জেনারেট (প্রতি ধরনে কয়টি)</label>
      <div class="grid" style="grid-template-columns:1fr 1fr;gap:.5rem">
        ${Object.entries(TYPE).map(([k, v]) => `<label class="small">${v.label}<input class="input" type="number" min="0" max="30" value="${P['gen_' + k] ?? 0}" data-gen="${k}"></label>`).join('')}
      </div>
      <div class="row mt">
        <button class="btn primary" id="b-auto">${ic('dice')} অটো-জেনারেট</button>
        <button class="btn ghost" id="b-shuffle">${ic('shuffle')} শাফল</button>
      </div>
      <h3 class="mt">পুল থেকে যোগ করুন</h3>
      <div class="grid" style="gap:.5rem;max-height:420px;overflow:auto">
        ${poolList.map(q => `<div class="row spread" style="border:1px solid var(--line);border-radius:10px;padding:.5rem .6rem">
          <span class="small" style="flex:1">${esc(q.question_bn)}</span>
          <button class="btn sm" data-add="${esc(q.id)}" aria-label="যোগ">${GLYPH.plus}</button></div>`).join('') || '<p class="muted small">পুল খালি</p>'}
      </div>
    </div>
    <div class="card">
      <h3>পেপার হেডার</h3>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:.5rem">
        <label class="small">বিদ্যালয়ের নাম<input class="input" id="h-school" value="${esc(P.school)}"></label>
        <label class="small">পরীক্ষার নাম<input class="input" id="h-exam" value="${esc(P.exam)}"></label>
        <label class="small">শ্রেণি<input class="input" id="h-class" value="${esc(P.className)}"></label>
        <label class="small">সময়<input class="input" id="h-time" value="${esc(P.time)}"></label>
        <label class="small">শিরোনাম<input class="input" id="h-title" value="${esc(P.title)}"></label>
      </div>
      <h3 class="mt">প্রশ্নসমূহ</h3>
      <div class="grid" style="gap:.5rem">
        ${P.items.map((it, i) => { const q = qById(it.qid); if (!q) return '';
          return `<div class="paper-item"><span class="ord">${num(i + 1)}</span>
            <span class="txt">${esc(q.question_bn)}<span class="tiny muted"> · ${esc(typeLabel(q))}</span></span>
            <span class="mv">
              <input class="marks" type="number" min="0" value="${it.marks}" data-marks="${i}" title="নম্বর">
              <span class="row"><button class="icon-btn" data-up="${i}" title="উপরে" aria-label="উপরে">${GLYPH.up}</button><button class="icon-btn" data-dn="${i}" title="নিচে" aria-label="নিচে">${GLYPH.down}</button><button class="icon-btn" data-rm="${i}" title="সরান" aria-label="সরান">${GLYPH.cross}</button></span>
            </span></div>`; }).join('') || '<p class="muted">এখনো কোনো প্রশ্ন যোগ হয়নি। বাম পাশ থেকে যোগ করুন বা অটো-জেনারেট করুন।</p>'}
      </div>
      <div class="spread mt"><b>মোট নম্বর: ${num(paperTotal())}</b>
        <div class="row"><button class="btn sm ghost" id="b-copy">${ic('copy')} টেক্সট কপি</button>
        <button class="btn sm danger" id="b-clear">${ic('trash')} সব মুছুন</button></div></div>
    </div>
  </div>`;
  const syncHeader = () => { P.school = $('#h-school').value; P.exam = $('#h-exam').value; P.className = $('#h-class').value; P.time = $('#h-time').value; P.title = $('#h-title').value; savePaperState(); };
  ['h-school', 'h-exam', 'h-class', 'h-time', 'h-title'].forEach(id => $('#' + id).oninput = syncHeader);
  $('#b-subject').onchange = e => { P.subjectId = e.target.value; savePaperState(); renderBuilder(); };
  $$('#view [data-gen]').forEach(inp => inp.oninput = () => { P['gen_' + inp.dataset.gen] = +inp.value || 0; savePaperState(); });
  $$('#view [data-add]').forEach(b => b.onclick = () => toggleInPaper(b.dataset.add));
  $$('#view [data-marks]').forEach(inp => inp.onchange = () => { P.items[+inp.dataset.marks].marks = +inp.value || 0; savePaperState(); renderBuilder(); });
  $$('#view [data-up]').forEach(b => b.onclick = () => { const i = +b.dataset.up; if (i > 0) { [P.items[i - 1], P.items[i]] = [P.items[i], P.items[i - 1]]; savePaperState(); renderBuilder(); } });
  $$('#view [data-dn]').forEach(b => b.onclick = () => { const i = +b.dataset.dn; if (i < P.items.length - 1) { [P.items[i + 1], P.items[i]] = [P.items[i], P.items[i + 1]]; savePaperState(); renderBuilder(); } });
  $$('#view [data-rm]').forEach(b => b.onclick = () => { P.items.splice(+b.dataset.rm, 1); savePaperState(); renderBuilder(); });
  $('#b-auto').onclick = () => {
    const counts = {}; Object.keys(TYPE).forEach(k => counts[k] = P['gen_' + k] || 0);
    if (!Object.values(counts).some(v => v > 0)) { toast('প্রথমে প্রতি ধরনে কয়টি প্রশ্ন চান তা দিন', 'err'); return; }
    const base = qs().filter(q => P.subjectId === 'all' || q.subject_id === P.subjectId);
    const picked = [];
    Object.entries(counts).forEach(([t, n]) => {
      const cands = base.filter(q => q.base_type === t && !picked.includes(q.id)).sort((a, b) => b.importance_score - a.importance_score);
      picked.push(...cands.slice(0, n).map(q => q.id));
    });
    P.items = picked.map(qid => ({ qid, marks: TYPE[qById(qid)?.base_type]?.marks || 1 }));
    savePaperState(); toast(`${num(picked.length)}টি প্রশ্ন অটো-জেনারেট হয়েছে`); renderBuilder();
  };
  $('#b-shuffle').onclick = () => { P.items.sort(() => Math.random() - .5); savePaperState(); renderBuilder(); };
  $('#b-clear').onclick = async () => { if (await confirmDlg('সব প্রশ্ন মুছুন?', 'পেপারের সব প্রশ্ন সরিয়ে ফেলা হবে।')) { P.items = []; savePaperState(); renderBuilder(); } };
  $('#b-copy').onclick = () => copyText(paperAsText(), 'পেপার কপি হয়েছে');
  $('#b-print').onclick = () => { if (!P.items.length) { toast('আগে প্রশ্ন যোগ করুন', 'err'); return; } printPaper(); };
  $('#b-save').onclick = async () => {
    if (!P.items.length) { toast('সংরক্ষণের আগে প্রশ্ন যোগ করুন', 'err'); return; }
    const paper = { id: P.id || uid(), title: P.title, subject_id: P.subjectId === 'all' ? null : P.subjectId,
      config: { school: P.school, exam: P.exam, className: P.className, time: P.time },
      items: P.items, total_marks: paperTotal() };
    P.id = paper.id;
    await DB.savePaper(paper); savePaperState(); toast('পেপার সংরক্ষিত');
  };
  $('#b-load').onclick = () => {
    $('#modal-root').innerHTML = `<div class="overlay" data-close><div class="dialog">
      <div class="spread"><h3 style="margin:0">সংরক্ষিত পেপার</h3><button class="icon-btn" data-x aria-label="বন্ধ">${GLYPH.cross}</button></div>
      ${DB.store.papers.map(p => `<div class="row spread" style="padding:.5rem 0;border-bottom:1px solid var(--line)">
        <span><b>${esc(p.title)}</b><br><span class="tiny muted">${fmtDate(p.updated_at)} · ${num((p.items || []).length)}টি প্রশ্ন · ${num(p.total_marks)} নম্বর</span></span>
        <span class="row"><button class="btn sm" data-load="${p.id}">লোড</button><button class="btn sm danger" data-del="${p.id}">মুছুন</button></span></div>`).join('') || '<p class="muted">কোনো সংরক্ষিত পেপার নেই।</p>'}
    </div></div>`;
    const root = $('#modal-root');
    root.querySelector('[data-x]').onclick = () => root.innerHTML = '';
    root.querySelector('[data-close]').onclick = e => { if (e.target === e.currentTarget) root.innerHTML = ''; };
    root.querySelectorAll('[data-load]').forEach(b => b.onclick = () => {
      const p = DB.store.papers.find(x => x.id === b.dataset.load);
      Object.assign(P, { id: p.id, title: p.title, subjectId: p.subject_id || 'all', items: p.items || [], ...p.config });
      savePaperState(); root.innerHTML = ''; renderBuilder(); toast('পেপার লোড হয়েছে');
    });
    root.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await DB.deletePaper(b.dataset.del); root.innerHTML = ''; $('#b-load').click(); });
  };
}
function paperAsText() {
  const P = S.paper;
  let t = `${P.school}\n${P.exam} · ${P.className}\nবিষয়: ${P.subjectId === 'all' ? 'সব বিষয়' : subj(P.subjectId)?.name_bn || ''}\nসময়: ${P.time} · পূর্ণমান: ${paperTotal()}\n${'='.repeat(40)}\n`;
  P.items.forEach((it, i) => { const q = qById(it.qid); if (q) t += `\n${num(i + 1)}. ${q.question_bn} [${num(it.marks)}]`; });
  return t;
}
function printPaper() {
  const P = S.paper;
  const byType = {};
  P.items.forEach(it => { const q = qById(it.qid); if (!q) return; (byType[q.base_type] = byType[q.base_type] || []).push({ q, marks: it.marks }); });
  $('#print-sheet').innerHTML = `
    <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:10px;margin-bottom:14px">
      <h1 style="margin:0;font-size:22px">${esc(P.school)}</h1>
      <p style="margin:2px 0">${esc(P.exam)} · ${esc(P.className)}</p>
      <p style="margin:2px 0"><b>বিষয়:</b> ${esc(P.subjectId === 'all' ? '' : subj(P.subjectId)?.name_bn || '')} &nbsp;|&nbsp; <b>সময়:</b> ${esc(P.time)} &nbsp;|&nbsp; <b>পূর্ণমান:</b> ${num(paperTotal())}</p>
    </div>
    ${Object.entries(byType).map(([t, arr]) => `<h3>${esc(TYPE[t]?.label || t)}</h3>` + arr.map((x, i) =>
      `<p style="margin:6px 0"><b>${num(i + 1)}.</b> ${esc(x.q.question_bn)} <span style="float:right">[${num(x.marks)}]</span></p>`).join('')).join('')}
    <p style="margin-top:20px" class="tiny">My School · Subject Question Intelligence দিয়ে তৈরি</p>`;
  window.print();
}

/* ------------------------------------------------------------- SAVED */
function renderSaved() {
  const bm = DB.store.bookmarks.map(b => ({ ...b, q: qById(b.question_id) })).filter(x => x.q);
  $('#view').innerHTML = `
  <div class="view-head"><div><h1>${ic('star')} সংরক্ষিত / সাজেশন</h1><p class="muted" style="margin:0">${num(bm.length)}টি প্রশ্ন আপনার সাজেশন তালিকায়</p></div>
    <div class="row"><button class="btn" id="s-print">${ic('print')} সাজেশন প্রিন্ট</button><button class="btn" id="s-export">${ic('download')} এক্সপোর্ট</button></div></div>
  <div class="grid" id="saved-list">${bm.map((x, i) => qCard(x.q, i)).join('') || emptyState('এখনো কিছু সংরক্ষণ করেননি', 'প্রশ্ন কার্ডের তারকা চিহ্নে চাপ দিয়ে সাজেশন তালিকা তৈরি করুন।')}</div>`;
  bindQCards($('#saved-list'));
  const pr = $('#s-print'); if (pr) pr.onclick = () => {
    $('#print-sheet').innerHTML = `<h1 style="text-align:center">সাজেশন তালিকা</h1>` + bm.map((x, i) => `<p><b>${num(i + 1)}.</b> ${esc(x.q.question_bn)}</p>`).join('');
    window.print();
  };
  const ex = $('#s-export'); if (ex) ex.onclick = () => download('suggestion-list.json', JSON.stringify(bm.map(x => x.q), null, 2), 'application/json');
}

/* ------------------------------------------------------------- INSIGHTS */
function renderInsights() {
  const all = qs();
  const board = all.filter(q => q.board_count > 0);
  const byYear = {}; board.forEach(q => (q.board_years || []).forEach(y => byYear[y] = (byYear[y] || 0) + 1));
  const yearRows = Object.entries(byYear).sort((a, b) => a[0] - b[0]);
  const maxY = Math.max(1, ...yearRows.map(r => r[1]));
  const chStats = DB.store.chapters.map(c => ({ c, n: all.filter(q => q.chapter_id === c.id).length, b: all.filter(q => q.chapter_id === c.id && q.board_count > 0).length }));
  const maxC = Math.max(1, ...chStats.map(x => x.n));
  const tags = {}; all.forEach(q => (q.topic_tags || []).forEach(t => tags[t] = (tags[t] || 0) + 1));
  const topTags = Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 14);
  const weak = all.filter(q => mastery(q.id).level === 0 && DB.store.practice.some(p => p.question_id === q.id)).slice(0, 8);
  const unpracticedTop = [...all].sort((a, b) => b.importance_score - a.importance_score).filter(q => !DB.store.practice.some(p => p.question_id === q.id)).slice(0, 8);
  const tierCount = t => all.filter(q => q.importance_tier === t).length;
  const total = Math.max(1, all.length);   // avoid 0/0 → NaN on an empty bank

  $('#view').innerHTML = `
  <div class="view-head"><div><h1>${ic('chart-simple')} ইনসাইটস</h1><p class="muted" style="margin:0">বোর্ড বিশ্লেষণ ও পড়ার স্মার্ট পরামর্শ</p></div></div>
  ${all.length ? '' : `<div class="card empty mb"><span class="big">${ic('inbox')}</span><b>প্রশ্নব্যাংক খালি</b><p class="muted">ইন্টারনেট সংযোগ দিয়ে অ্যাপটি আবার খুলুন অথবা “প্রশ্ন তৈরি” থেকে প্রশ্ন যোগ করুন।</p></div>`}
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
    <div class="card"><h3>${ic('chart-line')} বোর্ড প্রশ্নের সালভিত্তিক ধারা</h3><div class="bars">
      ${yearRows.map(([y, c]) => `<div class="bar-row"><span>${num(y)}</span><div class="bar-track"><div class="bar-fill gold" style="width:${Math.round(c / maxY * 100)}%"></div></div><b>${num(c)}</b></div>`).join('') || '<p class="muted">তথ্য নেই</p>'}
    </div></div>
    <div class="card"><h3>${ic('book-open')} অধ্যায়ভিত্তিক কভারেজ</h3><div class="bars">
      ${chStats.map(x => `<div class="bar-row"><span class="tiny">${esc(x.c.title_bn.split(':')[0])}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round(x.n / maxC * 100)}%"></div></div><b>${num(x.n)}</b></div>`).join('')}
    </div><p class="tiny muted">সংখ্যা = মোট প্রশ্ন · সবুজ বার নয়, নীল বার = কভারেজ</p></div>
    <div class="card"><h3>${ic('bullseye')} গুরুত্ব বণ্টন</h3><div class="bars">
      <div class="bar-row"><span>অতি গুরুত্বপূর্ণ</span><div class="bar-track"><div class="bar-fill gold" style="width:${Math.round(tierCount('top') / total * 100)}%"></div></div><b>${num(tierCount('top'))}</b></div>
      <div class="bar-row"><span>গুরুত্বপূর্ণ</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round(tierCount('high') / total * 100)}%"></div></div><b>${num(tierCount('high'))}</b></div>
      <div class="bar-row"><span>সাধারণ</span><div class="bar-track"><div class="bar-fill green" style="width:${Math.round(tierCount('normal') / total * 100)}%"></div></div><b>${num(tierCount('normal'))}</b></div>
    </div>
    <div class="ring-wrap mt"><div class="ring" style="background:conic-gradient(var(--brand) ${subjectMastery('all') * 3.6}deg, var(--line) 0)"><span style="position:relative;z-index:1">${num(subjectMastery('all'))}%</span></div>
    <div><b>সামগ্রিক মাস্টারি</b><p class="muted small" style="margin:.2rem 0">প্র্যাকটিস লগ থেকে হিসাব করা হয়। প্রতিদিন প্র্যাকটিস করলে এই সংখ্যা বাড়বে।</p></div></div></div>
    <div class="card"><h3>${ic('tags')} জনপ্রিয় টপিক</h3><div class="row">
      ${topTags.map(([t, c]) => `<button class="chip" data-tag="${esc(t)}">#${esc(t)} · ${num(c)}</button>`).join('') || '<p class="muted">ট্যাগ নেই</p>'}
    </div></div>
    <div class="card"><h3>${ic('arrow-rotate-left')} আবার পড়ুন (দুর্বল)</h3>
      ${weak.map(q => `<div class="row spread" style="padding:.35rem 0;border-bottom:1px solid var(--line)"><span class="small">${esc(q.question_bn)}</span><button class="btn sm ghost" data-open="${esc(q.id)}">দেখুন</button></div>`).join('') || '<p class="muted small">দুর্বল প্রশ্ন নেই — দারুণ!</p>'}
    </div>
    <div class="card"><h3>${ic('lightbulb')} এখনই পড়ুন (অপ্র্যাকটিসড টপ)</h3>
      ${unpracticedTop.map(q => `<div class="row spread" style="padding:.35rem 0;border-bottom:1px solid var(--line)"><span class="small">${esc(q.question_bn)}</span><button class="btn sm ghost" data-open="${esc(q.id)}">দেখুন</button></div>`).join('') || '<p class="muted small">সব টপ প্রশ্ন প্র্যাকটিস করা হয়েছে!</p>'}
    </div>
  </div>`;
  $$('#view [data-tag]').forEach(b => b.onclick = () => { S.query = b.dataset.tag; $('#global-search').value = S.query; go('bank'); });
  $$('#view [data-open]').forEach(b => b.onclick = () => openQuestion(b.dataset.open));
}

/* ------------------------------------------------------------- CREATE */
function renderCreate() {
  /* content lives in Supabase, and writes are role-checked there */
  if (!AUTH.isSignedIn()) {
    $('#view').innerHTML = `<div class="view-head"><div><h1>${ic('circle-plus')} প্রশ্ন তৈরি</h1>
      <p class="muted" style="margin:0">নতুন প্রশ্ন ও বিষয় সংরক্ষণ করতে সাইন ইন করুন</p></div></div>
      <div class="card empty"><span class="big">${ic('lock')}</span><b>সাইন ইন দরকার</b>
        <p class="muted">প্রশ্ন ও উত্তর Supabase-এ সংরক্ষিত হয়, তাই নতুন কনটেন্ট যোগ করতে অ্যাকাউন্ট লাগবে।<br>
        প্রশ্নব্যাংক, প্র্যাকটিস ও প্রশ্নপত্র গেস্ট হিসেবে সবই ব্যবহার করতে পারবেন।</p>
        <div class="row" style="justify-content:center"><button class="btn primary" onclick="AUTH_UI.open('in')">সাইন ইন</button>
        <button class="btn" onclick="AUTH_UI.open('up')">অ্যাকাউন্ট খুলুন</button></div></div>`;
    return;
  }
  const canManageStructure = AUTH.isAdmin();
  $('#view').innerHTML = `
  <div class="view-head"><div><h1>${ic('circle-plus')} প্রশ্ন তৈরি ও পরিচালনা</h1><p class="muted" style="margin:0">নতুন প্রশ্ন যোগ করুন, ইমপোর্ট করুন, এক্সপোর্ট করুন</p></div></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
    <div class="card"><h3>${ic('file-pen')} নতুন প্রশ্ন</h3>
      <label class="f">বিষয়</label><select class="input" id="c-subject">${DB.store.subjects.map(s => `<option value="${esc(s.id)}">${esc(s.name_bn)}</option>`).join('')}</select>
      <label class="f">অধ্যায়</label><select class="input" id="c-chapter"></select>
      <label class="f">ধরন</label><select class="input" id="c-type">${Object.entries(TYPE).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('')}</select>
      <label class="f">প্রশ্ন (বাংলা) *</label><textarea class="input" id="c-qbn" placeholder="প্রশ্ন লিখুন…"></textarea>
      <label class="f">প্রশ্ন (English)</label><textarea class="input" id="c-qen" placeholder="English question (optional)"></textarea>
      <label class="f">উত্তর / নোট <span class="tiny muted">(ঐচ্ছিক — পরে উত্তর আপলোড পেজ থেকেও দেওয়া যাবে)</span></label>
      <div id="c-ans-host" class="rt-host"></div>
      <textarea class="input" id="c-ans" placeholder="উত্তর লিখুন…" hidden></textarea>
      <label class="f">বিকল্প (অথবা) — প্রতি লাইনে একটি</label><textarea class="input" id="c-alts" placeholder="বিকল্প ১&#10;বিকল্প ২"></textarea>
      <label class="f">বোর্ড সাল (কমা দিয়ে, যেমন 2023, 2024)</label><input class="input" id="c-years" placeholder="2023, 2024">
      <label class="f">ট্যাগ (কমা দিয়ে)</label><input class="input" id="c-tags" placeholder="iot, sensor">
      <div class="row-end mt"><button class="btn primary" id="c-save">${ic('floppy-disk')} সংরক্ষণ করুন</button></div>
    </div>
    <div>
      <div class="card mb"><h3>${ic('file-import')} ইমপোর্ট (পেস্ট / ফাইল)</h3>
        <p class="muted small">প্রতি লাইনে একটি প্রশ্ন। <span class="kbd">অথবা:</span> দিয়ে শুরু করলে আগের প্রশ্নের বিকল্প হবে। অথবা JSON অ্যারে পেস্ট করুন।</p>
        <textarea class="input" id="i-text" rows="6" placeholder="প্রশ্ন ১&#10;অথবা: বিকল্প প্রশ্ন&#10;প্রশ্ন ২"></textarea>
        <div class="row mt"><button class="btn primary" id="i-parse">ইমপোর্ট করুন</button>
        <label class="btn ghost" style="cursor:pointer">${ic('folder')} ফাইল<input type="file" id="i-file" accept=".json,.csv,.txt" class="hidden"></label></div>
      </div>
      <div class="card mb"><h3>${ic('cloud-arrow-up')} ক্লাউড সিঙ্ক (Supabase)</h3>
        <p class="muted small">প্রশ্নব্যাংক ও আপনার ডেটা Supabase-এ সংরক্ষিত থাকে। প্রথমবার চালু করলে ব্যাংক স্বয়ংক্রিয়ভাবে আপলোড হয় — প্রয়োজনে এখান থেকে আবার চালান।</p>
        <div class="row"><button class="btn primary" id="sync-now">${ic('cloud-arrow-up')} এখনই সিঙ্ক করুন</button>
          <span class="tiny muted" id="sync-state"></span></div>
      </div>
      <div class="card mb"><h3>${ic('download')} এক্সপোর্ট</h3>
        <div class="row"><button class="btn" id="e-json">JSON</button><button class="btn" id="e-csv">CSV</button><button class="btn" id="e-mine">শুধু আমার প্রশ্ন</button></div>
      </div>
      ${canManageStructure ? `<div class="card mb"><h3>${ic('school')} নতুন বিষয় / অধ্যায়</h3>
        <label class="f">বিষয়ের নাম (বাংলা)</label><input class="input" id="s-name" placeholder="যেমন: পদার্থবিজ্ঞান">
        <div class="row mt"><button class="btn" id="s-add">${ic('circle-plus')} বিষয় যোগ</button></div>
        <label class="f">অধ্যায়ের নাম</label><input class="input" id="ch-name" placeholder="যেমন: অধ্যায়-১: গতিবিদ্যা">
        <div class="row mt"><button class="btn" id="ch-add">${ic('circle-plus')} অধ্যায় যোগ (নির্বাচিত বিষয়ে)</button></div>
      </div>` : ''}
      <div class="card"><h3>${ic('trash')} আমার প্রশ্নসমূহ</h3>
        ${qs().filter(q => q.source === 'custom').map(q => `<div class="row spread" style="padding:.35rem 0;border-bottom:1px solid var(--line)"><span class="small">${esc(q.question_bn)}</span><span class="row"><button class="btn sm ghost" data-open="${esc(q.id)}">দেখুন</button><button class="btn sm danger" data-del="${esc(q.id)}">মুছুন</button></span></div>`).join('') || '<p class="muted small">এখনো কোনো নিজস্ব প্রশ্ন নেই।</p>'}
      </div>
    </div>
  </div>`;
  const fillChapters = () => {
    const sid = $('#c-subject').value;
    $('#c-chapter').innerHTML = DB.store.chapters.filter(c => c.subject_id === sid).map(c => `<option value="${esc(c.id)}">${esc(c.title_bn)}</option>`).join('') || '<option value="">(অধ্যায় নেই)</option>';
  };
  fillChapters();
  $('#c-subject').onchange = fillChapters;
  /* rich-text answer box; the textarea stays as the fallback */
  let getCreateAnswer = () => $('#c-ans').value.trim();
  mountAnswerEditor('c-ans-host', {
    value: '',
    placeholder: 'উত্তর লিখুন… (ছবি, তালিকা, টেবিল যোগ করা যাবে)',
    height: 220,
  }).then(get => {
    if (!get) { $('#c-ans').hidden = false; return; }
    getCreateAnswer = () => { const html = get(); return html == null ? $('#c-ans').value.trim() : html; };
  });
  $('#c-save').onclick = async () => {
    const qbn = $('#c-qbn').value.trim();
    if (!qbn) { toast('প্রশ্ন লিখুন', 'err'); return; }
    const yearsArr = $('#c-years').value.split(',').map(x => parseInt(x.trim())).filter(Number.isFinite);
    const alts = $('#c-alts').value.split('\n').map(x => x.trim()).filter(Boolean).map(text => ({ text, years: [] }));
    const q = {
      id: 'c-' + uid(), subject_id: $('#c-subject').value, chapter_id: $('#c-chapter').value || null,
      chapter_num: chap($('#c-chapter').value)?.chapter_num || 1,
      section: 'আমার প্রশ্ন', base_type: $('#c-type').value, is_extra: false,
      q_no: qs().filter(x => x.subject_id === $('#c-subject').value).length + 1,
      question_bn: qbn, question_en: $('#c-qen').value.trim(),
      answer_bn: (a => a ? answerHTML(a) : '')(getCreateAnswer()), answer_en: '',
      alternatives: alts, board_years: yearsArr, board_count: yearsArr.length,
      importance_score: yearsArr.length * 30, importance_tier: yearsArr.length >= 2 ? 'top' : yearsArr.length === 1 ? 'high' : 'normal',
      topic_tags: $('#c-tags').value.split(',').map(x => x.trim()).filter(Boolean),
      source: 'custom', is_published: true, created_at: new Date().toISOString(),
    };
    q.created_by = AUTH.user.id;
    q.status = 'published';
    const d = LOADER.start('সংরক্ষণ হচ্ছে…');
    try {
      const { error } = await AUTH.client.from('questions').upsert(q);
      if (error) throw error;
      d(); toast('প্রশ্ন সংরক্ষিত'); await DB.refreshBank(); renderCreate();
    } catch (e) { d(); toast(e.message || 'সংরক্ষণ ব্যর্থ', 'err'); }
  };
  const importRows = async rows => {
    let n = 0;
    for (const r of rows) {
      const q = { id: 'c-' + uid(), subject_id: $('#c-subject')?.value || DB.store.subjects[0]?.id || 'trade-1',
        chapter_id: $('#c-chapter')?.value || null, chapter_num: 1, section: 'ইমপোর্টেড', base_type: 'short',
        is_extra: false, q_no: 0, question_bn: r.question_bn, question_en: r.question_en || '', answer_bn: r.answer_bn || '', answer_en: '',
        alternatives: r.alternatives || [], board_years: r.board_years || [], board_count: (r.board_years || []).length,
        importance_score: 0, importance_tier: 'normal', topic_tags: r.topic_tags || [], source: 'imported', is_published: true, created_at: new Date().toISOString() };
      q.created_by = AUTH.user.id; q.status = 'draft';
      const { error } = await AUTH.client.from('questions').insert(q);
      if (error) throw error;
      n++;
    }
    toast(`${num(n)}টি প্রশ্ন ইমপোর্ট হয়েছে`); await DB.refreshBank(); renderCreate();
  };
  $('#i-parse').onclick = async () => {
    const raw = $('#i-text').value.trim(); if (!raw) { toast('টেক্সট পেস্ট করুন', 'err'); return; }
    let rows = [];
    try { const j = JSON.parse(raw); if (Array.isArray(j)) rows = j.map(x => ({ question_bn: x.question_bn || x.question || x.text })); } catch {}
    if (!rows.length) {
      let cur = null;
      raw.split('\n').map(x => x.trim()).filter(Boolean).forEach(line => {
        if (/^অথবা\s*:/.test(line)) { if (cur) cur.alternatives.push({ text: line.replace(/^অথবা\s*:/, '').trim(), years: [] }); }
        else { cur = { question_bn: line, alternatives: [] }; rows.push(cur); }
      });
    }
    if (rows.length) await importRows(rows);
  };
  $('#i-file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const text = await f.text();
    if (f.name.endsWith('.json')) { try { const j = JSON.parse(text); await importRows(j.map(x => ({ question_bn: x.question_bn || x.question || x.text }))); } catch { toast('JSON পড়া যায়নি', 'err'); } }
    else { $('#i-text').value = text; $('#i-parse').click(); }
  };
  $('#sync-now').onclick = async () => {
    const btn = $('#sync-now'); btn.disabled = true;
    $('#sync-state').textContent = 'সিঙ্ক চলছে…';
    const n = await DB.seedBankNow();
    $('#sync-state').textContent = n ? `${toBn(n)}টি প্রশ্ন সিঙ্ক হয়েছে` : 'সিঙ্ক সম্পন্ন হয়নি';
    btn.disabled = false;
  };
  $('#e-json').onclick = () => download('question-bank.json', JSON.stringify(qs(), null, 2), 'application/json');
  $('#e-csv').onclick = () => {
    const rows = [['id', 'subject', 'chapter', 'type', 'question', 'board_years', 'importance']];
    qs().forEach(q => rows.push([q.id, q.subject_name || '', q.chapter_title || '', q.base_type, `"${(q.question_bn || '').replace(/"/g, '""')}"`, (q.board_years || []).join('|'), q.importance_score]));
    download('question-bank.csv', rows.map(r => r.join(',')).join('\n'), 'text/csv;charset=utf-8');
  };
  $('#e-mine').onclick = () => download('my-questions.json', JSON.stringify(qs().filter(q => q.source !== 'bank'), null, 2), 'application/json');
  const sAdd = $('#s-add'), chAdd = $('#ch-add');
  if (sAdd) sAdd.onclick = async () => {
    const name = $('#s-name').value.trim(); if (!name) { toast('নাম লিখুন', 'err'); return; }
    const s = { id: 'sub-' + uid().slice(0, 8), name_bn: name, name_en: '', color: '#4f46e5', icon: 'book-open', sort_order: DB.store.subjects.length };
    await DB.upsertSubject(s); toast('বিষয় যোগ হয়েছে'); renderCreate();
  };
  if (chAdd) chAdd.onclick = async () => {
    const name = $('#ch-name').value.trim(); if (!name) { toast('নাম লিখুন', 'err'); return; }
    const sid = $('#c-subject').value;
    const n = DB.store.chapters.filter(c => c.subject_id === sid).length + 1;
    await DB.upsertChapter({ id: `${sid}-ch${n}-${uid().slice(0, 4)}`, subject_id: sid, chapter_num: n, title_bn: name, sort_order: n });
    toast('অধ্যায় যোগ হয়েছে'); renderCreate();
  };
  $$('#view [data-open]').forEach(b => b.onclick = () => openQuestion(b.dataset.open));
  $$('#view [data-del]').forEach(b => b.onclick = async () => {
    if (!await confirmDlg('মুছুন?', 'এই প্রশ্ন মুছে ফেলা হবে।')) return;
    const d = LOADER.start('মুছে ফেলা হচ্ছে…');
    try {
      const { error } = await AUTH.client.from('questions').delete().eq('id', b.dataset.del);
      if (error) throw error;
      d(); toast('মুছে ফেলা হয়েছে'); await DB.refreshBank(); renderCreate();
    } catch (e) { d(); toast(e.message || 'ব্যর্থ', 'err'); }
  });
}
