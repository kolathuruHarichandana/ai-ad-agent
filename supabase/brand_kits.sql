-- Phase 4: Brand Kit (one row per user) and logo storage.
-- Run once in Supabase > SQL Editor. Safe to re-run.

create table if not exists public.brand_kits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  brand_name text,
  description text,
  primary_color text not null default '#3E5C43',
  secondary_color text not null default '#D9793F',
  tone text,
  audience text,
  website text,
  font text not null default 'Montserrat',
  logo_path text,
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint brand_kits_primary_hex check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  constraint brand_kits_secondary_hex check (secondary_color ~ '^#[0-9A-Fa-f]{6}$')
);

alter table public.brand_kits enable row level security;

-- Each user can only see and change their own Brand Kit.
drop policy if exists "brand_kits_select_own" on public.brand_kits;
create policy "brand_kits_select_own" on public.brand_kits
  for select using (auth.uid() = user_id);

drop policy if exists "brand_kits_insert_own" on public.brand_kits;
create policy "brand_kits_insert_own" on public.brand_kits
  for insert with check (auth.uid() = user_id);

drop policy if exists "brand_kits_update_own" on public.brand_kits;
create policy "brand_kits_update_own" on public.brand_kits
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "brand_kits_delete_own" on public.brand_kits;
create policy "brand_kits_delete_own" on public.brand_kits
  for delete using (auth.uid() = user_id);

-- Logos: public bucket so the ad editor can draw them, 2 MB images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-assets', 'brand-assets', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Users may only list, upload, replace or delete files inside their own folder: {user_id}/...
drop policy if exists "brand_assets_select_own" on storage.objects;
create policy "brand_assets_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "brand_assets_insert_own" on storage.objects;
create policy "brand_assets_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "brand_assets_update_own" on storage.objects;
create policy "brand_assets_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "brand_assets_delete_own" on storage.objects;
create policy "brand_assets_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = auth.uid()::text);
