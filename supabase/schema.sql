-- ============================================================================
-- My School · Subject Question Intelligence — Supabase schema
-- Project: School Project (vdvhpphutinmmmcwxvau)
-- Run: Supabase Dashboard → SQL Editor, or `supabase db push` with this file
--      as supabase/migrations/0001_init.sql
-- Design: device-based identity (no login required for MVP). Every row that
-- belongs to a user carries device_id (generated in the browser). RLS is
-- enabled with permissive MVP policies — tighten with auth.uid() policies
-- when you add Supabase Auth (see README → "Hardening").
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- subjects
create table if not exists public.subjects (
  id          text primary key,
  name_bn     text not null,
  name_en     text,
  code        text,
  color       text default '#4f46e5',
  icon        text default '📚',
  sort_order  int  default 0,
  is_active   boolean default true,
  created_at  timestamptz default now()
);

-- ---------------------------------------------------------------- chapters
create table if not exists public.chapters (
  id           text primary key,          -- e.g. 'trade-1-ch1'
  subject_id   text not null references public.subjects(id) on delete cascade,
  chapter_num  int  not null,
  title_bn     text not null,
  title_en     text,
  sort_order   int  default 0,
  created_at   timestamptz default now(),
  unique (subject_id, chapter_num)
);

-- --------------------------------------------------------------- questions
create table if not exists public.questions (
  id               text primary key,      -- e.g. 't1-q-1' (bank) / 'c-<uuid>' (custom)
  subject_id       text not null references public.subjects(id) on delete cascade,
  chapter_id       text references public.chapters(id) on delete set null,
  chapter_num      int,
  section          text,
  base_type        text not null default 'short'
                     check (base_type in ('very_short','short','broad','practical','mcq')),
  is_extra         boolean default false,
  q_no             int,
  question_bn      text not null,
  question_en      text,
  answer_bn        text,
  answer_en        text,
  alternatives     jsonb default '[]'::jsonb,   -- [{text, years[]}]
  board_years      int[] default '{}',
  board_count      int default 0,
  importance_score int default 0,
  importance_tier  text default 'normal' check (importance_tier in ('top','high','normal')),
  topic_tags       text[] default '{}',
  source           text default 'bank' check (source in ('bank','custom','imported')),
  is_published     boolean default true,
  created_by       text,                  -- device_id for custom questions
  created_at       timestamptz default now(),
  updated_at       timestamptz default now()
);

create index if not exists idx_q_subject      on public.questions(subject_id);
create index if not exists idx_q_chapter      on public.questions(chapter_id);
create index if not exists idx_q_type         on public.questions(base_type);
create index if not exists idx_q_importance   on public.questions(importance_score desc);
create index if not exists idx_q_board_count  on public.questions(board_count desc);
create index if not exists idx_q_tags         on public.questions using gin (topic_tags);
create index if not exists idx_q_years        on public.questions using gin (board_years);
create index if not exists idx_q_search       on public.questions using gin (
  to_tsvector('simple', coalesce(question_bn,'') || ' ' || coalesce(question_en,'') || ' ' || coalesce(answer_bn,'')));

-- --------------------------------------------------------------- bookmarks
create table if not exists public.bookmarks (
  id          uuid primary key default gen_random_uuid(),
  question_id text not null references public.questions(id) on delete cascade,
  device_id   text not null,
  note        text,
  created_at  timestamptz default now(),
  unique (question_id, device_id)
);
create index if not exists idx_bm_device on public.bookmarks(device_id);

-- ------------------------------------------------------------ exam papers
create table if not exists public.exam_papers (
  id           uuid primary key default gen_random_uuid(),
  title        text not null default 'Exam Paper',
  subject_id   text references public.subjects(id) on delete set null,
  config       jsonb default '{}'::jsonb,   -- header info, marks, instructions
  items        jsonb default '[]'::jsonb,   -- [{question_id, marks, order}]
  total_marks  numeric default 0,
  device_id    text not null,
  created_at   timestamptz default now(),
  updated_at   timestamptz default now()
);
create index if not exists idx_papers_device on public.exam_papers(device_id);

-- ------------------------------------------------------------ practice log
create table if not exists public.practice_log (
  id          uuid primary key default gen_random_uuid(),
  question_id text not null references public.questions(id) on delete cascade,
  device_id   text not null,
  grade       text not null check (grade in ('again','good','easy')),
  created_at  timestamptz default now()
);
create index if not exists idx_pl_device on public.practice_log(device_id);
create index if not exists idx_pl_q      on public.practice_log(question_id);

-- ------------------------------------------------------------- updated_at
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists trg_q_touch on public.questions;
create trigger trg_q_touch before update on public.questions
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_p_touch on public.exam_papers;
create trigger trg_p_touch before update on public.exam_papers
  for each row execute function public.touch_updated_at();

-- --------------------------------------------------------------- RLS (MVP)
alter table public.subjects    enable row level security;
alter table public.chapters    enable row level security;
alter table public.questions   enable row level security;
alter table public.bookmarks   enable row level security;
alter table public.exam_papers enable row level security;
alter table public.practice_log enable row level security;

-- Permissive MVP policies: public read, device-scoped writes are enforced
-- in the app layer. Replace with auth-based policies for production.
do $$
declare t text;
begin
  foreach t in array array['subjects','chapters','questions','bookmarks','exam_papers','practice_log']
  loop
    execute format('drop policy if exists "mvp_all" on public.%I', t);
    execute format('create policy "mvp_all" on public.%I for all using (true) with check (true)', t);
  end loop;
end $$;

-- ----------------------------------------------------------- stats views
create or replace view public.v_subject_stats as
select s.id, s.name_bn, s.name_en, s.color, s.icon,
       count(q.id)                                   as total_q,
       count(*) filter (where q.board_count > 0)     as board_q,
       count(*) filter (where q.importance_tier='top') as top_q,
       count(distinct q.chapter_id)                  as chapters
from public.subjects s
left join public.questions q on q.subject_id = s.id and q.is_published
group by s.id;

create or replace view public.v_chapter_stats as
select c.id, c.subject_id, c.chapter_num, c.title_bn,
       count(q.id) as total_q,
       count(*) filter (where q.board_count > 0) as board_q
from public.chapters c
left join public.questions q on q.chapter_id = c.id and q.is_published
group by c.id;
