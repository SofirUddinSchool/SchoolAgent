-- ============================================================================
-- My School — auth roles, teacher tools, lesson plans, question workflow
-- Applied to project vdvhpphutinmmmcwxvau as migration `teacher_tools_and_auth`
-- Safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------- profiles
-- One row per auth user. `role` gates the admin dashboard.
do $$ begin
  create type public.user_role as enum ('admin', 'teacher', 'student');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  school      text,
  role        public.user_role not null default 'teacher',
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- Helper: is the current JWT the single site admin? SECURITY DEFINER so RLS
-- policies can use it without recursing into profiles' own policies.
-- There is exactly ONE admin: the configured owner email with role 'admin'.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = auth.uid()
      and p.role = 'admin'
      and lower(u.email) = 'sofiruddinschool@gmail.com'
  );
$$;

-- Every new auth user gets a profile. Only the site owner email becomes admin;
-- everyone else is a teacher. (New sign-ups are disabled in Supabase Auth.)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    case when lower(coalesce(new.email, '')) = 'sofiruddinschool@gmail.com'
         then 'admin'::public.user_role
         else 'teacher'::public.user_role end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists trg_auth_user_profile on auth.users;
create trigger trg_auth_user_profile
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- keep updated_at fresh
drop trigger if exists trg_profiles_touch on public.profiles;
create trigger trg_profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------- question workflow
-- Answers are being written later by the owner, so track review state.
alter table public.questions add column if not exists status text not null default 'draft';
alter table public.questions add column if not exists reviewed_at timestamptz;
alter table public.questions add column if not exists reviewed_by uuid references auth.users(id) on delete set null;
alter table public.questions add column if not exists answer_updated_at timestamptz;

do $$ begin
  alter table public.questions
    add constraint questions_status_check check (status in ('draft','published','needs_review'));
exception when duplicate_object then null; end $$;

-- bank rows are live content; custom/imported rows start as drafts
update public.questions set status = 'published' where source = 'bank' and status = 'draft';

create index if not exists idx_q_status on public.questions(status);
create index if not exists idx_q_missing_answer on public.questions(id) where answer_bn is null;

create or replace view public.v_answer_progress as
select s.id as subject_id,
       s.name_bn,
       count(q.id)                                             as total,
       count(q.id) filter (where q.answer_bn is not null
                             and length(btrim(q.answer_bn)) > 0) as answered,
       count(q.id) filter (where q.answer_bn is null
                              or length(btrim(q.answer_bn)) = 0) as unanswered
from public.subjects s
left join public.questions q on q.subject_id = s.id
group by s.id;

-- ---------------------------------------------------------------- lessons
create table if not exists public.lesson_plans (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users(id) on delete cascade,
  subject_id    text references public.subjects(id) on delete set null,
  chapter_id    text references public.chapters(id) on delete set null,
  title         text not null,
  class_name    text,
  duration_min  int default 45,
  objectives    jsonb default '[]'::jsonb,   -- [text]
  materials     jsonb default '[]'::jsonb,
  stages        jsonb default '[]'::jsonb,   -- [{name, minutes, teacher, student, questions:[ids]}]
  homework      text,
  notes         text,
  status        text default 'draft' check (status in ('draft','ready','taught')),
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);
create index if not exists idx_lessons_owner on public.lesson_plans(owner_id);
create index if not exists idx_lessons_subject on public.lesson_plans(subject_id);

drop trigger if exists trg_lessons_touch on public.lesson_plans;
create trigger trg_lessons_touch before update on public.lesson_plans
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------ teacher tools
-- Roster, attendance, marks, notices — one flexible store so new tools don't
-- need a migration each time. kind: 'student' | 'attendance' | 'marks' | 'notice'
create table if not exists public.teacher_records (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references auth.users(id) on delete cascade,
  kind        text not null check (kind in ('student','attendance','marks','notice','routine')),
  class_name  text,
  title       text,
  payload     jsonb default '{}'::jsonb,
  record_date date default current_date,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);
create index if not exists idx_trec_owner on public.teacher_records(owner_id, kind);
create index if not exists idx_trec_date on public.teacher_records(record_date desc);

drop trigger if exists trg_trec_touch on public.teacher_records;
create trigger trg_trec_touch before update on public.teacher_records
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------------- RLS
-- Public: read the published bank. Staff: full question control.
-- Everything user-owned: visible only to its owner (admins can see all).
alter table public.profiles        enable row level security;
alter table public.lesson_plans    enable row level security;
alter table public.teacher_records enable row level security;

drop policy if exists "mvp_all" on public.questions;
alter table public.questions enable row level security;

drop policy if exists q_read_published on public.questions;
create policy q_read_published on public.questions
  for select using (status = 'published' or public.is_admin());

-- Remove older permissive policies: only the designated admin may write.
drop policy if exists q_author_read on public.questions;
drop policy if exists q_author_insert on public.questions;
drop policy if exists q_author_update on public.questions;
drop policy if exists q_author_delete on public.questions;
drop policy if exists q_teacher_answer on public.questions;

drop policy if exists q_admin_write on public.questions;
create policy q_admin_write on public.questions
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists prof_self_read on public.profiles;
create policy prof_self_read on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());

drop policy if exists prof_self_update on public.profiles;
create policy prof_self_update on public.profiles
  for update to authenticated using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- One admin only: the role column can never be changed through the API, and
-- the profile row is created by the trigger only. Users may edit name/school.
create or replace function public.guard_admin_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role <> old.role then
    raise exception 'Only the site owner can hold the admin role';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_admin_role on public.profiles;
create trigger trg_guard_admin_role
  before update on public.profiles
  for each row execute function public.guard_admin_role();

revoke insert, delete, update, truncate on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, school) on public.profiles to authenticated;

drop policy if exists lessons_own on public.lesson_plans;
create policy lessons_own on public.lesson_plans
  for all to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists trec_own on public.teacher_records;
create policy trec_own on public.teacher_records
  for all to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());


-- ---------------------------------------------------------------- follow-ups
-- Applied as two extra migrations after the above.

-- 1) subjects/chapters were publicly writable under the original MVP policy.
--    With authentication in place only admins may change curriculum structure.
--    (replaces the old "mvp_all" policy on both tables)
--    drop policy if exists "mvp_all" on public.subjects;
--    drop policy if exists "mvp_all" on public.chapters;
--    create policy subj_read  on public.subjects for select using (true);
--    create policy subj_admin on public.subjects for all to authenticated
--      using (public.is_admin()) with check (public.is_admin());
--    create policy chap_read  on public.chapters for select using (true);
--    create policy chap_admin on public.chapters for all to authenticated
--      using (public.is_admin()) with check (public.is_admin());

-- 2) Signed-in teachers may author their own questions (drafts first).
--    create policy q_author_read   on public.questions for select to authenticated
--      using (created_by = auth.uid()::text);
--    create policy q_author_insert on public.questions for insert to authenticated
--      with check (created_by = auth.uid()::text);
--    create policy q_author_update on public.questions for update to authenticated
--      using (created_by = auth.uid()::text) with check (created_by = auth.uid()::text);
--    create policy q_author_delete on public.questions for delete to authenticated
--      using (created_by = auth.uid()::text);
