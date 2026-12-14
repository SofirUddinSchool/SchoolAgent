/* ==========================================================================
   Data layer — Supabase first, bundled bank + localStorage as offline layer.
   Every write is mirrored locally first, then synced; failed syncs are queued
   and replayed. Reactive mirrors live in `ui` (lib/state.ts).
   ========================================================================== */
import { APP_CONFIG } from '@/config';
import { sb } from '@/lib/supabase';
import { ui, lsGet, lsSet } from '@/lib/state';
import { toast, toBn, uid } from '@/lib/utils';
import type { Bookmark, Chapter, Paper, PracticeLog, Question, Subject, SyncOp } from '@/types';

interface BundledRow {
  id: string; trade_id: string; trade_name?: string; chapter: string; chapter_num: number;
  section: string; base_type: string; is_extra?: boolean; q_no: number; question: string;
  alternatives?: { text: string; years: number[] }[]; board_years?: number[]; board_count?: number;
  importance_score?: number; importance_tier?: string; topic_tags?: string[];
}

interface Store {
  subjects: Subject[];
  chapters: Chapter[];
  questions: Question[];
  bookmarks: Bookmark[];
  papers: Paper[];
  practice: PracticeLog[];
  queue: SyncOp[];
}

const ls = {
  get<T>(k: string, d: T): T { try { const v = lsGet(k); return v ? JSON.parse(v) as T : d; } catch { return d; } },
  set(k: string, v: unknown): void { lsSet(k, JSON.stringify(v)); },
};

/* Device id is only minted in the browser; on the server it is a placeholder. */
const IS_SERVER = typeof window === 'undefined';
let deviceId = (IS_SERVER ? '' : lsGet('ms_device_id')) || '';
if (!deviceId) { deviceId = IS_SERVER ? 'server' : uid(); if (!IS_SERVER) lsSet('ms_device_id', deviceId); }

/* On the server the store starts empty and is filled by the SSR prefetch
   (hydrateStore) from the questions passed in through the request context. */
const store: Store = IS_SERVER ? {
  subjects: [], chapters: [], questions: [], bookmarks: [], papers: [], practice: [], queue: [],
} : {
  subjects: ls.get<Subject[]>('ms_subjects', []),
  chapters: ls.get<Chapter[]>('ms_chapters', []),
  questions: ls.get<Question[]>('ms_questions', []),
  bookmarks: ls.get<Bookmark[]>('ms_bookmarks', []),
  papers: ls.get<Paper[]>('ms_papers', []),
  practice: ls.get<PracticeLog[]>('ms_practice', []),
  queue: ls.get<SyncOp[]>('ms_queue', []),
};

function syncBadgeState(): void {
  ui.subjects = store.subjects;
  ui.chapters = store.chapters;
  ui.questions = store.questions;
  ui.bookmarks = store.bookmarks;
  ui.papers = store.papers;
  ui.practiceLog = store.practice;
  ui.queueLen = store.queue.length;
  ui.remoteError = remoteError;
}
function persist(): void {
  ls.set('ms_subjects', store.subjects); ls.set('ms_chapters', store.chapters);
  ls.set('ms_questions', store.questions); ls.set('ms_bookmarks', store.bookmarks);
  ls.set('ms_papers', store.papers); ls.set('ms_practice', store.practice); ls.set('ms_queue', store.queue);
  syncBadgeState();
}

const online = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false);
let remoteError: unknown = null;
let syncing = false;

async function runOp(op: SyncOp): Promise<void> {
  if (!sb) return;
  const { table, action, payload, match } = op;
  let res: { error: unknown } | null = null;
  if (action === 'insert') res = await (sb.from(table) as any).insert(payload);
  else if (action === 'upsert') res = await (sb.from(table) as any).upsert(payload);
  else if (action === 'update') res = await (sb.from(table) as any).update(payload).match(match);
  else if (action === 'delete') res = await (sb.from(table) as any).delete().match(match);
  if (res && res.error) throw res.error;
}

async function flushQueue(): Promise<void> {
  if (!sb || !online() || syncing || !store.queue.length) return;
  syncing = true;
  const remaining: SyncOp[] = [];
  for (const op of store.queue) {
    try { await runOp(op); } catch { remaining.push(op); }
  }
  store.queue = remaining;
  persist();
  syncing = false;
}

function enqueue(op: SyncOp): void { store.queue.push(op); persist(); void flushQueue(); }
async function sync(op: SyncOp): Promise<void> {
  if (!sb) return;
  try { if (online()) { await runOp(op); return; } } catch { /* queue it */ }
  enqueue(op);
}

const Q_COLS = ['id', 'subject_id', 'chapter_id', 'chapter_num', 'section', 'base_type', 'is_extra', 'q_no',
  'question_bn', 'question_en', 'answer_bn', 'answer_en', 'alternatives', 'board_years', 'board_count',
  'importance_score', 'importance_tier', 'topic_tags', 'source', 'is_published', 'created_by'];
const pickCols = (obj: Record<string, any>, cols: string[]) =>
  Object.fromEntries(Object.entries(obj).filter(([k, v]) => cols.includes(k) && v !== undefined));

function normalizeBankRow(r: any): Question {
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

function normalizeBundled(q: BundledRow): Question {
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

function deriveSubjectsChapters(questions: Question[]): { subjects: Subject[]; chapters: Chapter[] } {
  const sMap = new Map<string, Subject>(), cMap = new Map<string, Chapter>();
  for (const q of questions) {
    if (!sMap.has(q.subject_id)) sMap.set(q.subject_id, { id: q.subject_id, name_bn: q.subject_name || q.subject_id, name_en: '', color: '#4f46e5', icon: 'book-open', sort_order: sMap.size });
    if (q.chapter_id && !cMap.has(q.chapter_id)) cMap.set(q.chapter_id, { id: q.chapter_id, subject_id: q.subject_id, chapter_num: q.chapter_num, title_bn: q.chapter_title || q.chapter_id, sort_order: q.chapter_num || 0 });
  }
  return { subjects: [...sMap.values()], chapters: [...cMap.values()] };
}

const BANK_TAG = 'bank-v6';

async function autoSeed(rows: Question[]): Promise<number> {
  if (!sb) return 0;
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

function hydrateStore(questions: Question[], subjects: Subject[], chapters: Chapter[]): void {
  /* The SSR payload omits answers (they are large). Keep any answers the
     browser already has for the same question id. */
  const prev = new Map(store.questions.map(q => [q.id, q]));
  store.questions = questions.map(q => {
    const old = prev.get(q.id);
    return old && !q.answer_bn && !q.answer_en ? { ...q, answer_bn: old.answer_bn, answer_en: old.answer_en } : q;
  });
  store.subjects = subjects;
  store.chapters = chapters;
  syncBadgeState();
}

async function loadBank(): Promise<Question[]> {
  if (typeof window !== 'undefined') {
    try {
      if (localStorage.getItem('ms_bank_tag') !== BANK_TAG) {
        localStorage.removeItem('ms_questions'); localStorage.removeItem('ms_subjects'); localStorage.removeItem('ms_chapters');
        store.questions = []; store.subjects = []; store.chapters = [];
        localStorage.setItem('ms_bank_tag', BANK_TAG);
      }
    } catch { /* ignore */ }
  }

  /* 1) bundled bank (instant, offline-safe) */
  let bundled: Question[] = [];
  try {
    const res = await fetch(APP_CONFIG.bankDataUrl, { cache: 'force-cache' });
    const raw = (await res.json()) as BundledRow[];
    bundled = raw.map(normalizeBundled);
    const tradeNames: Record<string, string> = {};
    const chapterNames: Record<string, string> = {};
    raw.forEach(q => { if (q.trade_name) tradeNames[q.trade_id] = q.trade_name; if (q.chapter) chapterNames[q.id] = q.chapter; });
    bundled.forEach(q => { q.subject_name = tradeNames[q.subject_id]; q.chapter_title = chapterNames[q.id] || ''; });
  } catch (e) { console.warn('Bundled bank unavailable', e); }

  /* 2) Supabase bank (source of truth when reachable) */
  let remote: Question[] = [];
  remoteError = null;
  if (sb) {
    try {
      const { data, error } = await sb.from('questions').select('*').eq('is_published', true).order('created_at', { ascending: true }).limit(3000);
      if (error) remoteError = error;
      else if (data && data.length) remote = data.map(normalizeBankRow);
    } catch (e) { remoteError = e; console.warn('Supabase bank load failed', e); }
  }

  const byId = new Map<string, Question>();
  bundled.forEach(q => byId.set(q.id, q));
  remote.forEach(q => byId.set(q.id, q));
  /* Keep answers already loaded (SSR snapshot / local cache) when the fresh
     bundled row has none and Supabase is unreachable. */
  const prevAns = new Map(store.questions.map(q => [q.id, q]));
  store.questions = [...byId.values()].map(q => {
    const old = prevAns.get(q.id);
    return old && !q.answer_bn && !q.answer_en ? { ...q, answer_bn: old.answer_bn, answer_en: old.answer_en } : q;
  });

  if (sb) {
    try {
      const [sRes, cRes] = await Promise.all([
        sb.from('subjects').select('*').order('sort_order'),
        sb.from('chapters').select('*').order('sort_order'),
      ]);
      if (sRes.data?.length) store.subjects = sRes.data as Subject[];
      if (cRes.data?.length) store.chapters = cRes.data as Chapter[];
    } catch { /* ignore */ }
  }
  if (!store.subjects.length) {
    const d = deriveSubjectsChapters(store.questions);
    store.subjects = d.subjects; store.chapters = d.chapters;
  }
  store.questions.forEach(q => {
    q.subject_name = store.subjects.find(s => s.id === q.subject_id)?.name_bn || q.subject_name || q.subject_id;
    q.chapter_title = store.chapters.find(c => c.id === q.chapter_id)?.title_bn || q.chapter_title || '';
  });
  persist();

  /* 3) first-run auto-seed, only after a successful empty read */
  if (sb && APP_CONFIG.autoSeedBank && bundled.length && remote.length === 0 && !remoteError && !ls.get('ms_seeded', false)) {
    autoSeed(bundled).catch(e => console.warn('Auto-seed failed', e));
  }
  return store.questions;
}

async function seedBankNow(): Promise<number> {
  if (!sb) { toast('Supabase ক্লায়েন্ট লোড হয়নি — অফলাইন মোডে আছেন', 'err'); return 0; }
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
  } catch (e: any) {
    console.error(e);
    const msg = e?.message || String(e);
    toast(/permission denied|JWT|401|not authorized/i.test(msg)
      ? 'অনুমতি নেই — শুধু অ্যাডমিন প্রশ্নব্যাংক সিঙ্ক করতে পারেন, অথবা ডেটাবেস GRANT/RLS ঠিক করুন'
      : 'সিঙ্ক ব্যর্থ: ' + msg, 'err');
    return 0;
  }
}

async function loadUserData(): Promise<void> {
  if (!sb) return;
  try {
    const [b, p, pl] = await Promise.all([
      sb.from('bookmarks').select('question_id,note,created_at').eq('device_id', deviceId),
      sb.from('exam_papers').select('*').eq('device_id', deviceId).order('updated_at', { ascending: false }),
      sb.from('practice_log').select('question_id,grade,created_at').eq('device_id', deviceId).order('created_at', { ascending: false }).limit(3000),
    ]);
    if (b.data) store.bookmarks = b.data as Bookmark[];
    if (p.data) store.papers = p.data as Paper[];
    if (pl.data) store.practice = pl.data as PracticeLog[];
    persist();
  } catch (e) { console.warn('User data load failed', e); }
}

const answerCache = new Map<string, { answer_bn: string | null; answer_en: string | null; error: unknown; offline?: boolean }>();

export const DB = {
  store,
  deviceId,
  get remoteError() { return remoteError; },
  get online() { return online(); },

  isBookmarked: (qid: string): boolean => store.bookmarks.some(b => b.question_id === qid),

  async toggleBookmark(qid: string): Promise<void> {
    const i = store.bookmarks.findIndex(b => b.question_id === qid);
    if (i >= 0) {
      store.bookmarks.splice(i, 1); persist();
      await sync({ table: 'bookmarks', action: 'delete', match: { question_id: qid, device_id: deviceId } });
    } else {
      store.bookmarks.unshift({ question_id: qid, note: '', created_at: new Date().toISOString() }); persist();
      await sync({ table: 'bookmarks', action: 'insert', payload: { question_id: qid, device_id: deviceId } });
    }
  },

  async savePaper(paper: Paper): Promise<void> {
    const row: Paper = { ...paper, id: paper.id || uid() };
    const i = store.papers.findIndex(p => p.id === row.id);
    if (i >= 0) store.papers[i] = row; else store.papers.unshift(row);
    persist();
    const remoteRow = { id: row.id, title: row.title, subject_id: (paper as any).subject_id || null, config: (paper as any).config || {}, items: row.items, total_marks: (paper as any).total_marks || 0, device_id: deviceId, updated_at: new Date().toISOString() };
    await sync({ table: 'exam_papers', action: 'upsert', payload: remoteRow });
  },

  async deletePaper(id: string): Promise<void> {
    store.papers = store.papers.filter(p => p.id !== id); persist();
    await sync({ table: 'exam_papers', action: 'delete', match: { id, device_id: deviceId } });
  },

  async logPractice(qid: string, grade: string): Promise<void> {
    store.practice.unshift({ question_id: qid, grade, created_at: new Date().toISOString() });
    persist();
    await sync({ table: 'practice_log', action: 'insert', payload: { question_id: qid, device_id: deviceId, grade } });
  },

  async upsertQuestion(q: Question): Promise<void> {
    const i = store.questions.findIndex(x => x.id === q.id);
    if (i >= 0) store.questions[i] = q; else store.questions.unshift(q);
    persist();
    await sync({ table: 'questions', action: 'upsert', payload: pickCols({ ...q, created_by: deviceId }, Q_COLS) });
  },

  async deleteQuestion(id: string): Promise<void> {
    store.questions = store.questions.filter(q => q.id !== id);
    store.bookmarks = store.bookmarks.filter(b => b.question_id !== id);
    persist();
    await sync({ table: 'questions', action: 'delete', match: { id } });
  },

  async fetchAnswer(id: string, force = false): Promise<{ answer_bn: string | null; answer_en: string | null; error: unknown; offline?: boolean }> {
    /* When the full row is already loaded locally (browser bank fetch), the
       answer is right there — no network round-trip needed. */
    if (!force) {
      const local = store.questions.find(q => q.id === id);
      if (local && (local.answer_bn || local.answer_en)) {
        const out = { answer_bn: local.answer_bn || null, answer_en: local.answer_en || null, error: null };
        answerCache.set(id, out);
        return out;
      }
    }
    const hit = answerCache.get(id);
    if (hit && !force) return hit;
    if (!sb) return { answer_bn: null, answer_en: null, error: null, offline: true };
    try {
      const { data, error } = await sb.from('questions').select('id,answer_bn,answer_en').eq('id', id).maybeSingle();
      if (error) { remoteError = error; syncBadgeState(); return { answer_bn: null, answer_en: null, error }; }
      if (!data) return { answer_bn: null, answer_en: null, error: null };
      const out = { answer_bn: (data as any).answer_bn || null, answer_en: (data as any).answer_en || null, error: null };
      answerCache.set(id, out);
      const i = store.questions.findIndex(x => x.id === id);
      if (i >= 0) {
        store.questions[i].answer_bn = out.answer_bn || '';
        store.questions[i].answer_en = out.answer_en || '';
        persist();
      }
      return out;
    } catch (e) {
      remoteError = e; syncBadgeState();
      return { answer_bn: null, answer_en: null, error: e };
    }
  },

  forgetAnswer(id?: string): void { if (id) answerCache.delete(id); else answerCache.clear(); },

  async upsertSubject(s: Subject): Promise<void> {
    const i = store.subjects.findIndex(x => x.id === s.id);
    if (i >= 0) store.subjects[i] = s; else store.subjects.push(s);
    persist();
    await sync({ table: 'subjects', action: 'upsert', payload: s });
  },

  async upsertChapter(c: Chapter): Promise<void> {
    const i = store.chapters.findIndex(x => x.id === c.id);
    if (i >= 0) store.chapters[i] = c; else store.chapters.push(c);
    persist();
    await sync({ table: 'chapters', action: 'upsert', payload: c });
  },

  hydrateStore,
  loadBank,
  refreshBank: loadBank,
  loadUserData,
  flushQueue,
  seedBankNow,
  saveLocal: persist,
  syncBadgeState,
};

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { syncBadgeState(); void flushQueue(); });
  window.addEventListener('offline', syncBadgeState);
  syncBadgeState();
}
