-- =====================================================================
-- TEST ONLY — 0010_site_settings.sql (public read, admin-only write). Fictional IDs / names only.
-- Run via supabase/tests/run.sh (stubs + all migrations applied).
-- =====================================================================
\set ON_ERROR_STOP on
\set QUIET on

\echo '--- S1. migration is re-runnable'
\ir ../migrations/0010_site_settings.sql

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', '{"provider_id":"111111111111111111","full_name":"test admin"}'),
  ('00000000-0000-0000-0000-0000000000b1', '{"provider_id":"222222222222222222","full_name":"test member"}');
update public.profiles set role = 'admin' where discord_id = '111111111111111111';
insert into public.site_settings (key, value) values ('home_top', '{"title":["テスト"]}');

\echo '--- S2. constraints'
do $$
begin
  begin
    insert into public.site_settings (key, value) values ('Bad Key', '{}');
    raise exception 'bad key was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.site_settings (key, value) values ('arr', '[]');
    raise exception 'non-object value was accepted';
  exception when check_violation then null;
  end;
  raise notice 'PASS site_settings constraints';
end $$;

\echo '--- S3. anon: read only'
begin;
set local role anon;
do $$
begin
  assert (select value->'title'->>0 from public.site_settings where key = 'home_top') = 'テスト', 'anon reads';
  begin
    update public.site_settings set value = '{}';
    raise exception 'anon could update';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon site_settings';
end $$;
rollback;

\echo '--- S4. member: read, no writes (RLS)'
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true) \g /dev/null
do $$
declare n int;
begin
  assert (select count(*) from public.site_settings) = 1, 'member reads';
  update public.site_settings set value = '{"x":1}' where key = 'home_top';
  get diagnostics n = row_count;
  assert n = 0, 'member update affected no rows';
  delete from public.site_settings;
  get diagnostics n = row_count;
  assert n = 0, 'member delete affected no rows';
  begin
    insert into public.site_settings (key, value) values ('other', '{}');
    raise exception 'member could insert';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS member site_settings';
end $$;
rollback;

\echo '--- S5. admin: insert / update / delete; updated_at moves'
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true) \g /dev/null
do $$
declare n int;
begin
  update public.site_settings set value = '{"title":["新しい"]}', updated_at = now() - interval '1 day' where key = 'home_top';
  get diagnostics n = row_count;
  assert n = 1, 'admin updates';
  assert (select updated_at > now() - interval '1 minute' from public.site_settings where key = 'home_top'), 'trigger refreshes updated_at';
  insert into public.site_settings (key, value) values ('other', '{}');
  delete from public.site_settings where key = 'other';
  get diagnostics n = row_count;
  assert n = 1, 'admin deletes';
  raise notice 'PASS admin site_settings';
end $$;
rollback;
