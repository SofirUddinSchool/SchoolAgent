/* Server entry — renders the app to HTML for the requested URL.
   Runs inside the Vercel serverless function (api/ssr.js).

   Data: the question bank is read once per warm function (60s TTL) from
   Supabase and cached; the bundled bank in public/data/questions.json is the
   fallback. Answers are stripped from the SSR payload (they are fetched in
   the browser), except the short "question of the day" answer on the home
   page, which is computed here so the first paint already contains it.     */
import { createSSRApp } from 'vue';
import { renderToString } from '@vue/server-renderer';
import App from './App.vue';
import { createAppRouter } from './router';
import { ui, memStore } from '@/lib/state';
import { DB } from '@/lib/db';
import { authState } from '@/lib/auth';
import { snapshotState } from '@/lib/ssr-state';
import { makeServerSupabase } from '@/supabase-ssr';
import { createClient } from '@supabase/supabase-js';
import { APP_CONFIG } from '@/config';
import { normalizeQuestions, readBundledBank } from '@/server-bank';
import { DOMParser as LinkeDOMParser } from 'linkedom';
import { setAnswerDom } from '@/lib/utils';
import type { Chapter, Question, Subject } from '@/types';

export interface RenderCtx {
  req: { url?: string; headers: Record<string, string | string[] | undefined> };
  res: { setHeader: (k: string, v: string | string[]) => void; statusCode: number };
}

/* Server-side DOM (linkedom) so answers are sanitised with the same allow-list
   as in the browser and rendered as HTML during SSR. */
try {
  const baseDoc = new LinkeDOMParser().parseFromString('<html><body></body></html>', 'text/html') as any;
  setAnswerDom({
    document: baseDoc as Document,
    parse: (html: string) => {
      const d = new LinkeDOMParser().parseFromString(`<html><body>${html}</body></html>`, 'text/html') as any;
      return d.body as Element;
    },
  });
} catch (e) { console.error('SSR answer DOM unavailable', e); }

interface CacheEntry { at: number; questions: Question[]; subjects: Subject[]; chapters: Chapter[] }
let bankCache: CacheEntry | null = null;
const TTL = 60_000;

async function loadBankForServer(): Promise<{ questions: Question[]; subjects: Subject[]; chapters: Chapter[] }> {
  if (bankCache && Date.now() - bankCache.at < TTL && bankCache.questions.length) return bankCache;
  let questions: Question[] = [];
  let subjects: Subject[] = [];
  let chapters: Chapter[] = [];
  try {
    /* Plain anon client — bank reads never depend on the visitor's cookies. */
    const sb = createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const [qRes, sRes, cRes] = await Promise.all([
      sb.from('questions').select('*').eq('is_published', true).order('created_at', { ascending: true }).limit(3000),
      sb.from('subjects').select('*').order('sort_order'),
      sb.from('chapters').select('*').order('sort_order'),
    ]);
    if (qRes.error) console.error('SSR questions read failed', qRes.error.message);
    if (qRes.data?.length) questions = normalizeQuestions(qRes.data);
    if (sRes.data?.length) subjects = sRes.data as Subject[];
    if (cRes.data?.length) chapters = cRes.data as Chapter[];
  } catch (e) { console.error('SSR supabase bank read failed', e); }

  if (!questions.length) {
    try {
      const raw = await readBundledBank();
      questions = normalizeQuestions(raw);
      console.error('SSR using bundled bank:', questions.length);
    } catch (e) { console.error('SSR bundled bank read failed', e); }
  }
  if (!subjects.length) {
    const sMap = new Map<string, Subject>();
    const cMap = new Map<string, Chapter>();
    for (const q of questions) {
      if (!sMap.has(q.subject_id)) sMap.set(q.subject_id, { id: q.subject_id, name_bn: q.subject_name || q.subject_id, name_en: '', color: '#4f46e5', icon: 'book-open', sort_order: sMap.size });
      if (q.chapter_id && !cMap.has(q.chapter_id)) cMap.set(q.chapter_id, { id: q.chapter_id, subject_id: q.subject_id, chapter_num: q.chapter_num, title_bn: q.chapter_title || q.chapter_id, sort_order: q.chapter_num || 0 });
    }
    subjects = [...sMap.values()]; chapters = [...cMap.values()];
  }
  questions.forEach(q => {
    q.subject_name = subjects.find(s => s.id === q.subject_id)?.name_bn || q.subject_name || q.subject_id;
    q.chapter_title = chapters.find(c => c.id === q.chapter_id)?.title_bn || q.chapter_title || '';
  });
  /* Never cache an empty bank (a transient failure must not stick). */
  if (questions.length) bankCache = { at: Date.now(), questions, subjects, chapters };
  return { questions, subjects, chapters };
}

const PAGE_TITLES: Record<string, string> = {
  bank: 'প্রশ্নব্যাংক', practice: 'প্র্যাকটিস', builder: 'প্রশ্নপত্র বিল্ডার', saved: 'সংরক্ষিত', insights: 'বিশ্লেষণ',
  create: 'প্রশ্ন তৈরি', account: 'অ্যাকাউন্ট', dashboard: 'ড্যাশবোর্ড', questions: 'প্রশ্ন ও উত্তর', answers: 'উত্তর আপলোড',
  lessons: 'লেসন প্ল্যান', 'lesson-new': 'নতুন লেসন প্ল্যান', 'lesson-edit': 'লেসন প্ল্যান', tools: 'ক্লাস টুলস', question: 'প্রশ্ন',
};
const DESC = 'বোর্ড প্রশ্ন, অধ্যায়ভিত্তিক প্রশ্নোত্তর, ফ্ল্যাশকার্ড প্র্যাকটিস ও প্রশ্নপত্র বিল্ডার — সব এক জায়গায়, বিনামূল্যে।';

/* Which questions' answers must travel in the snapshot for this page. */
function answerIdsForRoute(routeName: string, url: string, questions: Question[]): string[] {
  if (!questions.length) return [];
  if (routeName === 'question') {
    const m = /^\/q\/([^/?#]+)/.exec(url);
    return m ? [decodeURIComponent(m[1])] : [];
  }
  if (routeName === 'home') {
    const d = new Date();
    const seed = d.getUTCFullYear() * 372 + (d.getUTCMonth() + 1) * 31 + d.getUTCDate();
    const f = questions[seed % questions.length];
    return f ? [f.id] : [];
  }
  return [];
}

export async function render(url: string, ctx: RenderCtx, origin = ''): Promise<{ html: string; head: string; title: string; description: string }> {
  /* Per-request state reset (the function can stay warm between requests). */
  for (const k of Object.keys(memStore)) delete memStore[k];
  authState.user = null; authState.profile = null;

  /* Auth: read the Supabase session cookies for this request. */
  let sbServer: ReturnType<typeof makeServerSupabase>['sb'] | null = null;
  try {
    const made = makeServerSupabase(ctx.req, ctx.res);
    sbServer = made.sb;
    const { data } = await sbServer.auth.getUser();
    if (data?.user) {
      authState.user = data.user;
      const { data: prof } = await sbServer.from('profiles').select('*').eq('id', data.user.id).maybeSingle();
      authState.profile = (prof as any) || null;
    }
  } catch { /* guest render */ }

  /* Bank data for this render. */
  const bank = await loadBankForServer();
  /* The server renders answers too; the snapshot only carries the answers of
     questions that are part of this page, so the payload stays small and the
     first client render hydrates with exactly the server HTML. */
  DB.hydrateStore(bank.questions, bank.subjects, bank.chapters);

  const router = createAppRouter();
  await router.push(url);
  await router.isReady();
  ui.route = String(router.currentRoute.value.name || 'home');

  const app = createSSRApp(App);
  app.use(router);
  const html = await renderToString(app);

  const keepAnswers = answerIdsForRoute(ui.route, url, bank.questions);
  const snapshot = JSON.stringify(snapshotState(ui.route, keepAnswers)).replace(/</g, '\\u003c');
  const stateTag = `<script>window.__MS_STATE__=${snapshot}</script>`;
  let title = ui.route === 'home' ? 'My School · Subject Question Intelligence' : `${PAGE_TITLES[ui.route] || ''} · My School`;
  let description = DESC;
  if (ui.route === 'question') {
    const m = /^\/q\/([^/?#]+)/.exec(url);
    const qid = m ? decodeURIComponent(m[1]) : '';
    const q = bank.questions.find(x => x.id === qid);
    if (q) { title = `${q.question_bn.slice(0, 60)} · My School`; description = q.question_bn.slice(0, 155); }
    else title = 'প্রশ্ন · My School';
  }
  return { html, head: stateTag, title, description };
}
