-- Phase 3.1: image review, human approval and version history.
-- Run once in the Supabase SQL editor, after image_assets.sql.
-- Safe to run more than once. Changes nothing for campaigns.

-- 1. New columns on image_assets (existing rows keep all their data).
alter table public.image_assets
  add column if not exists version         int         not null default 1,
  add column if not exists parent_id       uuid        references public.image_assets(id) on delete set null,
  add column if not exists ai_status       text,
  add column if not exists user_status     text        not null default 'awaiting_user',
  add column if not exists user_feedback   text,
  add column if not exists user_decided_at timestamptz;

-- version         : 1, 2, 3 ... per (campaign_id, variant_index)
-- parent_id       : the image version this one was regenerated from
-- ai_status       : 'ai_approved' | 'ai_needs_revision'   (the AI reviewer's verdict)
-- user_status     : 'awaiting_user' | 'user_approved' | 'changes_requested' | 'rejected'
--                   (the human decision; AI approval never sets this)
-- user_feedback   : what the user asked to change
-- user_decided_at : when the user last made a decision

alter table public.image_assets drop constraint if exists image_assets_ai_status_check;
alter table public.image_assets add constraint image_assets_ai_status_check
  check (ai_status is null or ai_status in ('ai_approved', 'ai_needs_revision'));

alter table public.image_assets drop constraint if exists image_assets_user_status_check;
alter table public.image_assets add constraint image_assets_user_status_check
  check (user_status in ('awaiting_user', 'user_approved', 'changes_requested', 'rejected'));

-- 2. Backfill existing images.
update public.image_assets
set ai_status = case when review->>'verdict' = 'APPROVED' then 'ai_approved' else 'ai_needs_revision' end
where ai_status is null and review->>'verdict' is not null;  -- no verdict = the AI review failed: leave it empty

with numbered as (
  select id, row_number() over (partition by campaign_id, variant_index order by created_at) as v
  from public.image_assets
)
update public.image_assets a
set version = n.v
from numbered n
where a.id = n.id and a.version = 1 and n.v > 1;

create index if not exists image_assets_versions_idx
  on public.image_assets (campaign_id, variant_index, version);

-- Writes (status changes, new versions, deletes) go through the FastAPI backend,
-- which verifies the user's Supabase login token and checks ownership.
-- Reads keep using the existing "Users read own image assets" RLS policy.
