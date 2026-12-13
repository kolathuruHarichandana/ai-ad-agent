-- Phase 5: video ads. Run once in Supabase > SQL Editor. Safe to re-run.

-- One row per rendered video version (mirrors image_assets).
create table if not exists public.video_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  campaign_id text,
  variant_index int,
  platform text,
  niche text,
  version int not null default 1,
  parent_id uuid references public.video_assets(id) on delete set null,
  storage_path text not null,
  video_url text not null,
  thumbnail_path text,
  thumbnail_url text,
  duration numeric,
  width int,
  height int,
  sources jsonb not null default '[]'::jsonb,     -- uploaded clips/photos used (paths in video-sources) + analysis status
  scene_plan jsonb not null default '{}'::jsonb,  -- scenes, captions, timing, end card
  audio jsonb not null default '{}'::jsonb,       -- { muted, volume }
  review jsonb,
  ai_status text check (ai_status is null or ai_status in ('ai_approved', 'ai_needs_revision', 'ai_review_failed')),
  user_status text not null default 'awaiting_user'
    check (user_status in ('awaiting_user', 'user_approved', 'changes_requested', 'rejected')),
  user_feedback text,
  user_decided_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists video_assets_owner_idx on public.video_assets (user_id, campaign_id, variant_index, version);

alter table public.video_assets enable row level security;

-- Owners can read and delete their own videos. Inserts/updates go through the backend.
drop policy if exists "video_assets_select_own" on public.video_assets;
create policy "video_assets_select_own" on public.video_assets
  for select using (auth.uid() = user_id);

drop policy if exists "video_assets_delete_own" on public.video_assets;
create policy "video_assets_delete_own" on public.video_assets
  for delete using (auth.uid() = user_id);

-- Uploaded source clips/photos: PRIVATE, 50 MB stored per file (Supabase cap), video and image types only.
-- The app accepts videos up to 100 MB: the backend shrinks them to fit before storing.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('video-sources', 'video-sources', false, 52428800,
        array['video/mp4', 'video/quicktime', 'video/webm', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Each user may only upload, read (signed preview URLs), replace or delete files in their own folder.
drop policy if exists "video_sources_select_own" on storage.objects;
create policy "video_sources_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'video-sources' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "video_sources_insert_own" on storage.objects;
create policy "video_sources_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'video-sources' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "video_sources_update_own" on storage.objects;
create policy "video_sources_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'video-sources' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "video_sources_delete_own" on storage.objects;
create policy "video_sources_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'video-sources' and (storage.foldername(name))[1] = auth.uid()::text);

-- Finished videos and thumbnails: public read (so they can be played/downloaded), written only by the backend.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ad-videos', 'ad-videos', true, 52428800, array['video/mp4', 'image/jpeg'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
