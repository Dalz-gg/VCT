-- =====================================================================
-- TEST ONLY — the SQL that the Next.js server code (web/) relies on, run the way
-- PostgREST runs it (role service_role for the secret-key client, anon / authenticated
-- with JWT claims for the publishable-key client). Needs stubs.sql + migrations 0001-0005.
-- Run via supabase/tests/run.sh. Every check raises on failure.
-- =====================================================================
\set ON_ERROR_STOP on
\set QUIET on

-- ---------- fixtures (superuser) ----------
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', '{"provider_id":"111111111111111111","full_name":"admin"}'),
  ('00000000-0000-0000-0000-0000000000b1', '{"provider_id":"222222222222222222","full_name":"member","avatar_url":"https://cdn.discordapp.com/b.png"}');
insert into public.teams (slug, name) values ('zeta-division', 'ZETA DIVISION');

\echo '--- S1. admin promotion through the secret key (lib/auth.ts needsPromotion → update profiles.role)'
begin;
set local role service_role;
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
reset role;
do $$ begin
  assert (select role from public.profiles where id = '00000000-0000-0000-0000-0000000000a1') = 'admin', 'service role may promote';
  raise notice 'PASS promotion via service role';
end $$;
commit;

\echo '--- S2. admin editor: insert / update news rows exactly as draftToRow builds them (service role)'
begin;
set local role service_role;
insert into public.news (id, status, title, summary, body, category, regions, teams, fact_status, sources, x_posts, x_image, image_path, image_credit, published_at, created_by)
values
  ('2026-12-04-live', 'published', 'Live', 'sum', '["p1","p2"]'::jsonb, '公式発表', '{Pacific,Japan}', '{zeta-division}', 'confirmed',
   '[{"title":"公式","url":"https://valorantesports.com/a"},{"url":"https://b.example"}]'::jsonb,
   '{https://x.com/VCTPacific/status/1234567890123}', '{"src":"https://pbs.twimg.com/media/a.jpg","post":"https://x.com/VCTPacific/status/1234567890123","account":"@VCTPacific","alt":""}'::jsonb,
   '2026-12-04-live/abc-photo.jpg', '写真：Riot Games', now() - interval '1 hour', 'admin'),
  ('2026-12-04-draft', 'draft', 'Draft', null, '[]'::jsonb, 'その他', '{}', '{}', 'unverified', '[]'::jsonb, '{}', null, null, null, null, 'claude'),
  ('2026-12-24-sched', 'scheduled', 'Later', null, '["x"]'::jsonb, '大会・日程', '{}', '{}', 'reported', '[]'::jsonb, '{}', null, null, null, now() + interval '20 days', 'admin');
-- unpublish / publish round trip
update public.news set status = 'draft' where id = '2026-12-04-live';
update public.news set status = 'published' where id = '2026-12-04-live';
do $$ begin
  begin
    insert into public.news (id, status, title) values ('2026-12-04-bad', 'published', 'no date');
    assert false, 'published without published_at must fail';
  exception when check_violation then null; end;
  raise notice 'PASS news writes (service role)';
end $$;
commit;

\echo '--- S3. getNews(): anon reads published + due scheduled with the same filter as lib/data/news.ts'
begin;
set local role anon;
do $$ begin
  assert (select count(*) from public.news
          where status in ('published','scheduled') and published_at <= now()) = 1, 'only the live article';
  assert (select jsonb_array_length(body) from public.news where id = '2026-12-04-live') = 2, 'body jsonb array';
  assert (select x_image ->> 'account' from public.news where id = '2026-12-04-live') = '@VCTPacific', 'x_image jsonb';
  assert (select like_count from public.news where id = '2026-12-04-live') = 0, 'like_count readable';
  raise notice 'PASS anon news read';
end $$;
rollback;

\echo '--- S4. comment posting (service role insert, as lib/engagement/post.ts)'
begin;
set local role service_role;
insert into public.comments (id, news_id, parent_id, profile_id, anon_name, body, ip_hash) values
  ('00000000-0000-4000-8000-000000000001', '2026-12-04-live', null, null, '名無しのファン', 'anon top', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
  ('00000000-0000-4000-8000-000000000002', '2026-12-04-live', null, '00000000-0000-0000-0000-0000000000b1', null, 'member top', 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
insert into public.comments (id, news_id, parent_id, anon_name, body, ip_hash) values
  ('00000000-0000-4000-8000-000000000003', '2026-12-04-live', '00000000-0000-4000-8000-000000000001', 'たろう', 'reply', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
-- the row the route returns right after insert (service role reads the view)
do $$ declare r record; begin
  select * into r from public.comments_public where id = '00000000-0000-4000-8000-000000000002';
  assert r.author_name = 'member' and r.author_avatar_url = 'https://cdn.discordapp.com/b.png', 'author from public_profiles';
  raise notice 'PASS comment insert';
end $$;
-- body limit is enforced by the DB too (server allows ≤ 1000, DB ≤ 2000)
do $$ begin
  begin
    insert into public.comments (news_id, body) values ('2026-12-04-live', '   ');
    assert false, 'blank body must fail';
  exception when check_violation then null; end;
end $$;
commit;

\echo '--- S5. rate-limit query: recent comments by profile OR ip_hash (PostgREST .or(...).gte(created_at))'
begin;
set local role service_role;
do $$ begin
  assert (select count(*) from public.comments
          where (ip_hash = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')
            and created_at >= now() - interval '3600 seconds') = 2, 'two anon posts from the same ip_hash';
  assert (select count(*) from public.comments
          where (profile_id = '00000000-0000-0000-0000-0000000000b1' or ip_hash = 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc')
            and created_at >= now() - interval '3600 seconds') = 1, 'member post';
  raise notice 'PASS rate-limit query';
end $$;
rollback;

\echo '--- S6. engagement GET as anon: comments_public has no ip_hash, comments.ip_hash is not readable'
begin;
set local role anon;
do $$ begin
  assert (select count(*) from public.comments_public where news_id = '2026-12-04-live') = 3, 'anon sees 3 comments';
  assert not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'comments_public' and column_name = 'ip_hash'), 'view has no ip_hash';
  -- parent lookup done by the server with the publishable key
  assert (select parent_id from public.comments where id = '00000000-0000-4000-8000-000000000003') = '00000000-0000-4000-8000-000000000001', 'parent lookup';
  begin
    perform ip_hash from public.comments limit 1;
    assert false, 'anon must not read comments.ip_hash';
  exception when insufficient_privilege then null; end;
  raise notice 'PASS anon comment read';
end $$;
rollback;

\echo '--- S7. likes: upsert ignoreDuplicates (ON CONFLICT DO NOTHING) per profile / per device, unlike'
begin;
set local role service_role;
insert into public.news_likes (news_id, profile_id) values ('2026-12-04-live', '00000000-0000-0000-0000-0000000000b1') on conflict (news_id, profile_id) do nothing;
insert into public.news_likes (news_id, profile_id) values ('2026-12-04-live', '00000000-0000-0000-0000-0000000000b1') on conflict (news_id, profile_id) do nothing;
insert into public.news_likes (news_id, anon_key) values ('2026-12-04-live', 'devicekey_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA') on conflict (news_id, anon_key) do nothing;
insert into public.news_likes (news_id, anon_key) values ('2026-12-04-live', 'devicekey_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA') on conflict (news_id, anon_key) do nothing;
insert into public.news_likes (news_id, anon_key) values ('2026-12-04-live', 'devicekey_BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB') on conflict (news_id, anon_key) do nothing;
do $$ begin
  assert (select like_count from public.news where id = '2026-12-04-live') = 3, 'like_count = 3 (duplicates ignored)';
end $$;
delete from public.news_likes where news_id = '2026-12-04-live' and anon_key = 'devicekey_BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
do $$ begin
  assert (select like_count from public.news where id = '2026-12-04-live') = 2, 'unlike decrements';
  assert exists (select 1 from public.news_likes where news_id = '2026-12-04-live' and anon_key = 'devicekey_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'), 'liked state lookup by device';
  raise notice 'PASS likes';
end $$;
commit;

\echo '--- S8. /me: a member reads own likes with the publishable key + session'
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true) \g /dev/null
do $$ begin
  assert (select count(*) from public.news_likes) = 1, 'member sees only own like';
  raise notice 'PASS own likes';
end $$;
update public.profiles set fav_team_slug = 'zeta-division' where id = '00000000-0000-0000-0000-0000000000b1';
do $$ begin
  assert (select fav_team_slug from public.profiles where id = '00000000-0000-0000-0000-0000000000b1') = 'zeta-division', 'fav team saved';
  begin
    update public.profiles set fav_team_slug = 'no-such-team' where id = '00000000-0000-0000-0000-0000000000b1';
    assert false, 'unknown team must fail (FK)';
  exception when foreign_key_violation then null; end;
  raise notice 'PASS fav team';
end $$;
rollback;

\echo '--- S9. グッド: per device / profile, count, undo'
begin;
set local role service_role;
insert into public.comment_votes (comment_id, anon_key) values ('00000000-0000-4000-8000-000000000001', 'devicekey_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA') on conflict (comment_id, anon_key) do nothing;
insert into public.comment_votes (comment_id, anon_key) values ('00000000-0000-4000-8000-000000000001', 'devicekey_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA') on conflict (comment_id, anon_key) do nothing;
insert into public.comment_votes (comment_id, profile_id) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-0000000000b1') on conflict (comment_id, profile_id) do nothing;
do $$ begin
  assert (select good_count from public.comments_public where id = '00000000-0000-4000-8000-000000000001') = 2, 'good_count = 2';
  assert (select array_agg(comment_id) from public.comment_votes where anon_key = 'devicekey_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
          and comment_id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002'))
         = array['00000000-0000-4000-8000-000000000001'::uuid], 'myGoods lookup';
end $$;
delete from public.comment_votes where comment_id = '00000000-0000-4000-8000-000000000001' and profile_id = '00000000-0000-0000-0000-0000000000b1';
do $$ begin
  assert (select good_count from public.comments where id = '00000000-0000-4000-8000-000000000001') = 1, 'undo good';
  raise notice 'PASS goods';
end $$;
commit;

\echo '--- S10. reports: 3 devices → hidden (gone from comments_public for anon), duplicate ignored'
begin;
set local role service_role;
insert into public.reports (comment_id, reason, anon_key) values
  ('00000000-0000-4000-8000-000000000001', 'spam: スパム・宣伝', 'devicekey_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'),
  ('00000000-0000-4000-8000-000000000001', 'abuse: 誹謗中傷・攻撃的', 'devicekey_BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB')
on conflict (comment_id, anon_key) do nothing;
insert into public.reports (comment_id, reason, anon_key) values
  ('00000000-0000-4000-8000-000000000001', 'spam again', 'devicekey_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')
on conflict (comment_id, anon_key) do nothing;
do $$ begin
  assert (select status from public.comments where id = '00000000-0000-4000-8000-000000000001') = 'visible', 'still visible with 2';
end $$;
insert into public.reports (comment_id, reason, profile_id) values
  ('00000000-0000-4000-8000-000000000001', 'other: その他', '00000000-0000-0000-0000-0000000000b1')
on conflict (comment_id, profile_id) do nothing;
do $$ begin
  assert (select status from public.comments where id = '00000000-0000-4000-8000-000000000001') = 'hidden', 'hidden at 3';
  assert (select report_count from public.comments where id = '00000000-0000-4000-8000-000000000001') = 3, 'report_count 3';
end $$;
commit;
begin;
set local role anon;
do $$ begin
  assert not exists (select 1 from public.comments_public where id = '00000000-0000-4000-8000-000000000001'), 'hidden comment invisible';
  assert exists (select 1 from public.comments_public where id = '00000000-0000-4000-8000-000000000003'), 'its reply stays visible (shown under a placeholder)';
  raise notice 'PASS auto-hide';
end $$;
rollback;

\echo '--- S11. admin moderation queue + restore / dismiss / delete (service role, as app/admin/actions.ts)'
begin;
set local role service_role;
do $$ begin
  assert (select count(*) from public.comments where status <> 'deleted' and (status = 'hidden' or report_count > 0)) = 1, 'flagged queue';
  assert (select count(*) from public.reports where comment_id = '00000000-0000-4000-8000-000000000001' and not resolved) = 3, 'open reports listed';
end $$;
update public.reports set resolved = true, resolved_by = '00000000-0000-0000-0000-0000000000a1' where comment_id = '00000000-0000-4000-8000-000000000001' and not resolved;
do $$ begin
  assert (select status from public.comments where id = '00000000-0000-4000-8000-000000000001') = 'hidden', 'resolving alone does not unhide';
end $$;
update public.comments set status = 'visible' where id = '00000000-0000-4000-8000-000000000001';
do $$ begin
  assert (select status from public.comments where id = '00000000-0000-4000-8000-000000000001') = 'visible', 'restored';
  assert (select report_count from public.comments where id = '00000000-0000-4000-8000-000000000001') = 0, 'reports resolved';
  assert (select count(*) from public.reports where resolved_at is not null and resolved_by is not null) = 3, 'resolution stamped';
end $$;
-- a new report does not re-hide immediately
insert into public.reports (comment_id, reason, anon_key) values ('00000000-0000-4000-8000-000000000001', 'x', 'devicekey_CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC');
do $$ begin
  assert (select status from public.comments where id = '00000000-0000-4000-8000-000000000001') = 'visible', 'one new report keeps it visible';
end $$;
-- dismiss
update public.reports set resolved = true where comment_id = '00000000-0000-4000-8000-000000000001' and not resolved;
-- delete (soft)
update public.comments set status = 'deleted' where id = '00000000-0000-4000-8000-000000000002';
do $$ begin
  assert (select report_count from public.comments where id = '00000000-0000-4000-8000-000000000001') = 0, 'dismissed';
  assert (select count(*) from public.comments where status = 'deleted') = 1, 'deleted queue';
  raise notice 'PASS moderation';
end $$;
commit;
begin;
set local role anon;
do $$ begin
  assert not exists (select 1 from public.comments_public where id = '00000000-0000-4000-8000-000000000002'), 'deleted comment invisible';
end $$;
rollback;

\echo '--- S12. comment_blocks (0005): service role writes, admins read, anon / members cannot'
begin;
set local role service_role;
insert into public.comment_blocks (ip_hash, reason, expires_at, created_by) values
  ('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'comment 1', now() + interval '24 hours', '00000000-0000-0000-0000-0000000000a1');
insert into public.comment_blocks (ip_hash, reason, expires_at, created_at) values
  ('dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd', 'old', now() - interval '1 day', now() - interval '8 days');
do $$ begin
  -- the check in post.ts: active block for this ip_hash
  assert (select count(*) from public.comment_blocks where ip_hash = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' and expires_at > now()) = 1, 'active block found';
  assert (select count(*) from public.comment_blocks where ip_hash = 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd' and expires_at > now()) = 0, 'expired block ignored';
  begin
    insert into public.comment_blocks (ip_hash, expires_at) values ('short', now() + interval '1 hour');
    assert false, 'ip_hash length check';
  exception when check_violation then null; end;
end $$;
commit;
begin;
set local role anon;
do $$ begin
  begin
    perform 1 from public.comment_blocks;
    assert false, 'anon must not read comment_blocks';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.comment_blocks (ip_hash, expires_at) values ('eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', now() + interval '1 hour');
    assert false, 'anon must not insert comment_blocks';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true) \g /dev/null
do $$ begin
  assert (select count(*) from public.comment_blocks) = 0, 'member sees no blocks';
  begin
    insert into public.comment_blocks (ip_hash, expires_at) values ('eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', now() + interval '1 hour');
    assert false, 'member must not insert';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true) \g /dev/null
do $$ begin
  assert (select count(*) from public.comment_blocks) = 2, 'admin reads blocks';
  raise notice 'PASS comment_blocks';
end $$;
rollback;

\echo '--- S13. nightly cleanup (/api/cron/cleanup): ip_hash > 30 days → NULL, expired blocks deleted'
begin;
set local role service_role;
insert into public.comments (id, news_id, anon_name, body, ip_hash, created_at) values
  ('00000000-0000-4000-8000-0000000000f1', '2026-12-04-live', 'old', 'old comment', 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff', now() - interval '31 days');
with u as (
  update public.comments set ip_hash = null
   where created_at < now() - interval '30 days' and ip_hash is not null
  returning 1)
select count(*) as cleared from u \gset
with d as (delete from public.comment_blocks where expires_at < now() returning 1)
select count(*) as removed from d \gset
do $$ begin
  assert (select ip_hash from public.comments where id = '00000000-0000-4000-8000-0000000000f1') is null, 'old ip_hash cleared';
  assert (select ip_hash from public.comments where id = '00000000-0000-4000-8000-000000000001') is not null, 'recent ip_hash kept';
  assert (select count(*) from public.comment_blocks) = 1, 'expired block removed, active kept';
  assert (select body from public.comments where id = '00000000-0000-4000-8000-0000000000f1') = 'old comment', 'comment itself kept';
  raise notice 'PASS cleanup';
end $$;
commit;
\echo 'cleared' :cleared 'removed' :removed

\echo '--- S14. deleting an article cascades its comments / likes (admin 削除)'
begin;
set local role service_role;
delete from public.news where id = '2026-12-04-live';
do $$ begin
  assert (select count(*) from public.comments) = 0 and (select count(*) from public.news_likes) = 0, 'cascade';
  raise notice 'PASS delete cascade';
end $$;
rollback;

\echo 'SERVER SQL TESTS PASSED'
