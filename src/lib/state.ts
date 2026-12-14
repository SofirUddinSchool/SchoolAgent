/* Global reactive UI state (theme, number style, filters, paper, practice). */
import { reactive, watch } from 'vue';
import type { Paper, Question, PracticeLog, Subject, Chapter, Bookmark } from '@/types';
import { toBn } from '@/lib/utils';

export interface PracticeState {
  queue: Question[];
  idx: number;
  revealed: boolean;
  mode: string;
}

const PAPER_DEFAULT: Paper = {
  title: 'পরীক্ষার প্রশ্নপত্র', school: 'আমার বিদ্যালয়', exam: 'বার্ষিক পরীক্ষা',
  className: 'নবম শ্রেণি', time: '২ ঘণ্টা ৩০ মিনিট', subjectId: 'all', items: [],
};

/* SSR-safe small storage helpers: on the server there is no localStorage. */
export const memStore: Record<string, string> = {};
export function lsGet(k: string): string | null {
  if (typeof window === 'undefined') return memStore[k] ?? null;
  try { return localStorage.getItem(k); } catch { return null; }
}
export function lsSet(k: string, v: string): void {
  if (typeof window === 'undefined') { memStore[k] = v; return; }
  try { localStorage.setItem(k, v); } catch { /* quota */ }
}

const storedPaper = (() => {
  try { return JSON.parse(lsGet('ms_paper') || 'null') as Partial<Paper> | null; }
  catch { return null; }
})();

export const ui = reactive({
  route: 'home',
  sidebarOpen: false,
  ready: false,
  theme: (lsGet('ms_theme') || 'light') as 'light' | 'dark',
  bnNums: lsGet('ms_bn') !== '0',
  filters: {
    subjectId: 'all', chapterId: 'all', query: '',
    type: 'all', tier: 'all', year: 'all' as string | number,
    boardOnly: false, extraOnly: false, starredOnly: false,
    sort: 'chapter', shown: 30,
  },
  paper: { ...PAPER_DEFAULT, ...(storedPaper || {}) } as Paper,
  practice: { queue: [], idx: 0, revealed: false, mode: 'mixed' } as PracticeState,
  /* data mirrors of DB.store, so components re-render on change */
  subjects: [] as Subject[],
  chapters: [] as Chapter[],
  questions: [] as Question[],
  bookmarks: [] as Bookmark[],
  papers: [] as Paper[],
  practiceLog: [] as PracticeLog[],
  queueLen: 0,
  remoteError: null as unknown,
  detailId: null as string | null,
  editorId: undefined as string | null | undefined, // undefined = closed, null = new
  authOpen: false as false | 'in' | 'up' | 'reset',
});

export const num = (n: unknown): string => (ui.bnNums ? toBn(n) : String(n ?? ''));

export function savePaperState(): void {
  lsSet('ms_paper', JSON.stringify(ui.paper));
}

watch(() => ui.theme, t => {
  if (typeof document !== 'undefined') document.documentElement.dataset.theme = t;
  lsSet('ms_theme', t);
}, { immediate: true });

watch(() => ui.bnNums, v => {
  lsSet('ms_bn', v ? '1' : '0');
}, { immediate: true });
