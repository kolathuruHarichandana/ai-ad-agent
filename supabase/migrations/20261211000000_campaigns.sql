-- The first table, made by hand in Supabase before migrations were kept in the project.
-- Safe to run on the existing database: it changes nothing that is already there.
-- The access rules are in 20261213120000_security_hardening.sql; until then nobody but the backend gets in.
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  brief text not null,
  platform text not null,
  niche text,
  focus text,
  copy_variants jsonb,
  review jsonb,
  approved boolean,
  revisions_used int,
  created_at timestamptz default now()
);

create index if not exists campaigns_user_idx on public.campaigns (user_id, created_at desc);

alter table public.campaigns enable row level security;
