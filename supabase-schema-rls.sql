-- ============================================================
-- Saaf Karachi — Supabase Schema Constraints, RLS & Storage SQL
-- Run this in Supabase Dashboard -> SQL Editor (as needed)
-- ============================================================

-- 1. Helper function to check if current user is admin (avoids RLS recursion)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 2. Prevent duplicate votes (one vote per user per complaint)
alter table public.votes
  add constraint votes_user_complaint_unique unique (user_id, complaint_id);

-- 3. Enable Row Level Security on all tables
alter table public.profiles enable row level security;
alter table public.complaints enable row level security;
alter table public.votes enable row level security;

-- 4. Grant Data API privileges (RLS still restricts rows)
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.complaints to authenticated;
grant select, insert, delete on public.votes to authenticated;

-- 5. PROFILES policies
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "profiles_update_own_safe" on public.profiles;
create policy "profiles_update_own_safe"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and role = (select p.role from public.profiles p where p.id = (select auth.uid()))
  );

drop policy if exists "profiles_admin_update_any" on public.profiles;
create policy "profiles_admin_update_any"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 6. COMPLAINTS policies
drop policy if exists "complaints_select_authenticated" on public.complaints;
create policy "complaints_select_authenticated"
  on public.complaints for select
  to authenticated
  using (true);

drop policy if exists "complaints_insert_own" on public.complaints;
create policy "complaints_insert_own"
  on public.complaints for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "complaints_update_admin_or_worker" on public.complaints;
create policy "complaints_update_admin_or_worker"
  on public.complaints for update
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and role = 'worker'
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and role = 'worker'
    )
  );

drop policy if exists "complaints_delete_admin_or_own" on public.complaints;
create policy "complaints_delete_admin_or_own"
  on public.complaints for delete
  to authenticated
  using (public.is_admin() or (select auth.uid()) = user_id);

-- 7. VOTES policies
drop policy if exists "votes_select_authenticated" on public.votes;
create policy "votes_select_authenticated"
  on public.votes for select
  to authenticated
  using (true);

drop policy if exists "votes_insert_own" on public.votes;
create policy "votes_insert_own"
  on public.votes for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "votes_delete_own" on public.votes;
create policy "votes_delete_own"
  on public.votes for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 8. STORAGE policies for bucket: complaint-images
-- (Make sure bucket 'complaint-images' exists and is set to Public for reading public URLs)
drop policy if exists "complaint_images_read" on storage.objects;
create policy "complaint_images_read"
  on storage.objects for select
  using (bucket_id = 'complaint-images');

drop policy if exists "complaint_images_insert_own" on storage.objects;
create policy "complaint_images_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'complaint-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "complaint_images_delete_own_or_admin" on storage.objects;
create policy "complaint_images_delete_own_or_admin"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'complaint-images'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.is_admin()
    )
  );

-- 9. Promote your account to admin (replace with your email):
-- update public.profiles set role = 'admin' where email = 'you@example.com';
