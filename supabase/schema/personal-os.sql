-- Personal OS storage, isolated from the existing school-management tables.
create table if not exists public.lifestyle_user_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.lifestyle_user_data enable row level security;
drop policy if exists "Users can read their own lifestyle data" on public.lifestyle_user_data;
create policy "Users can read their own lifestyle data" on public.lifestyle_user_data for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert their own lifestyle data" on public.lifestyle_user_data;
create policy "Users can insert their own lifestyle data" on public.lifestyle_user_data for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own lifestyle data" on public.lifestyle_user_data;
create policy "Users can update their own lifestyle data" on public.lifestyle_user_data for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.lifestyle_user_data to authenticated;