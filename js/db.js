/* ==========================================================================
   Data layer — Supabase first, bundled bank + localStorage as offline layer.
   Identity: a per-device UUID (no login needed). Every write is mirrored
   locally first, then synced; failed syncs are queued and replayed.
   ========================================================================== */
const DB = (() => {
  const cfg = window.APP_CONFIG;
  let sb = null;
  try { if (window.supabase) sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey); } catch (e) { console.warn('Supabase init failed', e); }

  /* ---- device identity ---- */
  let deviceId = localStorage.getItem('ms_device_id');
  if (!deviceId) { deviceId = uid(); localStorage.setItem('ms_device_id', deviceId); }

  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  /* ---- in-memory stores (mirrored to localStorage) ---- */
  const store = {
    subjects: ls.get('ms_subjects', []),
    chapters: ls.get('ms_chapters', []),
    questions: ls.get('ms_questions', []),
    bookmarks: ls.get('ms_bookmarks', []),       // [{question_id, note, created_at}]
    papers: ls.get('ms_papers', []),             // exam papers
    practice: ls.get('ms_practice', []),         // [{question_id, grade, created_at}]
    queue: ls.get('ms_queue', []),               // pending sync ops
  };
  const persist = () => {
    ls.set('ms_subjects', store.subjects); ls.set('ms_chapters', store.chapters);
    ls.set('ms_questions', store.questions); ls.set('ms_bookmarks', store.bookmarks);
    ls.set('ms_papers', store.papers); ls.set('ms_practice', store.practice); ls.set('ms_queue', store.queue);
  };

  const online = () => navigator.onLine !== false;
  /* last backend read error (e.g. 401 from a missing GRANT) — surfaced in the UI
     instead of silently falling back to the bundled bank */
  let remoteError = null;
  let syncing = false;
  async function flushQueue() {
    if (!sb || !online() || syncing || !store.queue.length) return;
    syncing = true;
    const remaining = [];
    for (const op of store.queue) {
      try { await runOp(op); } catch (e) { remaining.push(op); }
    }
    store.queue = remaining; persist(); syncing = false;
    updateSyncBadge();
  }
  async function runOp(op) {
    const { table, action, payload, match } = op;
    let res;
    if (action === 'insert') res = await sb.from(table).insert(payload);
    else if (action === 'upsert') res = await sb.from(table).upsert(payload);
    else if (action === 'update') res = await sb.from(table).update(payload).match(match);
    else if (action === 'delete') res = await sb.from(table).delete().match(match);
    if (res && res.error) throw res.error;   // PostgREST resolves with {error}
  }

  /* Only real table columns may be sent — app objects also carry joined labels. */
  const Q_COLS = ['id','subject_id','chapter_id','chapter_num','section','base_type','is_extra','q_no',
    'question_bn','question_en','answer_bn','answer_en','alternatives','board_years','board_count',
    'importance_score','importance_tier','topic_tags','source','is_published','created_by'];
  const pickCols = (obj, cols) => Object.fromEntries(Object.entries(obj).filter(([k, v]) => cols.includes(k) && v !== undefined));
  function enqueue(op) { store.queue.push(op); persist(); flushQueue(); }
  async function sync(op) {           // optimistic: local first, then remote
    if (!sb) return;                  // no backend at all: local-only, nothing to queue
    try { if (online()) { await runOp(op); return; } } catch (e) { /* fall through to queue */ }
    enqueue(op);
  }
  /* ---- bank loading ---- */
  function normalizeBankRow(r) {
    return {
      id: r.id, subject_id: r.subject_id, chapter_id: r.chapter_id,
      chapter_num: r.chapter_num, section: r.section, base_type: r.base_type,
      is_extra: !!r.is_extra, q_no: r.q_no, question_bn: r.question_bn,
      question_en: r.question_en || '', answer_bn: r.answer_bn || '', answer_en: r.answer_en || '',
      alternatives: r.alternatives || [], board_years: r.board_years || [],
      board_count: r.board_count || 0, importance_score: r.importance_score || 0,
      importance_tier: r.importance_tier || 'normal', topic_tags: r.topic_tags || [],
      source: r.source || 'bank', is_published: r.is_published !== false,
      status: r.status || 'published',
      created_at: r.created_at || null,
    };
  }
  function normalizeBundled(q) {
    return {
      id: q.id, subject_id: q.trade_id, chapter_id: `${q.trade_id}-ch${q.chapter_num}`,
      chapter_num: q.chapter_num, section: q.section, base_type: q.base_type,
      is_extra: !!q.is_extra, q_no: q.q_no, question_bn: q.question, question_en: '',
      answer_bn: '', answer_en: '', alternatives: q.alternatives || [],
      board_years: q.board_years || [], board_count: q.board_count || 0,
      importance_score: q.importance_score || 0, importance_tier: q.importance_tier || 'normal',
      topic_tags: q.topic_tags || [], source: 'bank', is_published: true, created_at: null,
    };
  }
  function deriveSubjectsChapters(questions) {
    const sMap = new Map(), cMap = new Map();
    for (const q of questions) {
      if (!sMap.has(q.subject_id)) sMap.set(q.subject_id, { id: q.subject_id, name_bn: q.subject_name || q.subject_id, name_en: '', color: '#4f46e5', icon: 'book-open', sort_order: sMap.size });
      if (q.chapter_id && !cMap.has(q.chapter_id)) cMap.set(q.chapter_id, { id: q.chapter_id, subject_id: q.subject_id, chapter_num: q.chapter_num, title_bn: q.chapter_title || q.chapter_id, sort_order: q.chapter_num || 0 });
    }
    return { subjects: [...sMap.values()], chapters: [...cMap.values()] };
  }

  /* A new build may ship a newer bundled bank (new ids, new answers, fixed
     sections). The bundled copy in localStorage is keyed by build tag so an old
     cache can never keep newer questions hidden. */
  const BANK_TAG = 'bank-v6';
  async function loadBank() {
    try {
      const tag = localStorage.getItem('ms_bank_tag');
      if (tag !== BANK_TAG) {
        localStorage.removeItem('ms_questions');
        localStorage.removeItem('ms_subjects');
        localStorage.removeItem('ms_chapters');
        store.questions = []; store.subjects = []; store.chapters = [];
        localStorage.setItem('ms_bank_tag', BANK_TAG);
      }
    } catch {}

    /* 1) bundled bank (instant, offline-safe) */
    let bundled = [];
    try {
      const res = await fetch(cfg.bankDataUrl, { cache: 'force-cache' });
      const raw = await res.json();
      bundled = raw.map(normalizeBundled);
      const tradeNames = {}; raw.forEach(q => tradeNames[q.trade_id] = q.trade_name);
      bundled.forEach(q => { q.subject_name = tradeNames[q.subject_id]; q.chapter_title = raw.find(r => r.id === q.id)?.chapter || ''; });
    } catch (e) { console.warn('Bundled bank unavailable', e); }

    /* 2) Supabase bank (source of truth when reachable) */
    let remote = [];
    remoteError = null;
    if (sb) {
      try {
        const { data, error } = await sb.from('questions').select('*').eq('is_published', true).order('created_at', { ascending: true }).limit(3000);
        if (error) remoteError = error;
        else if (data && data.length) remote = data.map(normalizeBankRow);
      } catch (e) { remoteError = e; console.warn('Supabase bank load failed', e); }
    }

    /* merge: remote wins, bundled fills gaps (e.g. before first auto-seed) */
    const byId = new Map();
    bundled.forEach(q => byId.set(q.id, q));
    remote.forEach(q => byId.set(q.id, q));
    store.questions = [...byId.values()];

    /* subjects/chapters: prefer remote, else derive from bundled */
    if (sb) {
      try {
        const [sRes, cRes] = await Promise.all([sb.from('subjects').select('*').order('sort_order'), sb.from('chapters').select('*').order('sort_order')]);
        if (sRes.data?.length) store.subjects = sRes.data;
        if (cRes.data?.length) store.chapters = cRes.data;
      } catch {}
    }
    if (!store.subjects.length) { const d = deriveSubjectsChapters(store.questions); store.subjects = d.subjects; store.chapters = d.chapters; }
    store.questions.forEach(q => {
      q.subject_name = store.subjects.find(s => s.id === q.subject_id)?.name_bn || q.subject_name || q.subject_id;
      q.chapter_title = store.chapters.find(c => c.id === q.chapter_id)?.title_bn || q.chapter_title || '';
    });
    persist();

    /* 3) first-run auto-seed. Only when the read actually SUCCEEDED and returned
       nothing — a permission/401 error must never be mistaken for "empty bank",
       which would fire a pointless (and equally rejected) insert. */
    if (sb && cfg.autoSeedBank && bundled.length && remote.length === 0
        && !remoteError && !ls.get('ms_seeded', false)) {
      autoSeed(bundled).catch(e => console.warn('Auto-seed failed', e));
    }
    return store.questions;
  }

  /* Manual trigger from the UI (Create view). Seeds subjects, chapters and the
     full bundled bank; safe to run repeatedly (ignoreDuplicates upsert). */
  async function seedBankNow() {
    if (!sb) { toast('Supabase client লোড হয়নি — অফলাইন মোডে আছেন', 'err'); return 0; }
    if (!online()) { toast('ইন্টারনেট নেই', 'err'); return 0; }
    try {
      const d = deriveSubjectsChapters(store.questions);
      const su = await sb.from('subjects').upsert(d.subjects, { onConflict: 'id', ignoreDuplicates: true });
      if (su.error) throw su.error;
      const ch = await sb.from('chapters').upsert(d.chapters, { onConflict: 'id', ignoreDuplicates: true });
      if (ch.error) throw ch.error;
      const n = await autoSeed(store.questions);
      toast(`Supabase-এ ${toBn(n)}টি প্রশ্ন সিঙ্ক হয়েছে`, 'ok');
      return n;
    } catch (e) {
      console.error(e);
      const msg = e.message || String(e);
      toast(/permission denied|JWT|401|not authorized/i.test(msg)
        ? 'অনুমতি নেই — শুধু অ্যাডমিন প্রশ্নব্যাংক সিঙ্ক করতে পারেন, অথবা ডেটাবেস GRANT/RLS ঠিক করুন'
        : 'সিঙ্ক ব্যর্থ: ' + msg, 'err');
      return 0;
    }
  }

  async function autoSeed(rows) {
    toast('প্রশ্নব্যাংক Supabase-এ সিঙ্ক হচ্ছে…', 'info');
    let done = 0;
    const CH = 100;
    for (let i = 0; i < rows.length; i += CH) {
      const chunk = rows.slice(i, i + CH).map(q => ({
        id: q.id, subject_id: q.subject_id, chapter_id: q.chapter_id, chapter_num: q.chapter_num,
        section: q.section, base_type: q.base_type, is_extra: q.is_extra, q_no: q.q_no,
        question_bn: q.question_bn, alternatives: q.alternatives, board_years: q.board_years,
        board_count: q.board_count, importance_score: q.importance_score,
        importance_tier: q.importance_tier, topic_tags: q.topic_tags, source: 'bank', is_published: true,
      }));
      const { error } = await sb.from('questions').upsert(chunk, { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw error;
      done += chunk.length;
    }
    ls.set('ms_seeded', true);
    toast('প্রশ্নব্যাংক সিঙ্ক সম্পন্ন', 'ok');
    return done;
  }

  /* ---- user data: bookmarks / papers / practice ---- */
  async function loadUserData() {
    if (!sb) return;
    try {
      const [b, p, pl] = await Promise.all([
        sb.from('bookmarks').select('question_id,note,created_at').eq('device_id', deviceId),
        sb.from('exam_papers').select('*').eq('device_id', deviceId).order('updated_at', { ascending: false }),
        sb.from('practice_log').select('question_id,grade,created_at').eq('device_id', deviceId).order('created_at', { ascending: false }).limit(3000),
      ]);
      if (b.data) store.bookmarks = b.data;
      if (p.data) store.papers = p.data;
      if (pl.data) store.practice = pl.data;
      persist();
    } catch (e) { console.warn('User data load failed', e); }
  }

  const isBookmarked = qid => store.bookmarks.some(b => b.question_id === qid);
  async function toggleBookmark(qid) {
    const i = store.bookmarks.findIndex(b => b.question_id === qid);
    if (i >= 0) {
      store.bookmarks.splice(i, 1); persist();
      await sync({ table: 'bookmarks', action: 'delete', match: { question_id: qid, device_id: deviceId } });
    } else {
      const row = { question_id: qid, note: '', created_at: new Date().toISOString() };
      store.bookmarks.unshift(row); persist();
      await sync({ table: 'bookmarks', action: 'insert', payload: { question_id: qid, device_id: deviceId } });
    }
  }
  async function savePaper(paper) {
    const row = { ...paper, device_id: deviceId, updated_at: new Date().toISOString() };
    const i = store.papers.findIndex(p => p.id === row.id);
    if (i >= 0) store.papers[i] = row; else store.papers.unshift(row);
    persist();
    await sync({ table: 'exam_papers', action: 'upsert', payload: row });
  }
  async function deletePaper(id) {
    store.papers = store.papers.filter(p => p.id !== id); persist();
    await sync({ table: 'exam_papers', action: 'delete', match: { id, device_id: deviceId } });
  }
  async function logPractice(qid, grade) {
    store.practice.unshift({ question_id: qid, grade, created_at: new Date().toISOString() });
    persist();
    await sync({ table: 'practice_log', action: 'insert', payload: { question_id: qid, device_id: deviceId, grade } });
  }
  async function upsertQuestion(q) {
    const i = store.questions.findIndex(x => x.id === q.id);
    if (i >= 0) store.questions[i] = q; else store.questions.unshift(q);
    persist();
    await sync({ table: 'questions', action: 'upsert', payload: pickCols({ ...q, created_by: deviceId }, Q_COLS) });
  }
  async function deleteQuestion(id) {
    store.questions = store.questions.filter(q => q.id !== id);
    store.bookmarks = store.bookmarks.filter(b => b.question_id !== id);
    persist();
    await sync({ table: 'questions', action: 'delete', match: { id } });
  }
  /* Fetch one question's answers straight from the backend — used by the detail
     modal so what is shown is always the stored answer, never a local draft.
     Resolves {answer_bn, answer_en, error}; on a failed read nothing is cached
     and the caller can tell whether the backend actually had an answer. */
  const answerCache = new Map();
  async function fetchAnswer(id, force) {
    const hit = answerCache.get(id);
    if (hit && !force) return hit;
    if (!sb) return { answer_bn: null, answer_en: null, error: null, offline: true };
    try {
      const { data, error } = await sb.from('questions').select('id,answer_bn,answer_en').eq('id', id).maybeSingle();
      if (error) { remoteError = error; updateSyncBadge(); return { answer_bn: null, answer_en: null, error }; }
      if (!data) return { answer_bn: null, answer_en: null, error: null };
      const out = { answer_bn: data.answer_bn || null, answer_en: data.answer_en || null, error: null };
      answerCache.set(id, out);
      const i = store.questions.findIndex(x => x.id === id);   // keep local copy in step
      if (i >= 0) {
        store.questions[i].answer_bn = out.answer_bn || '';
        store.questions[i].answer_en = out.answer_en || '';
        persist();
      }
      return out;
    } catch (e) {
      remoteError = e; updateSyncBadge();
      return { answer_bn: null, answer_en: null, error: e };
    }
  }
  function forgetAnswer(id) { if (id) answerCache.delete(id); else answerCache.clear(); }

  async function upsertSubject(s) {
    const i = store.subjects.findIndex(x => x.id === s.id);
    if (i >= 0) store.subjects[i] = s; else store.subjects.push(s);
    persist();
    await sync({ table: 'subjects', action: 'upsert', payload: s });
  }
  async function upsertChapter(c) {
    const i = store.chapters.findIndex(x => x.id === c.id);
    if (i >= 0) store.chapters[i] = c; else store.chapters.push(c);
    persist();
    await sync({ table: 'chapters', action: 'upsert', payload: c });
  }

  function updateSyncBadge() {
    const el = $('#sync-badge'); if (!el) return;
    const set = (html, cls) => { el.innerHTML = html; el.className = 'sync-badge ' + cls; };
    if (!sb) return set(`${ic('circle-xmark')} অফলাইন মোড`, 'off');
    if (!online()) return set(`${ic('wifi')} অফলাইন`, 'off');
    if (remoteError) {
      const msg = remoteError.message || String(remoteError);
      el.innerHTML = `${ic('triangle-exclamation')} সার্ভার ত্রুটি`;
      el.className = 'sync-badge err';
      el.title = 'Supabase: ' + msg;
      return;
    }
    if (store.queue.length) return set(`${ic('cloud-arrow-up')} সিঙ্ক বাকি (${store.queue.length})`, 'pending');
    set(`${ic('circle-check')} সিঙ্কড`, 'ok');
  }

  window.addEventListener('online', () => { updateSyncBadge(); flushQueue(); });
  window.addEventListener('offline', updateSyncBadge);

  return {
    store, deviceId, isBookmarked, loadBank, loadUserData, flushQueue, updateSyncBadge,
    toggleBookmark, savePaper, deletePaper, logPractice, upsertQuestion, deleteQuestion,
    fetchAnswer, forgetAnswer,
    upsertSubject, upsertChapter, seedBankNow,
    refreshBank: loadBank,          // re-pull from Supabase after admin edits
    saveLocal: persist,
    get remoteError() { return remoteError; },
  };
})();
