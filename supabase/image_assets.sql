-- Phase 3: image ads
-- Run this once in the Supabase SQL editor.

-- 1. Table that stores every generated ad image.
create table if not exists public.image_assets (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  campaign_id     text,                 -- id of the row in public.campaigns (stored as text so it works for uuid or bigint ids)
  variant_index   int,
  prompt          text,                 -- visual prompt sent to the image model
  platform        text,
  niche           text,
  image_url       text not null,
  storage_path    text not null,
  aspect_ratio    text default '9:16',
  status          text default 'completed',
  review          jsonb,
  revisions_used  int default 0,
  created_at      timestamptz not null default now()
);

create index if not exists image_assets_user_idx on public.image_assets (user_id, created_at desc);
create index if not exists image_assets_campaign_idx on public.image_assets (campaign_id);

-- 2. Row level security: users can read/delete only their own images.
--    Inserts come from the backend with the service key, which bypasses RLS.
alter table public.image_assets enable row level security;

drop policy if exists "Users read own image assets" on public.image_assets;
create policy "Users read own image assets"
  on public.image_assets for select
  using (auth.uid() = user_id);

drop policy if exists "Users delete own image assets" on public.image_assets;
create policy "Users delete own image assets"
  on public.image_assets for delete
  using (auth.uid() = user_id);

-- 3. Public storage bucket the backend uploads images into.
insert into storage.buckets (id, name, public)
values ('ad-images', 'ad-images', true)
on conflict (id) do nothing;
