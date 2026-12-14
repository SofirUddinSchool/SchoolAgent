-- ============================================================================
-- Single admin lockdown — applied to project vdvhpphutinmmmcwxvau
-- Safe to re-run.
--
-- * Exactly ONE admin: sofiruddinschool@gmail.com (role 'admin').
-- * Nobody else can be admin, and the role column is not writable via the API.
-- * Public sign-up is disabled in Supabase Auth (Dashboard → Auth → Sign In /
--   Providers → "Allow new users to sign up" = OFF), so no extra accounts can
--   be registered from the site.
-- ============================================================================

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

update public.profiles set role = 'admin'
 where id = (select id from auth.users where lower(email) = 'sofiruddinschool@gmail.com');
update public.profiles set role = 'teacher'
 where role = 'admin'
   and id <> (select id from auth.users where lower(email) = 'sofiruddinschool@gmail.com');

-- Remove legacy policies that allowed non-admin users to change answers.
drop policy if exists q_author_read on public.questions;
drop policy if exists q_author_insert on public.questions;
drop policy if exists q_author_update on public.questions;
drop policy if exists q_author_delete on public.questions;
drop policy if exists q_teacher_answer on public.questions;
