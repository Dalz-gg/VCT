-- =====================================================================
-- TEST ONLY — behaviour tests for migrations 0001-0004.
-- Run via supabase/tests/run.sh (needs stubs.sql + migrations applied).
-- Every check raises an exception on failure; psql runs with ON_ERROR_STOP.
-- =====================================================================
\set ON_ERROR_STOP on
\set QUIET on

-- ---------- fixtures (as superuser) ----------
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1',
   '{"provider_id":"111111111111111111","full_name":"adminuser","avatar_url":"https://cdn.discordapp.com/a.png","custom_claims":{"global_name":"管理人"}}'),
  ('00000000-0000-0000-0000-0000000000b1',
   '{"provider_id":"222222222222222222","full_name":"memberuser","avatar_url":"https://cdn.discordapp.com/b.png"}'),
  ('00000000-0000-0000-0000-0000000000c1', null);

update public.profiles set role = 'admin' where discord_id = '111111111111111111';

insert into public.teams (slug, name, short, region, tier, team_color, data) values
  ('zeta-division', 'ZETA DIVISION', 'ZETA', 'Pacific', 'partner', '#F2F2F2', '{}');

insert into public.news (id, status, title, body, fact_status, published_at, created_by) values
  ('2026-12-01-published-one', 'published', 'Published', '["p1"]', 'confirmed', '2026-12-01T00:00:00+09:00', 'admin'),
  ('2026-12-02-draft-one',     'draft',     'Draft',     '["p1"]', 'unverified', null, 'claude'),
  ('2026-12-03-sched-past',    'scheduled', 'Sched past','["p1"]', 'reported', now() - interval '1 hour', 'admin'),
  ('2026-12-31-sched-future',  'scheduled', 'Sched fut', '["p1"]', 'reported', now() + interval '1 day', 'admin');

insert into public.comments (id, news_id, anon_name, body, ip_hash) values
  ('00000000-0000-0000-0000-00000000c001', '2026-12-01-published-one', '名無し', 'top level', 'iphash1'),
  ('00000000-0000-0000-0000-00000000c002', '2026-12-02-draft-one',     '名無し', 'on draft',  'iphash2');

\echo '--- 1. profiles auto-created from Discord metadata'
do $$
declare p record;
begin
  select * into p from public.profiles where id = '00000000-0000-0000-0000-0000000000a1';
  assert p.discord_id = '111111111111111111', 'discord_id from provider_id';
  assert p.display_name = '管理人', 'display_name prefers custom_claims.global_name';
  assert p.avatar_url = 'https://cdn.discordapp.com/a.png', 'avatar_url';
  select * into p from public.profiles where id = '00000000-0000-0000-0000-0000000000b1';
  assert p.display_name = 'memberuser' and p.role = 'member', 'member defaults (full_name, role=member)';
  assert exists (select 1 from public.profiles where id = '00000000-0000-0000-0000-0000000000c1'),
    'profile created even with null metadata';
  raise notice 'PASS profiles trigger';
end $$;

\echo '--- 2. anon reads published news only'
begin;
set local role anon;
do $$
begin
  assert (select count(*) from public.news) = 2, 'anon sees published + past-scheduled only';
  assert not exists (select 1 from public.news where status = 'draft'), 'no drafts for anon';
  assert (select count(*) from public.teams) = 1, 'anon reads teams';
  assert (select count(*) from public.comments_public) = 1, 'anon sees comments only on public news';
  raise notice 'PASS anon read';
end $$;
rollback;

\echo '--- 3. anon / authenticated cannot write comments, likes, votes, reports directly'
begin;
set local role anon;
do $$
begin
  begin
    insert into public.comments (news_id, anon_name, body) values ('2026-12-01-published-one', 'x', 'spam');
    raise exception 'FAIL: anon inserted a comment';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.news_likes (news_id, anon_key) values ('2026-12-01-published-one', 'device-key-123');
    raise exception 'FAIL: anon inserted a like';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.reports (comment_id, anon_key) values ('00000000-0000-0000-0000-00000000c001', 'device-key-123');
    raise exception 'FAIL: anon inserted a report';
  exception when insufficient_privilege then null;
  end;
  begin
    perform ip_hash from public.comments;
    raise exception 'FAIL: anon read ip_hash';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.news (id, title) values ('2026-12-04-hack', 'hack');
    raise exception 'FAIL: anon inserted news';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PASS anon writes blocked';
end $$;
rollback;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true) \g /dev/null
do $$
declare n int;
begin
  begin
    insert into public.comments (news_id, profile_id, body)
      values ('2026-12-01-published-one', '00000000-0000-0000-0000-0000000000b1', 'direct');
    raise exception 'FAIL: member inserted a comment directly';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.comment_votes (comment_id, profile_id)
      values ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000b1');
    raise exception 'FAIL: member voted directly';
  exception when insufficient_privilege then null;
  end;
  -- member cannot edit news (RLS filters → 0 rows)
  update public.news set title = 'pwned' where id = '2026-12-01-published-one';
  get diagnostics n = row_count;
  assert n = 0, 'member must not update news';
  -- member cannot moderate comments
  update public.comments set status = 'hidden' where id = '00000000-0000-0000-0000-00000000c001';
  get diagnostics n = row_count;
  assert n = 0, 'member must not moderate comments';
  -- member sees only own profile
  assert (select count(*) from public.profiles) = 1, 'member sees only own profile';
  -- member can update own display_name, not role
  update public.profiles set display_name = 'new name' where id = '00000000-0000-0000-0000-0000000000b1';
  get diagnostics n = row_count;
  assert n = 1, 'member updates own display_name';
  begin
    update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000b1';
    raise exception 'FAIL: member promoted themself';
  exception when insufficient_privilege then null;
  end;
  update public.profiles set display_name = 'x' where id = '00000000-0000-0000-0000-0000000000a1';
  get diagnostics n = row_count;
  assert n = 0, 'member cannot edit another profile';
  raise notice 'PASS member restrictions';
end $$;
rollback;

\echo '--- 4. admin manages news / teams / match data and sees drafts'
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true) \g /dev/null
do $$
declare n int;
begin
  assert public.is_admin(), 'is_admin() true for admin';
  assert (select count(*) from public.news) = 4, 'admin sees drafts';
  update public.news set status = 'published', published_at = now() where id = '2026-12-02-draft-one';
  get diagnostics n = row_count;
  assert n = 1, 'admin publishes a draft';
  insert into public.news (id, title, status) values ('2026-12-04-admin-new', 'Admin post', 'draft');
  update public.teams set team_color = '#000000' where slug = 'zeta-division';
  get diagnostics n = row_count;
  assert n = 1, 'admin updates teams';
  insert into public.tournaments (slug, name) values ('kickoff-2027', 'Kickoff 2027');
  update public.comments set status = 'hidden' where id = '00000000-0000-0000-0000-00000000c001';
  get diagnostics n = row_count;
  assert n = 1, 'admin moderates comments';
  insert into storage.objects (bucket_id, name) values ('news-images', '2026-12-04-admin-new.jpg');
  raise notice 'PASS admin writes';
end $$;
rollback;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true) \g /dev/null
do $$
begin
  begin
    insert into storage.objects (bucket_id, name) values ('news-images', 'evil.jpg');
    raise exception 'FAIL: member uploaded to news-images';
  exception when insufficient_privilege then null;   -- RLS violation = 42501
  end;
  raise notice 'PASS storage admin-only write';
end $$;
rollback;

\echo '--- 5. replies are one level deep'
do $$
begin
  insert into public.comments (id, news_id, parent_id, anon_name, body)
    values ('00000000-0000-0000-0000-00000000c003', '2026-12-01-published-one',
            '00000000-0000-0000-0000-00000000c001', 'r', 'reply ok');
  begin
    insert into public.comments (news_id, parent_id, anon_name, body)
      values ('2026-12-01-published-one', '00000000-0000-0000-0000-00000000c003', 'r', 'nested');
    raise exception 'FAIL: nested reply accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.comments (news_id, parent_id, anon_name, body)
      values ('2026-12-02-draft-one', '00000000-0000-0000-0000-00000000c001', 'r', 'cross-article');
    raise exception 'FAIL: cross-article reply accepted';
  exception when check_violation then null;
  end;
  begin
    update public.comments set parent_id = '00000000-0000-0000-0000-00000000c002'
     where id = '00000000-0000-0000-0000-00000000c001';
    raise exception 'FAIL: comment with replies became a reply';
  exception when check_violation then null;
  end;
  raise notice 'PASS reply depth';
end $$;

\echo '--- 6. third unresolved report hides the comment; admin restore resolves reports'
set role service_role;
insert into public.reports (comment_id, reason, anon_key) values
  ('00000000-0000-0000-0000-00000000c001', 'spam', 'device-aaaaaaaa'),
  ('00000000-0000-0000-0000-00000000c001', 'spam', 'device-bbbbbbbb');
do $$
begin
  assert (select status from public.comments where id = '00000000-0000-0000-0000-00000000c001') = 'visible',
    'still visible after 2 reports';
  begin
    insert into public.reports (comment_id, anon_key) values ('00000000-0000-0000-0000-00000000c001', 'device-aaaaaaaa');
    raise exception 'FAIL: duplicate report from same device accepted';
  exception when unique_violation then null;
  end;
end $$;
insert into public.reports (comment_id, reason, profile_id) values
  ('00000000-0000-0000-0000-00000000c001', 'abuse', '00000000-0000-0000-0000-0000000000b1');
reset role;
do $$
declare c record;
begin
  select * into c from public.comments where id = '00000000-0000-0000-0000-00000000c001';
  assert c.status = 'hidden', 'hidden after 3rd report';
  assert c.report_count = 3, 'report_count = 3';
  raise notice 'PASS auto-hide';
end $$;

begin;
set local role anon;
do $$
begin
  assert not exists (select 1 from public.comments where id = '00000000-0000-0000-0000-00000000c001'),
    'anon cannot see hidden comment';
end $$;
rollback;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true) \g /dev/null
do $$
begin
  assert (select count(*) from public.reports) = 3, 'admin reads reports';
  update public.comments set status = 'visible' where id = '00000000-0000-0000-0000-00000000c001';
end $$;
commit;
do $$
declare c record;
begin
  select * into c from public.comments where id = '00000000-0000-0000-0000-00000000c001';
  assert c.status = 'visible' and c.report_count = 0, 'restored comment visible, count reset';
  assert not exists (select 1 from public.reports where not resolved), 'reports resolved on restore';
  assert (select resolved_by from public.reports limit 1) = '00000000-0000-0000-0000-0000000000a1',
    'resolved_by = admin';
  raise notice 'PASS admin restore';
end $$;

\echo '--- 7. counters: likes and goods, one per profile / device'
set role service_role;
insert into public.news_likes (news_id, anon_key)   values ('2026-12-01-published-one', 'device-aaaaaaaa');
insert into public.news_likes (news_id, profile_id) values ('2026-12-01-published-one', '00000000-0000-0000-0000-0000000000b1');
insert into public.comment_votes (comment_id, anon_key) values ('00000000-0000-0000-0000-00000000c001', 'device-aaaaaaaa');
-- idempotent upsert pattern the server routes can use
insert into public.news_likes (news_id, profile_id) values ('2026-12-01-published-one', '00000000-0000-0000-0000-0000000000b1')
  on conflict (news_id, profile_id) do nothing;
reset role;
do $$
declare u timestamptz;
begin
  assert (select like_count from public.news where id = '2026-12-01-published-one') = 2, 'like_count = 2';
  assert (select good_count from public.comments where id = '00000000-0000-0000-0000-00000000c001') = 1, 'good_count = 1';
  begin
    insert into public.news_likes (news_id, anon_key) values ('2026-12-01-published-one', 'device-aaaaaaaa');
    raise exception 'FAIL: second like from same device accepted';
  exception when unique_violation then null;
  end;
  begin
    insert into public.news_likes (news_id) values ('2026-12-01-published-one');
    raise exception 'FAIL: like without profile or device accepted';
  exception when check_violation then null;
  end;
  delete from public.news_likes where anon_key = 'device-aaaaaaaa';
  assert (select like_count from public.news where id = '2026-12-01-published-one') = 1, 'like_count decremented';
  raise notice 'PASS counters';
end $$;

begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true) \g /dev/null
do $$
begin
  assert (select count(*) from public.news_likes) = 1, 'member sees own like';
  assert (select author_name from public.comments_public where id = '00000000-0000-0000-0000-00000000c001') is null,
    'comments_public works for members';
  raise notice 'PASS own likes visible';
end $$;
rollback;

\echo '--- 8. updated_at ignores counter changes'
do $$
declare before timestamptz; after timestamptz;
begin
  update public.news set updated_at = '2000-01-01' where id = '2026-12-01-published-one';
  insert into public.news_likes (news_id, anon_key) values ('2026-12-01-published-one', 'device-cccccccc');
  assert (select updated_at from public.news where id = '2026-12-01-published-one') = '2000-01-01',
    'like does not bump updated_at';
  update public.news set title = 'changed' where id = '2026-12-01-published-one';
  assert (select updated_at from public.news where id = '2026-12-01-published-one') > '2000-01-01',
    'content edit bumps updated_at';
  raise notice 'PASS updated_at';
end $$;

\echo '--- 9. constraints'
do $$
begin
  begin
    insert into public.news (id, title) values ('bad id', 'x');
    raise exception 'FAIL: bad news id accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.news (id, title, status) values ('2026-12-04-nodate', 'x', 'published');
    raise exception 'FAIL: published without published_at accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.matches (bracket_side) values ('middle');
    raise exception 'FAIL: bad bracket_side accepted';
  exception when check_violation then null;
  end;
  raise notice 'PASS constraints';
end $$;

\echo 'ALL TESTS PASSED'
