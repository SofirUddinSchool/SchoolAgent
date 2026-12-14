/* Serialisable snapshot of the reactive state the server rendered with.
   The client restores it before hydration so the first client render matches
   the server HTML exactly (no flicker, no hydration warnings).            */
import { ui } from '@/lib/state';
import { authState } from '@/lib/auth';
import type { Chapter, Question, Subject } from '@/types';

export interface SsrSnapshot {
  route: string;
  theme: 'light' | 'dark';
  bnNums: boolean;
  subjects: Subject[];
  chapters: Chapter[];
  questions: Question[];
  auth: { email: string; id: string; profile: any } | null;
}

export function snapshotState(route: string, keepAnswerIds: string[] = []): SsrSnapshot {
  const keep = new Set(keepAnswerIds);
  return {
    route,
    theme: ui.theme,
    bnNums: ui.bnNums,
    subjects: ui.subjects,
    chapters: ui.chapters,
    questions: ui.questions.map(q => (keep.has(q.id) ? q : { ...q, answer_bn: '', answer_en: '' })),
    auth: authState.user
      ? { email: authState.user.email || '', id: authState.user.id, profile: authState.profile }
      : null,
  };
}

export function restoreSnapshot(s: SsrSnapshot): void {
  ui.route = s.route || 'home';
  ui.theme = s.theme || 'light';
  ui.bnNums = s.bnNums !== false;
  ui.subjects = s.subjects || [];
  ui.chapters = s.chapters || [];
  ui.questions = s.questions || [];
  if (s.auth) {
    authState.user = { id: s.auth.id, email: s.auth.email } as any;
    authState.profile = s.auth.profile || null;
  }
}
