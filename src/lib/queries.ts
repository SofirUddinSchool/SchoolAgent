/* Derived queries & stats shared by views (mastery, filtering, sorting). */
import { computed, type ComputedRef } from 'vue';
import { ui } from '@/lib/state';
import { DB } from '@/lib/db';
import { GRADES, matchesSearch, searchTerms, TIER, typeRank, TYPE } from '@/lib/utils';
import type { Question } from '@/types';

export function mastery(qid: string): { level: number; count: number; last: string | null } {
  const logs = ui.practiceLog.filter(p => p.question_id === qid);
  if (!logs.length) return { level: 0, count: 0, last: null };
  const last = logs[0];
  return { level: GRADES[last.grade]?.score ?? 0, count: logs.length, last: last.created_at || null };
}

export function subjectMastery(sid: string): number {
  const list = ui.questions.filter(q => sid === 'all' || q.subject_id === sid);
  if (!list.length) return 0;
  const score = list.reduce((a, q) => a + mastery(q.id).level, 0);
  return Math.round((score / (list.length * 2)) * 100);
}

export function streakDays(): number {
  const days = new Set(ui.practiceLog.map(p => new Date(p.created_at).toDateString()));
  let n = 0;
  const d = new Date();
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export const SORTS: Record<string, { label: string; fn: (a: Question, b: Question) => number }> = {
  chapter: { label: 'অধ্যায় ক্রমানুসারে', fn: (a, b) => (a.chapter_num - b.chapter_num) || (a.q_no - b.q_no) },
  importance: { label: 'গুরুত্ব অনুসারে', fn: (a, b) => b.importance_score - a.importance_score },
  board: { label: 'বোর্ডে আসার সংখ্যা', fn: (a, b) => b.board_count - a.board_count },
  latest: { label: 'সর্বশেষ বোর্ড সাল', fn: (a, b) => Math.max(...(b.board_years || [0])) - Math.max(...(a.board_years || [0])) },
  type: { label: 'প্রশ্নের ধরন', fn: (a, b) => (typeRank(a) - typeRank(b)) || (a.chapter_num - b.chapter_num) || (a.q_no - b.q_no) },
  alt: { label: 'বিকল্প প্রশ্নের সংখ্যা', fn: (a, b) => (b.alternatives?.length || 0) - (a.alternatives?.length || 0) },
  ch_imp: { label: 'অধ্যায় + গুরুত্ব', fn: (a, b) => (a.chapter_num - b.chapter_num) || (b.importance_score - a.importance_score) },
};

export interface FilterOverride {
  subjectId?: string; chapterId?: string; query?: string; type?: string; tier?: string;
  year?: string | number; boardOnly?: boolean; extraOnly?: boolean; starredOnly?: boolean; sort?: string;
}

export function filterQuestions(o: FilterOverride = {}): Question[] {
  const f = { ...ui.filters, ...o };
  const terms = searchTerms(f.query);
  const list = ui.questions.filter(q => {
    if (f.subjectId !== 'all' && q.subject_id !== f.subjectId) return false;
    if (f.chapterId !== 'all' && q.chapter_id !== f.chapterId) return false;
    if (f.type !== 'all') {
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

export function resetFilters(): void {
  Object.assign(ui.filters, {
    subjectId: 'all', chapterId: 'all', query: '', type: 'all', tier: 'all', year: 'all',
    boardOnly: false, extraOnly: false, starredOnly: false, sort: 'chapter', shown: 30,
  });
}

export function qById(id: string): Question | undefined { return ui.questions.find(q => q.id === id); }
export function subj(id: string | null | undefined) { return ui.subjects.find(s => s.id === id); }
export function chap(id: string | null | undefined) { return ui.chapters.find(c => c.id === id); }
export function allYears(): number[] {
  return [...new Set(ui.questions.flatMap(q => q.board_years || []))].sort((a, b) => b - a);
}

export function formatQuestion(q: Question): string {
  let t = `${q.q_no ? q.q_no + '. ' : ''}${q.question_bn}`;
  (q.alternatives || []).forEach(a => { t += `\nঅথবা: ${a.text}`; });
  if ((q.board_years || []).length) t += `\n[বোর্ড: ${q.board_years.join(', ')}]`;
  return t;
}

export function crumbText(q: Question): string {
  const s = q.subject_name || subj(q.subject_id)?.name_bn || '';
  const c = q.chapter_title || chap(q.chapter_id)?.title_bn || '';
  const chapter = /-ch\d+$/.test(c) ? '' : c;
  return [s, chapter].filter(Boolean).join(' · ');
}

export const tierMeta = (t?: string) => TIER[t || ''] || TIER.normal;
export const typeMeta = (k: string) => TYPE[k];
export const useUi = () => computed(() => ui);
