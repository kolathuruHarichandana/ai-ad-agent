-- Access rules for campaigns, limits on what users can store directly, and a sign-up check.
-- Run once in Supabase > SQL Editor. Safe to re-run. Deletes no data.

-- ---------- 1. campaigns: known access rules ----------
-- Policies add up, so one forgotten loose policy would undo the others. Start from none.
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'campaigns' loop
    execute format('drop policy %I on public.campaigns', p.policyname);
  end loop;

  if not exists (select 1 from pg_constraint where conrelid = 'public.campaigns'::regclass
                 and contype = 'f' and confrelid = 'auth.users'::regclass) then
    alter table public.campaigns add constraint campaigns_user_id_fkey
      foreign key (user_id) references auth.users(id) on delete cascade not valid;
  end if;
end $$;

alter table public.campaigns enable row level security;

create or replace function public.campaigns_today()
returns bigint language sql stable security invoker set search_path = ''
as $$
  select count(*) from public.campaigns
  where user_id = auth.uid() and created_at > now() - interval '1 day';
$$;

create policy "campaigns_select_own" on public.campaigns
  for select to authenticated using (auth.uid() = user_id);
-- The daily text limit is 40, so 100 never gets in a real user's way.
create policy "campaigns_insert_own" on public.campaigns
  for insert to authenticated with check (auth.uid() = user_id and public.campaigns_today() < 100);
-- Changes and deletes go through the backend, which also removes the files.

-- ---------- 2. the browser gets only the access it uses ----------
revoke all on public.campaigns, public.image_assets, public.video_assets, public.brand_kits, public.usage_daily from anon;
revoke update, delete, truncate on public.campaigns from authenticated;
revoke insert, update, truncate on public.image_assets, public.video_assets from authenticated;
revoke truncate on public.brand_kits from authenticated;

-- ---------- 3. size limits (not valid = existing rows are left alone) ----------
alter table public.campaigns drop constraint if exists campaigns_size;
alter table public.campaigns add constraint campaigns_size check (
  char_length(brief) <= 5000 and char_length(platform) <= 50
  and char_length(coalesce(niche, '')) <= 200 and char_length(coalesce(focus, '')) <= 1000
  and char_length(coalesce(copy_variants::text, '')) <= 100000
  and char_length(coalesce(review::text, '')) <= 50000
) not valid;

alter table public.brand_kits drop constraint if exists brand_kits_size;
alter table public.brand_kits add constraint brand_kits_size check (
  char_length(concat(brand_name, description, tone, audience, website, font, logo_path, logo_url)) <= 10000
) not valid;

update storage.buckets
set file_size_limit = 10485760, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'ad-images';

-- ---------- 4. uploads per day, so one account can't fill the storage ----------
create or replace function public.uploads_today(bucket text)
returns bigint language sql stable security invoker set search_path = ''
as $$
  select count(*) from storage.objects
  where bucket_id = bucket and (storage.foldername(name))[1] = auth.uid()::text
    and created_at > now() - interval '1 day';
$$;

revoke all on function public.campaigns_today() from public, anon;
revoke all on function public.uploads_today(text) from public, anon;
grant execute on function public.campaigns_today() to authenticated;
grant execute on function public.uploads_today(text) to authenticated;

drop policy if exists "video_sources_insert_own" on storage.objects;
create policy "video_sources_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'video-sources' and (storage.foldername(name))[1] = auth.uid()::text
              and public.uploads_today('video-sources') < 60);

drop policy if exists "brand_assets_insert_own" on storage.objects;
create policy "brand_assets_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'brand-assets' and (storage.foldername(name))[1] = auth.uid()::text
              and public.uploads_today('brand-assets') < 20);

-- ---------- 5. sign-up check ----------
-- One mailbox, one account: a.b+1@gmail.com and ab@gmail.com are the same person.
create or replace function public.canonical_email(address text)
returns text language sql immutable set search_path = ''
as $$
  select case when d in ('gmail.com', 'googlemail.com') then replace(n, '.', '') || '@gmail.com' else n || '@' || d end
  from (select split_part(split_part(lower(trim(address)), '@', 1), '+', 1) as n,
               split_part(lower(trim(address)), '@', 2) as d) x;
$$;

-- Does nothing until it is switched on: Supabase > Authentication > Hooks > Before User Created.
create or replace function public.check_new_user(event jsonb)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare
  address text := lower(trim(event->'user'->>'email'));
  problem text;
begin
  if split_part(address, '@', 2) = any (array[
    '10minutemail.com', '20minutemail.com', 'burnermail.io', 'discard.email', 'dispostable.com', 'dropmail.me',
    'emailondeck.com', 'fakeinbox.com', 'getairmail.com', 'getnada.com', 'grr.la', 'guerrillamail.com',
    'guerrillamail.info', 'guerrillamail.net', 'guerrillamail.org', 'inboxkitten.com', 'mail-temp.com', 'mail.tm',
    'mailcatch.com', 'maildrop.cc', 'mailinator.com', 'mailnesia.com', 'minuteinbox.com', 'mintemail.com',
    'moakt.com', 'mohmal.com', 'mytemp.email', 'sharklasers.com', 'spamgourmet.com', 'temp-mail.io',
    'temp-mail.org', 'tempail.com', 'tempmail.dev', 'tempmailo.com', 'tempr.email', 'throwawaymail.com',
    'trashmail.com', 'trashmail.de', 'yopmail.com', 'yopmail.fr', 'yopmail.net'
  ]) then
    problem := 'Temporary email addresses can''t be used. Please sign up with your real one.';
  -- The exact same address is left to Supabase, which answers without revealing that it exists.
  elsif exists (select 1 from auth.users u where u.email <> address
                and public.canonical_email(u.email) = public.canonical_email(address)) then
    problem := 'This email address can''t be used. Please use your main address, or log in if you already have an account.';
  end if;
  if problem is null then return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', problem));
end $$;

revoke all on function public.check_new_user(jsonb) from public, anon, authenticated;
revoke all on function public.canonical_email(text) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.check_new_user(jsonb) to supabase_auth_admin;
grant execute on function public.canonical_email(text) to supabase_auth_admin;

notify pgrst, 'reload schema';
