-- =====================================================================
-- TEST ONLY — 0007_live.sql (LIVE: brackets, routing, player_teams, grants, Realtime)
-- and seed/seed-live.sql. Run via supabase/tests/run.sh (stubs + all migrations applied).
-- =====================================================================
\set ON_ERROR_STOP on
\set QUIET on

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', '{"provider_id":"111111111111111111","full_name":"admin"}'),
  ('00000000-0000-0000-0000-0000000000b1', '{"provider_id":"222222222222222222","full_name":"member"}');
update public.profiles set role = 'admin' where discord_id = '111111111111111111';

\echo '--- L1. migration is re-runnable'
\ir ../migrations/0007_live.sql

\echo '--- L2. seed-live.sql loads the Japan qualifier bracket (twice = same result)'
\ir ../seed/seed-live.sql
\ir ../seed/seed-live.sql
do $$
declare t record; n int;
begin
  select * into t from public.tournaments where slug = 'kickoff-2027-japan-qualifier';
  assert t.is_featured and t.name_ja is not null and jsonb_array_length(t.stages) = 1, 'tournament columns';
  assert jsonb_array_length(t.stream_urls) = 2, 'default streams';
  assert (select count(*) from public.matches where tournament_id = t.id) = 14, '14 matches';
  assert (select count(*) from public.matches where tournament_id = t.id and status = 'finished') = 4, '4 finished (12/2–12/3)';
  assert (select count(*) from public.match_maps mm join public.matches m on m.id = mm.match_id where m.tournament_id = t.id) = 11, '11 maps';
  assert (select count(*) from public.player_map_stats) = 0, 'no player stats in the seed';
  -- every match except the grand final routes its winner somewhere
  assert (select count(*) from public.matches where tournament_id = t.id and next_match_id is null) = 1, 'only GF has no next match';
  assert (select count(*) from public.matches where tournament_id = t.id and loser_next_match_id is not null) = 7, '7 loser routes';
  -- REJECT 2-0 雨のち晴れ, maps add up
  select count(*) into n from public.match_maps mm join public.matches m on m.id = mm.match_id
   where m.source_id = 'jpq27-ub1-1' and mm.score2 > mm.score1;
  assert n = 2, 'REJECT won both maps';
  assert (select best_of from public.matches where source_id = 'jpq27-gf-1') = 5, 'GF is BO5';
  assert (select match_number from public.matches where source_id = 'jpq27-lb3-1') = 11, 'Match 11';
  -- every slot is fed at most once
  assert not exists (
    select 1 from (
      select next_match_id id, next_match_slot s from public.matches where next_match_id is not null
      union all
      select loser_next_match_id, loser_next_match_slot from public.matches where loser_next_match_id is not null
    ) x group by id, s having count(*) > 1), 'no slot fed twice';
  raise notice 'PASS seed-live';
end $$;

-- the seed never overwrites admin edits
update public.matches set score1 = 2, score2 = 0, status = 'finished' where source_id = 'jpq27-lb1-1';
\ir ../seed/seed-live.sql
do $$ begin
  assert (select status from public.matches where source_id = 'jpq27-lb1-1') = 'finished', 'admin edit kept';
  raise notice 'PASS seed keeps edits';
end $$;

\echo '--- L3. anon reads the new columns / player_teams, cannot write'
insert into public.players (ign, team_slug) values ('Dep', 'reject');
insert into public.player_teams (player_id, team_slug, joined_on) select id, 'reject', '2026-11-01' from public.players where ign = 'Dep';
begin;
set local role anon;
do $$
begin
  assert (select count(*) from public.matches where next_match_id is not null) = 13, 'anon reads routing';
  assert (select count(*) from public.player_teams) = 1, 'anon reads player_teams';
  perform photo_path, role from public.players;
  perform name_ja, stages, stream_urls, display_order, is_featured from public.tournaments;
  perform vod_urls, time_tbd, stage, bracket_round, bracket_slot from public.matches;
  begin
    insert into public.player_teams (player_id, team_name) values (1, 'x');
    raise exception 'FAIL: anon inserted player_teams';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.matches set score1 = 9 where source_id = 'jpq27-ub1-1';
    raise exception 'FAIL: anon updated matches';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon live read-only';
end $$;
rollback;

\echo '--- L4. members cannot write, admins can (RLS + grants)'
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true) \g /dev/null
do $$
declare n int;
begin
  begin
    insert into public.player_teams (player_id, team_name) values ((select id from public.players limit 1), 'x');
    raise exception 'FAIL: member inserted player_teams';
  exception when insufficient_privilege then null;
  end;
  update public.matches set score1 = 9 where source_id = 'jpq27-ub1-1';
  get diagnostics n = row_count;
  assert n = 0, 'member update touches no rows (RLS)';
  raise notice 'PASS member read-only';
end $$;
rollback;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true) \g /dev/null
do $$
declare n int; pid bigint;
begin
  insert into public.players (ign, team_slug, role) values ('NewGuy', 'lft', 'Duelist') returning id into pid;
  insert into public.player_teams (player_id, team_slug, joined_on) values (pid, 'lft', '2026-12-01');
  update public.player_teams set note = 'test' where player_id = pid;
  get diagnostics n = row_count;
  assert n = 1, 'admin updates player_teams';
  update public.matches set team1_slug = 'reject', team1_name = 'REJECT' where source_id = 'jpq27-ub3-1';
  get diagnostics n = row_count;
  assert n = 1, 'admin advances a team';
  insert into public.match_maps (match_id, map_order, map_name, score1, score2, status)
    select id, 1, 'Bind', 3, 2, 'live' from public.matches where source_id = 'jpq27-ub2-1';
  delete from public.player_teams where player_id = pid;
  raise notice 'PASS admin live writes';
end $$;
rollback;

\echo '--- L5. constraints'
do $$
declare mid bigint;
begin
  select id into mid from public.matches where source_id = 'jpq27-ub2-1';
  begin
    update public.matches set next_match_slot = 3 where id = mid;
    raise exception 'FAIL: slot 3 accepted';
  exception when check_violation then null;
  end;
  begin
    update public.matches set next_match_slot = null where id = mid;
    raise exception 'FAIL: next_match_id without slot accepted';
  exception when check_violation then null;
  end;
  begin
    update public.matches set next_match_id = id where id = mid;
    raise exception 'FAIL: self routing accepted';
  exception when check_violation then null;
  end;
  begin
    update public.matches set vod_urls = '{}'::jsonb where id = mid;
    raise exception 'FAIL: non-array vod_urls accepted';
  exception when check_violation then null;
  end;
  begin
    update public.tournaments set stages = '{"a":1}'::jsonb;
    raise exception 'FAIL: non-array stages accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.player_teams (player_id) select id from public.players limit 1;
    raise exception 'FAIL: player_teams without team accepted';
  exception when check_violation then null;
  end;
  raise notice 'PASS live constraints';
end $$;

\echo '--- L6. deleting a match clears routing that pointed at it'
begin;
do $$
begin
  delete from public.matches where source_id = 'jpq27-gf-1';
  assert (select next_match_id from public.matches where source_id = 'jpq27-ub3-1') is null, 'routing set null';
  raise notice 'PASS on delete set null';
end $$;
rollback;

\echo '--- L7. Realtime publication (created like Supabase does, then 0007 re-run)'
create publication supabase_realtime;
\ir ../migrations/0007_live.sql
\ir ../migrations/0007_live.sql
do $$
begin
  assert (select count(*) from pg_publication_tables where pubname = 'supabase_realtime'
          and schemaname = 'public' and tablename in ('matches', 'match_maps')) = 2, 'matches + match_maps published';
  assert not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'comments'),
    'comments (ip_hash) never published';
  raise notice 'PASS realtime publication';
end $$;

\echo 'LIVE TESTS PASSED'
