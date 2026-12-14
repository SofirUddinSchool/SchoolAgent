/* Normalisers shared by the server renderer (api/ssr.js bundles this file). */
import type { Question, Subject, Chapter } from '@/types';

export function normalizeQuestions(rows: any[]): Question[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter(r => r && r.id).map((r: any) => {
    const isBundled = r.question_bn === undefined && r.question !== undefined;
    return {
      id: r.id,
      subject_id: r.subject_id || r.trade_id,
      chapter_id: r.chapter_id || (r.trade_id ? `${r.trade_id}-ch${r.chapter_num}` : null),
      chapter_num: r.chapter_num || 1,
      section: r.section || '',
      base_type: r.base_type,
      is_extra: !!r.is_extra,
      q_no: r.q_no || 0,
      question_bn: r.question_bn ?? r.question ?? '',
      question_en: r.question_en || '',
      answer_bn: r.answer_bn || '',
      answer_en: r.answer_en || '',
      alternatives: r.alternatives || [],
      board_years: r.board_years || [],
      board_count: r.board_count || 0,
      importance_score: r.importance_score || 0,
      importance_tier: r.importance_tier || 'normal',
      topic_tags: r.topic_tags || [],
      source: r.source || 'bank',
      is_published: r.is_published !== false,
      status: r.status || 'published',
      created_at: r.created_at || null,
      subject_name: r.subject_name || r.trade_name || undefined,
      chapter_title: r.chapter_title || (isBundled ? r.chapter : undefined),
    } as Question;
  });
}

/* The bundled bank file on disk (works in the serverless function too). */
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export async function readBundledBank(): Promise<any[]> {
  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, 'dist', 'client', 'data', 'questions.json'),
    path.join(cwd, 'client', 'data', 'questions.json'),
    path.join(cwd, 'data', 'questions.json'),
    path.join(cwd, 'public', 'data', 'questions.json'),
    '/var/task/dist/client/data/questions.json',
    '/var/task/data/questions.json',
    '/var/task/public/data/questions.json',
  ];
  for (const c of candidates) {
    try { return JSON.parse(await readFile(c, 'utf8')); } catch { /* next */ }
  }
  return [];
}
export type { Subject, Chapter };
