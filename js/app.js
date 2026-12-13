/* ==========================================================================
   My School · Subject Question Intelligence — main application
   Views: Home · Bank · Practice · Builder · Saved · Insights · Create
   ========================================================================== */
const S = {
  route: 'home',
  subjectId: 'all', chapterId: 'all', query: '',
  type: 'all', tier: 'all', year: 'all',
  boardOnly: false, extraOnly: false, starredOnly: false,
  sort: 'chapter', shown: 30,
  bnNums: localStorage.getItem('ms_bn') !== '0',
  paper: JSON.parse(localStorage.getItem('ms_paper') || 'null') || {
    title: 'পরীক্ষার প্রশ্নপত্র', school: 'আমার বিদ্যালয়', exam: 'বার্ষিক পরীক্ষা',
    className: 'নবম শ্রেণি', time: '২ ঘণ্টা ৩০ মিনিট', subjectId: 'all', items: [],
  },
  practice: { queue: [], idx: 0, revealed: false, mode: 'mixed', subjectId: 'all', chapterId: 'all' },
};
const num = n => S.bnNums ? toBn(n) : String(n ?? '');
const qs = () => DB.store.questions;
const subj = id => DB.store.subjects.find(s => s.id === id);
const chap = id => DB.store.chapters.find(c => c.id === id);
const qById = id => qs().find(q => q.id === id);
const years = () => [...new Set(qs().flatMap(q => q.board_years || []))].sort((a, b) => b - a);

function savePaperState() { localStorage.setItem('ms_paper', JSON.stringify(S.paper)); }

/* ------------------------------------------------------------- mastery */
function mastery(qid) {
  const logs = DB.store.practice.filter(p => p.question_id === qid);
  if (!logs.length) return { level: 0, count: 0, last: null };
  const last = logs[0]; // newest first
  return { level: GRADES[last.grade]?.score ?? 0, count: logs.length, last: last.created_at };
}
function subjectMastery(sid) {
  const list = qs().filter(q => sid === 'all' || q.subject_id === sid);
  if (!list.length) return 0;
  const score = list.reduce((a, q) => a + mastery(q.id).level, 0);
  return Math.round((score / (list.length * 2)) * 100);
}
function streakDays() {
  const days = new Set(DB.store.practice.map(p => new Date(p.created_at).toDateString()));
  let n = 0, d = new Date();
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ------------------------------------------------------------- filtering */
const SORTS = {
  chapter:    { label: 'অধ্যায় ক্রমানুসারে', fn: (a, b) => (a.chapter_num - b.chapter_num) || (a.q_no - b.q_no) },
  importance: { label: 'গুরুত্ব অনুসারে', fn: (a, b) => b.importance_score - a.importance_score },
  board:      { label: 'বোর্ডে আসার সংখ্যা', fn: (a, b) => b.board_count - a.board_count },
  latest:     { label: 'সর্বশেষ বোর্ড সাল', fn: (a, b) => Math.max(...(b.board_years || [0])) - Math.max(...(a.board_years || [0])) },
  type:       { label: 'প্রশ্নের ধরন', fn: (a, b) => (typeRank(a) - typeRank(b)) || (a.chapter_num - b.chapter_num) || (a.q_no - b.q_no) },
  alt:        { label: 'বিকল্প প্রশ্নের সংখ্যা', fn: (a, b) => (b.alternatives?.length || 0) - (a.alternatives?.length || 0) },
  ch_imp:     { label: 'অধ্যায় + গুরুত্ব', fn: (a, b) => (a.chapter_num - b.chapter_num) || (b.importance_score - a.importance_score) },
};
function filteredQuestions(o = {}) {
  const f = { subjectId: S.subjectId, chapterId: S.chapterId, query: S.query, type: S.type, tier: S.tier,
              year: S.year, boardOnly: S.boardOnly, extraOnly: S.extraOnly, starredOnly: S.starredOnly, sort: S.sort, ...o };
  const terms = searchTerms(f.query);
  let list = qs().filter(q => {
    if (f.subjectId !== 'all' && q.subject_id !== f.subjectId) return false;
    if (f.chapterId !== 'all' && q.chapter_id !== f.chapterId) return false;
    if (f.type !== 'all') {
      /* accepts 'broad', 'extra:broad' (only the অতিরিক্ত variant) or 'extra' */
      if (f.type === 'extra') { if (!q.is_extra) return false; }
      else if (f.type.startsWith('extra:')) { if (!q.is_extra || q.base_type !== f.type.slice(6)) return false; }
      else if (q.base_type !== f.type) return false;
    }
    if (f.tier !== 'all' && q.importance_tier !== f.tier) return false;
    if (f.year !== 'all' && !(q.board_years || []).includes(+f.year)) return false;
    if (f.boardOnly && !q.board_count) return false;
    if (f.extraOnly && !q.is_extra) return false;
    if (f.starredOnly && !DB.isBookmarked(q.id)) return false;
    return matchesSearch(q, terms);
  });
  return list.sort(SORTS[f.sort]?.fn || SORTS.chapter.fn);
}
function resetFilters() {
  Object.assign(S, { subjectId: 'all', chapterId: 'all', query: '', type: 'all', tier: 'all', year: 'all',
    boardOnly: false, extraOnly: false, starredOnly: false, sort: 'chapter', shown: 30 });
  $('#global-search').value = '';
}

/* ------------------------------------------------------------- question card */
function tierStars(t) { const s = TIER[t]?.stars || 1; return `<i class="fa-solid fa-star"></i>`.repeat(s) + `<i class="fa-solid fa-star hollow"></i>`.repeat(3 - s); }
function qCard(q, i) {
  const bm = DB.isBookmarked(q.id);
  const inPaper = S.paper.items.some(it => it.qid === q.id);
  const m = mastery(q.id);
  const alts = (q.alternatives || []).map(a =>
    `<div class="alt"><span class="badge gold">অথবা</span> ${highlight(a.text, S.query)}
     ${(a.years || []).length ? `<span class="tiny muted">(${a.years.map(num).join(', ')})</span>` : ''}</div>`).join('');
  return `<article class="qcard" data-qid="${esc(q.id)}">
    <div class="q-head">
      <div class="q-no">${num(q.q_no ?? i + 1)}</div>
      <div class="q-text" data-act="open">${highlight(q.question_bn, S.query)}${q.question_en ? `<div class="small muted">${highlight(q.question_en, S.query)}</div>` : ''}</div>
      <button class="icon-btn ${bm ? 'on' : ''}" data-act="star" title="সংরক্ষণ" aria-label="সংরক্ষণ"><i class="fa-solid fa-star${bm ? '' : ' hollow'}"></i></button>
    </div>
    <div class="q-meta">
      <span class="badge gray">${esc(typeLabel(q))}</span>
      <span class="badge gray">${esc(q.subject_name || '')}</span>
      <span class="tiny muted">${esc(q.chapter_title || '')}</span>
      <span class="stars ${TIER[q.importance_tier]?.cls || ''}" title="${esc(TIER[q.importance_tier]?.label || '')}">${tierStars(q.importance_tier)}</span>
      ${(q.board_years || []).length ? `<span class="badge green">বোর্ড: ${q.board_years.map(num).join(', ')}</span>` : ''}
      ${q.is_extra ? '<span class="badge gray">অতিরিক্ত</span>' : ''}
      ${q.source === 'custom' ? '<span class="badge">আমার প্রশ্ন</span>' : ''}
      ${m.count ? `<span class="badge ${m.level === 2 ? 'green' : m.level === 0 ? 'gold' : ''}">${m.level === 2 ? `${GLYPH.check} শেখা` : m.level === 0 ? `${GLYPH.again} আবার দরকার` : `${GLYPH.good} চলমান`}</span>` : ''}
      ${(q.topic_tags || []).map(t => `<span class="badge gray">#${esc(t)}</span>`).join('')}
    </div>
    ${alts ? `<div class="alt-box">${alts}</div>` : ''}
    <div class="q-actions">
      <button class="btn sm ghost" data-act="open">বিস্তারিত</button>
      <button class="btn sm ghost" data-act="copy">${ic('copy')} কপি</button>
      <button class="btn sm ${inPaper ? 'primary' : ''}" data-act="paper">${inPaper ? `${GLYPH.check} পেপারে আছে` : `${GLYPH.plus} পেপারে যোগ`}</button>
      <button class="btn sm ghost" data-act="practice">${ic('brain')} প্র্যাকটিস</button>
    </div>
  </article>`;
}
function bindQCards(root) {
  root.querySelectorAll('.qcard').forEach(card => {
    const id = card.dataset.qid;
    card.querySelectorAll('[data-act]').forEach(btn => btn.addEventListener('click', async e => {
      e.stopPropagation();
      const act = btn.dataset.act, q = qById(id); if (!q) return;
      if (act === 'open') openQuestion(id);
      else if (act === 'star') { await DB.toggleBookmark(id); refreshCounts(); render(); }
      else if (act === 'copy') copyText(formatQuestion(q), 'প্রশ্ন কপি হয়েছে');
      else if (act === 'paper') { toggleInPaper(id); }
      else if (act === 'practice') { startPractice([id], 'single'); go('practice'); }
    }));
  });
}
function formatQuestion(q) {
  let t = `${q.q_no ? num(q.q_no) + '. ' : ''}${q.question_bn}`;
  (q.alternatives || []).forEach(a => t += `\nঅথবা: ${a.text}`);
  if ((q.board_years || []).length) t += `\n[বোর্ড: ${q.board_years.join(', ')}]`;
  return t;
}
function toggleInPaper(qid) {
  const i = S.paper.items.findIndex(it => it.qid === qid);
  if (i >= 0) { S.paper.items.splice(i, 1); toast('পেপার থেকে সরানো হয়েছে'); }
  else {
    const q = qById(qid);
    S.paper.items.push({ qid, marks: TYPE[q?.base_type]?.marks || 1 });
    toast('পেপারে যোগ হয়েছে');
  }
  savePaperState(); refreshCounts(); render();
}

/* "বিষয় · অধ্যায়" line for the detail view. Falls back gracefully when a
   chapter row is missing rather than printing a raw id like trade-1-ch3. */
function crumbText(q) {
  const subj = q.subject_name || subjName(q.subject_id) || '';
  const chap = q.chapter_title || chapTitle(q.chapter_id) || '';
  const chapter = /-ch\d+$/.test(chap) ? '' : chap;
  return [subj, chapter].filter(Boolean).join(' · ');
}
const subjName = id => DB.store.subjects.find(s => s.id === id)?.name_bn || '';
const chapTitle = id => DB.store.chapters.find(c => c.id === id)?.title_bn || '';

/* ------------------------------------------------------------- detail modal
   A reading surface, not a form. The question and its answer (pulled from the
   backend) are the only things with visual weight; the subject · chapter
   breadcrumb, the tags, the actions and the related-question links are all
   deliberately quiet. */
function openQuestion(id) {
  const q = qById(id); if (!q) return;
  const m = mastery(id);
  const inPaper = S.paper.items.some(it => it.qid === id);
  const root = $('#modal-root');
  const related = qs().filter(x => x.id !== id && x.chapter_id === q.chapter_id).slice(0, 6);

  root.innerHTML = `<div class="overlay" data-close><div class="dialog wide qdetail" role="dialog" aria-modal="true" aria-label="প্রশ্নের বিস্তারিত">
    <div class="qd-top">
      <p class="qd-crumb">${esc(crumbText(q))}</p>
      <button class="qd-x" data-x aria-label="বন্ধ">${GLYPH.cross}</button>
    </div>

    <p class="qd-q">${highlight(q.question_bn, S.query)}</p>
    ${q.question_en ? `<p class="qd-qen">${esc(q.question_en)}</p>` : ''}

    <div class="qd-tags">
      <span>${esc(typeLabel(q))}</span>
      <span>${tierStars(q.importance_tier)} ${esc(TIER[q.importance_tier]?.label || '')}</span>
      ${(q.board_years || []).length
        ? `<span>বোর্ডে এসেছে ${num(q.board_count)} বার: ${q.board_years.map(num).join(', ')}</span>`
        : '<span>বোর্ডে এখনো আসেনি</span>'}
      ${m.count ? `<span>${num(m.count)} বার প্র্যাকটিস</span>` : ''}
    </div>

    ${(q.alternatives || []).length ? `<div class="qd-alts">${q.alternatives.map(a =>
      `<p><span class="qd-or">অথবা</span> ${esc(a.text)}${(a.years || []).length ? ` <span class="qd-dim">(${a.years.map(num).join(', ')})</span>` : ''}</p>`).join('')}</div>` : ''}

    <div class="qd-answer" id="qd-answer" aria-live="polite" aria-busy="true">
      <div class="qd-loading" role="status"><span class="answer-loader" aria-hidden="true"></span><span>উত্তর আনা হচ্ছে…</span></div>
    </div>

    <div class="qd-actions">
      <button class="qd-act ${DB.isBookmarked(id) ? 'on' : ''}" id="d-star">${DB.isBookmarked(id) ? `${ic('star')} সংরক্ষিত` : `${ic('star')} সংরক্ষণ`}</button>
      <button class="qd-act ${inPaper ? 'on' : ''}" id="d-paper">${inPaper ? `${GLYPH.check} পেপারে আছে` : `${GLYPH.plus} পেপারে যোগ`}</button>
      <button class="qd-act" id="d-copy">${ic('copy')} কপি</button>
      <button class="qd-act" id="d-practice">${ic('brain')} প্র্যাকটিস</button>
      ${q.source === 'custom' ? `<button class="qd-act danger" id="d-del">${ic('trash')} মুছুন</button>` : ''}
    </div>

    ${related.length ? `<div class="qd-more">
      <p class="qd-more-h">একই অধ্যায়ের আরও প্রশ্ন</p>
      ${related.map(s => `<button class="qd-more-i" data-sim="${esc(s.id)}"><span>${esc(s.question_bn)}</span>${Array.isArray(s.board_years) && s.board_years.length ? `<span class="qd-more-years">বোর্ড: ${s.board_years.map(year => esc(num(year))).join(', ')}</span>` : ''}</button>`).join('')}
    </div>` : ''}
  </div></div>`;

  const close = () => { root.innerHTML = ''; };
  root.querySelector('[data-x]').onclick = close;
  root.querySelector('[data-close]').onclick = e => { if (e.target === e.currentTarget) close(); };
  document.addEventListener('keydown', function escKey(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', escKey); }
  });

  /* ---- the answer: plain text, straight from the backend ---- */
  const box = root.querySelector('#qd-answer');
  const paint = res => {
    if (!root.contains(box)) return;                  // modal was replaced meanwhile
    box.setAttribute('aria-busy', 'false');
    if (res.error) {
      box.innerHTML = `<p class="qd-missing err">${ic('triangle-exclamation')} উত্তর আনা যায়নি — সার্ভার ত্রুটি। <button class="qd-retry" id="qd-retry">আবার চেষ্টা করুন</button></p>`;
      const r = box.querySelector('#qd-retry');
      if (r) r.onclick = () => {
        box.setAttribute('aria-busy', 'true');
        box.innerHTML = `<div class="qd-loading" role="status"><span class="answer-loader" aria-hidden="true"></span><span>উত্তর আনা হচ্ছে…</span></div>`;
        DB.fetchAnswer(id, true).then(paint).catch(error => paint({ error }));
      };
      return;
    }
    const bn = (res.answer_bn || '').trim();
    const en = (res.answer_en || '').trim();
    if (!bn && !en) {
      box.innerHTML = `<p class="qd-missing">${ic('note-sticky')} এই প্রশ্নের উত্তর এখনো যোগ করা হয়নি।</p>`;
      return;
    }
    box.innerHTML = `${bn ? `<div class="qd-ans-text">${answerHTML(bn)}</div>` : ''}
      ${en ? `<div class="qd-ans-text qd-dim">${answerHTML(en)}</div>` : ''}`;
  };
  const local = { answer_bn: q.answer_bn || null, answer_en: q.answer_en || null, error: null };
  DB.fetchAnswer(id).then(res => paint(res.error && (local.answer_bn || local.answer_en) ? local : res))
    .catch(error => paint(local.answer_bn || local.answer_en ? local : { error }));

  /* ---- quiet actions ---- */
  root.querySelector('#d-star').onclick = async () => { await DB.toggleBookmark(id); refreshCounts(); openQuestion(id); render(); };
  root.querySelector('#d-paper').onclick = () => { toggleInPaper(id); openQuestion(id); };
  root.querySelector('#d-copy').onclick = () => copyText(formatQuestion(q));
  root.querySelector('#d-practice').onclick = () => { close(); startPractice([id], 'single'); go('practice'); };
  const del = root.querySelector('#d-del');
  if (del) del.onclick = async () => { if (await confirmDlg('প্রশ্ন মুছুন?', 'এই প্রশ্ন স্থায়ীভাবে মুছে ফেলা হবে।', 'মুছুন')) { await DB.deleteQuestion(id); close(); toast('মুছে ফেলা হয়েছে'); render(); } };
  root.querySelectorAll('[data-sim]').forEach(b => b.onclick = () => openQuestion(b.dataset.sim));
}

/* ------------------------------------------------------------- router */
const ROUTES = ['home', 'bank', 'practice', 'builder', 'saved', 'insights', 'create', 'account',
                'dashboard', 'questions', 'answers', 'lessons', 'tools'];
function render() {
  if (window.RICH_EDITOR) RICH_EDITOR.destroyAll();   // a re-render kills the host
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.route === S.route));
  $('#sidebar').classList.remove('open');
  ({ home: renderHome, bank: renderBank, practice: renderPractice, builder: renderBuilder,
     saved: renderSaved, insights: renderInsights, create: renderCreate, account: renderAccount,
     dashboard: renderDashboard, questions: renderQuestions, answers: renderAnswerUpload, lessons: renderLessons,
     tools: renderTools }[S.route] || renderHome)();
  refreshCounts();
}
function refreshCounts() {
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v || ''; };
  set('#cnt-bank', num(qs().length));
  set('#cnt-saved', num(DB.store.bookmarks.length));
  set('#cnt-builder', num(S.paper.items.length));
  set('#cnt-practice', num(DB.store.practice.length));
  DB.updateSyncBadge();
}
function route() {
  const h = location.hash.replace('#/', '') || 'home';
  S.route = ROUTES.includes(h) ? h : 'home';
  render();
}
/* Navigate even when the hash is already the target (no hashchange fires then). */
function go(h) {
  const target = '#/' + h;
  if (location.hash === target) route(); else location.hash = target;
}
window.go = go;

/* ------------------------------------------------------------- HOME */
function renderHome() {
  const all = qs();
  const board = all.filter(q => q.board_count > 0);
  const top = [...all].sort((a, b) => b.importance_score - a.importance_score).slice(0, 6);
  const masteryAll = subjectMastery('all');
  const byYear = {}; board.forEach(q => (q.board_years || []).forEach(y => byYear[y] = (byYear[y] || 0) + 1));
  const yearRows = Object.entries(byYear).sort((a, b) => b[0] - a[0]).slice(0, 8);
  const maxYear = Math.max(1, ...yearRows.map(r => r[1]));
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'সুপ্রভাত' : hour < 18 ? 'শুভ দুপুর' : 'শুভ সন্ধ্যা';

  $('#view').innerHTML = `
  <div class="view-head"><div><h1>${greet} <i class="fa-solid fa-hand-sparkles" style="color:var(--gold)"></i></h1><p class="muted" style="margin:0">আজ ${num(DB.store.practice.length)}টি প্রশ্ন প্র্যাকটিস করেছেন · স্ট্রিক ${num(streakDays())} দিন</p></div>
    <div class="row"><button class="btn" onclick="location.hash='#/insights'">${ic('chart-simple')} ইনসাইটস</button><button class="btn primary" onclick="location.hash='#/bank'">${ic('book-open')} ব্যাংক খুলুন</button></div></div>

  <div class="grid stat-grid">
    <div class="card stat"><span class="ic">${ic('book-open')}</span><div class="num">${num(all.length)}</div><div class="lbl">মোট প্রশ্ন</div></div>
    <div class="card stat"><span class="ic">${ic('bullseye')}</span><div class="num">${num(board.length)}</div><div class="lbl">বোর্ড প্রশ্ন</div></div>
    <div class="card stat"><span class="ic">${ic('star')}</span><div class="num">${num(all.filter(q => q.importance_tier === 'top').length)}</div><div class="lbl">অতি গুরুত্বপূর্ণ</div></div>
    <div class="card stat"><span class="ic">${ic('brain')}</span><div class="num">${num(masteryAll)}%</div><div class="lbl">মাস্টারি</div></div>
    <div class="card stat"><span class="ic">${ic('fire')}</span><div class="num">${num(streakDays())}</div><div class="lbl">দিনের স্ট্রিক</div></div>
  </div>

  <h2>আমার বিষয়সমূহ</h2>
  <div class="grid subj-grid">
    ${DB.store.subjects.map(s => {
      const list = all.filter(q => q.subject_id === s.id);
      const m = subjectMastery(s.id);
      return `<div class="card subj-card" style="--sc:${esc(s.color || '#4f46e5')}" onclick="pickSubject('${esc(s.id)}')">
        <div class="row spread"><span class="big">${subjectIcon(s)}</span><span class="badge">${num(list.length)} প্রশ্ন</span></div>
        <h3>${esc(s.name_bn)}</h3><p class="muted small" style="margin:.2rem 0">${esc(s.name_en || '')} · ${num(list.filter(q => q.board_count > 0).length)}টি বোর্ড প্রশ্ন</p>
        <div class="progress"><i style="width:${m}%"></i></div><p class="tiny muted" style="margin:.3rem 0 0">মাস্টারি ${num(m)}%</p></div>`;
    }).join('')}
  </div>

  <div class="grid mt" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
    <div class="card"><h3>${ic('chart-line')} সালভিত্তিক বোর্ড প্রশ্ন</h3><div class="bars">
      ${yearRows.map(([y, c]) => `<div class="bar-row"><span>${num(y)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round(c / maxYear * 100)}%"></div></div><b>${num(c)}</b></div>`).join('') || '<p class="muted">তথ্য নেই</p>'}
    </div></div>
    <div class="card"><h3>${ic('bolt')} দ্রুত অ্যাকশন</h3><div class="grid" style="grid-template-columns:1fr 1fr">
      <button class="btn" onclick="quickPractice('board')">${ic('bullseye')} বোর্ড রিভিশন</button>
      <button class="btn" onclick="quickPractice('weak')">${ic('arrow-rotate-left')} দুর্বল প্রশ্ন</button>
      <button class="btn" onclick="location.hash='#/builder'">${ic('file-pen')} প্রশ্নপত্র তৈরি</button>
      <button class="btn" onclick="location.hash='#/create'">${ic('circle-plus')} নতুন প্রশ্ন</button>
      <button class="btn" onclick="location.hash='#/saved'">${ic('star')} সাজেশন তালিকা</button>
      <button class="btn" onclick="location.hash='#/insights'">${ic('chart-simple')} বিশ্লেষণ</button>
    </div></div>
  </div>

  <h2>${ic('fire')} সবচেয়ে গুরুত্বপূর্ণ প্রশ্ন</h2>
  <div class="grid" id="home-top">${top.map((q, i) => qCard(q, i)).join('')}</div>`;
  bindQCards($('#home-top'));
}
window.pickSubject = id => { S.subjectId = id; S.chapterId = 'all'; S.shown = 30; go('bank'); };
window.quickPractice = mode => { startPractice(null, mode); go('practice'); };

/* ------------------------------------------------------------- BANK */
function renderBank() {
  const chapters = S.subjectId === 'all' ? DB.store.chapters : DB.store.chapters.filter(c => c.subject_id === S.subjectId);
  const list = filteredQuestions();
  const shownList = list.slice(0, S.shown);
  $('#view').innerHTML = `
  <div class="view-head"><div><h1>${ic('book-open')} প্রশ্নব্যাংক</h1><p class="muted" style="margin:0">${num(list.length)}টি প্রশ্ন পাওয়া গেছে</p></div>
    <button class="btn" id="reset-f">${ic('arrow-rotate-left')} ফিল্টার রিসেট</button></div>

  <div class="card mb">
    <div class="filters">
      <select class="input" id="f-subject"><option value="all">সব বিষয়</option>
        ${DB.store.subjects.map(s => `<option value="${esc(s.id)}" ${S.subjectId === s.id ? 'selected' : ''}>${esc(s.name_bn)}</option>`).join('')}</select>
      <select class="input" id="f-type" title="প্রশ্নের ধরন">
        <option value="all">সব ধরন (${num(qs().length)})</option>
        ${Object.entries(TYPE).map(([k, v]) => {
          const n = qs().filter(q => q.base_type === k && !q.is_extra).length;
          const nx = qs().filter(q => q.base_type === k && q.is_extra).length;
          return `<option value="${k}" ${S.type === k ? 'selected' : ''}>${v.label} (${num(n)})</option>` +
                 (nx ? `<option value="extra:${k}" ${S.type === 'extra:' + k ? 'selected' : ''}>অতিরিক্ত ${v.label} (${num(nx)})</option>` : '');
        }).join('')}</select>
      <select class="input" id="f-tier"><option value="all">সব গুরুত্ব</option>
        ${Object.entries(TIER).map(([k, v]) => `<option value="${k}" ${S.tier === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
      <select class="input" id="f-year"><option value="all">সব সাল</option>
        ${years().map(y => `<option value="${y}" ${String(S.year) === String(y) ? 'selected' : ''}>${num(y)}</option>`).join('')}</select>
      <select class="input" id="f-sort">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}" ${S.sort === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
    </div>
    <div class="filters">
      <button class="chip ${S.boardOnly ? 'on' : ''}" data-t="boardOnly">${ic('bullseye')} শুধু বোর্ড</button>
      <button class="chip ${S.extraOnly ? 'on' : ''}" data-t="extraOnly">${ic('circle-plus')} অতিরিক্ত</button>
      <button class="chip ${S.starredOnly ? 'on' : ''}" data-t="starredOnly">${ic('star')} সংরক্ষিত</button>
      ${S.query ? `<span class="badge">${ic('magnifying-glass')} “${esc(S.query)}” <a href="#" id="clear-q" aria-label="মুছুন">${ic('xmark')}</a></span>` : ''}
    </div>
    <div class="chapter-row">
      <button class="chip ${S.chapterId === 'all' ? 'on' : ''}" data-ch="all">সব অধ্যায়</button>
      ${chapters.map(c => `<button class="chip ${S.chapterId === c.id ? 'on' : ''}" data-ch="${esc(c.id)}">${esc(c.title_bn)}</button>`).join('')}
    </div>
  </div>

  <div class="grid" id="bank-list">${shownList.map((q, i) => qCard(q, i)).join('') || emptyState('কোনো প্রশ্ন পাওয়া যায়নি', 'ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।')}</div>
  ${list.length > S.shown ? `<div class="row-end mt"><button class="btn" id="load-more">আরও দেখুন (${num(list.length - S.shown)}টি বাকি)</button></div>` : ''}`;

  const rerender = () => { S.shown = 30; renderBank(); };
  $('#f-subject').onchange = e => { S.subjectId = e.target.value; S.chapterId = 'all'; rerender(); };
  $('#f-type').onchange = e => { S.type = e.target.value; rerender(); };
  $('#f-tier').onchange = e => { S.tier = e.target.value; rerender(); };
  $('#f-year').onchange = e => { S.year = e.target.value; rerender(); };
  $('#f-sort').onchange = e => { S.sort = e.target.value; rerender(); };
  $$('#view [data-t]').forEach(b => b.onclick = () => { S[b.dataset.t] = !S[b.dataset.t]; rerender(); });
  $$('#view [data-ch]').forEach(b => b.onclick = () => { S.chapterId = b.dataset.ch; rerender(); });
  $('#reset-f').onclick = () => { resetFilters(); renderBank(); };
  const cq = $('#clear-q'); if (cq) cq.onclick = e => { e.preventDefault(); S.query = ''; $('#global-search').value = ''; rerender(); };
  const lm = $('#load-more'); if (lm) lm.onclick = () => { S.shown += 30; renderBank(); };
  bindQCards($('#bank-list'));
}
function emptyState(title, sub) {
  return `<div class="card empty"><span class="big">${ic('magnifying-glass')}</span><b>${esc(title)}</b><p class="muted" style="margin:.3rem 0 0">${esc(sub)}</p></div>`;
}

/* ------------------------------------------------------------- init */
document.addEventListener('DOMContentLoaded', async () => {
  showSkeleton(S.route || 'home', 'অ্যাপ চালু হচ্ছে…');
  const boot = LOADER.start('অ্যাপ চালু হচ্ছে…');
  $('#device-id').textContent = DB.deviceId.slice(0, 8);
  const theme = localStorage.getItem('ms_theme') || 'light';
  document.documentElement.dataset.theme = theme;
  $('#theme-btn').innerHTML = ic(theme === 'dark' ? 'sun' : 'moon');
  $('#theme-btn').onclick = () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t; localStorage.setItem('ms_theme', t);
    $('#theme-btn').innerHTML = ic(t === 'dark' ? 'sun' : 'moon');
    if (window.RICH_EDITOR) RICH_EDITOR.syncTheme();
  };
  $('#bn-btn').textContent = S.bnNums ? '১২৩' : '123';
  $('#bn-btn').onclick = () => { S.bnNums = !S.bnNums; localStorage.setItem('ms_bn', S.bnNums ? '1' : '0'); $('#bn-btn').textContent = S.bnNums ? '১২৩' : '123'; render(); };
  $('#menu-btn').onclick = () => $('#sidebar').classList.toggle('open');
  $('#quick-create').onclick = () => go('create');
  $('#global-search').addEventListener('input', debounce(e => {
    S.query = e.target.value.trim(); S.shown = 30;
    if (S.route !== 'bank') go('bank'); else renderBank();
  }, 250));
  window.addEventListener('hashchange', route);

  /* auth first: a confirmed-email redirect can create a session on arrival */
  try { AUTH.init(); await AUTH.restore(); } catch (e) { console.warn('auth restore failed', e); }
  await AUTH_UI.handleRedirect().catch(() => {});
  refreshAuthUI();
  AUTH.onChange(() => refreshAuthUI());

  await LOADER.track(DB.loadBank(), 'প্রশ্নব্যাংক লোড হচ্ছে…');
  LOADER.track(DB.loadUserData(), 'আপনার ডেটা আনা হচ্ছে…').catch(() => {});
  DB.flushQueue();
  boot();
  route();
});
