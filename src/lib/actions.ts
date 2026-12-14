/* Shared actions used across views: open detail, paper items, practice start. */
import { ui, savePaperState, num } from '@/lib/state';
import { DB } from '@/lib/db';
import { toast, TYPE } from '@/lib/utils';
import { qById, mastery } from '@/lib/queries';
import type { Question } from '@/types';

export function openQuestion(id: string): void { ui.detailId = id; }
export function closeQuestion(): void { ui.detailId = null; }

export function openEditor(id?: string): void { ui.editorId = id ?? null; }
export function closeEditor(): void { ui.editorId = undefined; }

export function toggleInPaper(qid: string): void {
  const items = ui.paper.items;
  const i = items.findIndex(it => it.qid === qid);
  if (i >= 0) { items.splice(i, 1); toast('পেপার থেকে সরানো হয়েছে'); }
  else {
    const q = qById(qid);
    items.push({ qid, marks: TYPE[q?.base_type || '']?.marks || 1 });
    toast('পেপারে যোগ হয়েছে');
  }
  savePaperState();
}

export function paperTotal(): number {
  return ui.paper.items.reduce((a, it) => a + (+it.marks || 0), 0);
}

export function startPractice(ids: string[] | null, mode: string): void {
  let pool: Question[];
  if (ids) pool = ids.map(qById).filter(Boolean) as Question[];
  else if (mode === 'weak') pool = ui.questions.filter(q => mastery(q.id).level === 0 && ui.practiceLog.some(p => p.question_id === q.id));
  else if (mode === 'board') pool = ui.questions.filter(q => q.board_count > 0);
  else if (mode === 'top') pool = ui.questions.filter(q => q.importance_tier === 'top');
  else pool = [...ui.questions].sort(() => Math.random() - 0.5);
  if (!pool.length) { toast('এই মোডে কোনো প্রশ্ন নেই', 'err'); return; }
  ui.practice = { queue: pool, idx: 0, revealed: false, mode: mode || 'mixed' };
}
