/* Shared domain types for My School. */

export type BaseType = 'very_short' | 'short' | 'broad' | 'practical' | 'mcq';
export type Tier = 'top' | 'high' | 'normal';
export type QStatus = 'published' | 'draft' | 'needs_review';
export type Grade = 'again' | 'good' | 'easy';

export interface Alternative {
  text: string;
  years: number[];
}

export interface Question {
  id: string;
  subject_id: string;
  chapter_id: string | null;
  chapter_num: number;
  section: string;
  base_type: BaseType | string;
  is_extra: boolean;
  q_no: number;
  question_bn: string;
  question_en: string;
  answer_bn: string;
  answer_en: string;
  alternatives: Alternative[];
  board_years: number[];
  board_count: number;
  importance_score: number;
  importance_tier: Tier | string;
  topic_tags: string[];
  source: string;
  is_published: boolean;
  status?: QStatus | string;
  created_at?: string | null;
  created_by?: string;
  /* joined labels (not columns) */
  subject_name?: string;
  chapter_title?: string;
}

export interface Subject {
  id: string;
  name_bn: string;
  name_en?: string;
  color?: string;
  icon?: string;
  sort_order?: number;
}

export interface Chapter {
  id: string;
  subject_id: string;
  chapter_num: number;
  title_bn: string;
  sort_order?: number;
}

export interface Bookmark {
  question_id: string;
  note?: string;
  created_at: string;
}

export interface PaperItem {
  qid: string;
  marks: number;
  text?: string;
  sectionId?: string;
}

export interface PaperSection { id: string; heading: string; }

export interface Paper {
  id?: string;
  title: string;
  school: string;
  exam: string;
  className: string;
  time: string;
  subjectId: string;
  items: PaperItem[];
  sections?: PaperSection[];
  instructions?: string;
  subjectText?: string;
  fullMarks?: string;
  gen_very_short?: number;
  gen_short?: number;
  gen_broad?: number;
  gen_practical?: number;
  gen_mcq?: number;
  [key: string]: unknown;
}

export interface PracticeLog {
  question_id: string;
  grade: Grade | string;
  created_at: string;
}

export interface Profile {
  id: string;
  role?: 'admin' | 'teacher' | 'student' | string;
  full_name?: string;
  school?: string;
}

export interface LessonStage {
  name: string;
  minutes: number;
  teacher: string;
  student: string;
  questions: string[];
}

export interface Lesson {
  id: string | null;
  title: string;
  subject_id: string;
  chapter_id: string;
  class_name: string;
  duration_min: number;
  status: 'draft' | 'ready' | 'taught' | string;
  objectives: string[];
  materials: string[];
  stages: LessonStage[];
  homework: string;
  notes: string;
  owner_id?: string;
  updated_at?: string;
}

export interface TeacherRecord {
  id?: string;
  kind: string;
  title?: string;
  class_name?: string;
  record_date?: string;
  created_at?: string;
  payload?: Record<string, any>;
  owner_id?: string;
}

export interface SyncOp {
  table: string;
  action: 'insert' | 'upsert' | 'update' | 'delete';
  payload?: any;
  match?: Record<string, unknown>;
}
