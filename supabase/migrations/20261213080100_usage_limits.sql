-- Daily usage limits. Run once in Supabase > SQL Editor. Safe to re-run.
-- The limits themselves are backend settings (see .env.example); this only counts.

-- One row per user, day (UTC) and kind of AI work.
create table if not exists public.usage_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('text', 'image', 'video_plan', 'video_render')),
  used int not null default 0 check (used >= 0),
  primary key (user_id, day, kind)
);

-- Users can read their own counts. Nobody can change them except the backend.
alter table public.usage_daily enable row level security;
drop policy if exists "usage_daily_select_own" on public.usage_daily;
create policy "usage_daily_select_own" on public.usage_daily
  for select using (auth.uid() = user_id);

-- Counts one use and returns true, or returns false when the limit is already reached.
-- It is a single statement, so many requests at the same moment can't slip past the limit.
create or replace function public.usage_take(p_user uuid, p_day date, p_kind text, p_limit int)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with taken as (
    insert into public.usage_daily as u (user_id, day, kind, used)
    select p_user, p_day, p_kind, 1 where p_limit > 0
    on conflict (user_id, day, kind) do update set used = u.used + 1 where u.used < p_limit
    returning 1
  )
  select exists (select 1 from taken);
$$;

-- Gives one use back when the work failed.
create or replace function public.usage_give_back(p_user uuid, p_day date, p_kind text)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.usage_daily set used = used - 1
  where user_id = p_user and day = p_day and kind = p_kind and used > 0;
$$;

revoke all on function public.usage_take(uuid, date, text, int) from public, anon, authenticated;
revoke all on function public.usage_give_back(uuid, date, text) from public, anon, authenticated;
grant execute on function public.usage_take(uuid, date, text, int) to service_role;
grant execute on function public.usage_give_back(uuid, date, text) to service_role;
grant select, insert, update on public.usage_daily to service_role;
revoke insert, update, delete, truncate on public.usage_daily from anon, authenticated;
grant select on public.usage_daily to authenticated;

notify pgrst, 'reload schema';
