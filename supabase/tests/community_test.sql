-- =====================================================================
-- TEST ONLY — 0009_community.sql (community stats, ranking privacy). Fictional IDs / names only.
-- Run via supabase/tests/run.sh (stubs + all migrations applied).
-- =====================================================================
\set ON_ERROR_STOP on
\set QUIET on

\echo '--- C1. migration is re-runnable'
\ir ../migrations/0009_community.sql

-- three server members; two of them have a site account, one of those opted out
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', '{"provider_id":"111111111111111111","full_name":"site user a"}'),
  ('00000000-0000-0000-0000-0000000000b1', '{"provider_id":"222222222222222222","full_name":"site user b"}');
update public.profiles set show_in_ranking = false where discord_id = '222222222222222222';

insert into public.community_guilds (guild_id, name, member_count) values ('900000000000000001', 'test guild', 3);
insert into public.community_members (guild_id, discord_id, name, level, xp, dp, achievements, pred_total, pred_correct) values
  ('900000000000000001', '111111111111111111', 'member a', 10, 1000, 50, '[{"id":"x","name":"X","category":"c"}]', 10, 6),
  ('900000000000000001', '222222222222222222', 'member b', 20, 5000, 90, '[]', 0, 0),
  ('900000000000000001', '333333333333333333', 'member c (no site account)', 30, 9000, 10, '[]', 0, 0);

\echo '--- C2. defaults and constraints'
do $$
begin
  assert (select show_in_ranking from public.profiles where discord_id = '111111111111111111'), 'show_in_ranking defaults to true';
  begin
    insert into public.community_members (guild_id, discord_id, name, pred_total, pred_correct)
      values ('900000000000000001', '444444444444444444', 'bad', 1, 2);
    raise exception 'correct > total was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.community_members (guild_id, discord_id, name) values ('900000000000000001', 'abc', 'bad');
    raise exception 'non-numeric discord_id was accepted';
  exception when check_violation then null;
  end;
  raise notice 'PASS community constraints';
end $$;

\echo '--- C3. anon: guilds + opted-in ranking only, never the members table'
begin;
set local role anon;
do $$
begin
  assert (select count(*) from public.community_guilds) = 1, 'anon reads guilds';
  assert (select count(*) from public.community_ranking) = 1, 'only the opted-in site user is public';
  assert (select name from public.community_ranking) = 'member a', 'member a is public';
  assert (select achievement_count from public.community_ranking) = 1, 'achievement_count';
  begin
    perform 1 from public.community_members;
    raise exception 'anon could read community_members';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.community_guilds (guild_id, name) values ('900000000000000002', 'x');
    raise exception 'anon could write community_guilds';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon community';
end $$;
rollback;

\echo '--- C4. authenticated: own member row only; switch hides from the view; no writes'
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true) \g /dev/null
do $$
begin
  assert (select count(*) from public.community_members) = 1, 'user b sees only their own row';
  assert (select name from public.community_members) = 'member b', 'own row';
  assert (select count(*) from public.community_ranking where name = 'member b') = 0, 'b opted out';
  update public.profiles set show_in_ranking = true where id = '00000000-0000-0000-0000-0000000000b1';
  assert (select count(*) from public.community_ranking) = 2, 'b is public after switching on';
  begin
    update public.community_members set dp = 999999;
    raise exception 'authenticated could update community_members';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.community_members;
    raise exception 'authenticated could delete community_members';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS authenticated community';
end $$;
rollback;

\echo '--- C5. service role writes; deleting the guild cascades'
begin;
set local role service_role;
do $$
begin
  update public.community_members set dp = dp + 1 where guild_id = '900000000000000001';
  delete from public.community_members where guild_id = '900000000000000001' and discord_id = '333333333333333333';
  assert (select count(*) from public.community_members) = 2, 'service role deletes';
  delete from public.community_guilds where guild_id = '900000000000000001';
  assert (select count(*) from public.community_members) = 0, 'cascade';
  raise notice 'PASS service role community';
end $$;
rollback;
