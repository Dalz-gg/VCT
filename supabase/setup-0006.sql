-- 0006_grants.sql — explicit table privileges for the API roles.
--
-- Newer Supabase projects no longer grant anon / authenticated access to new tables
-- automatically ("permission denied for table news" from the Data API). 0003 assumed
-- the old default (ALL granted, then selectively revoked). This file grants exactly
-- what the design needs; Row Level Security (0003) still decides which ROWS each
-- role may touch. Safe to run more than once.

grant usage on schema public to anon, authenticated, service_role;

-- Public read data (RLS: anyone may read; admins write).
grant select on public.teams, public.news, public.tournaments, public.matches,
  public.match_maps, public.players, public.player_map_stats, public.x_posts
  to anon, authenticated;
grant insert, update, delete on public.teams, public.news, public.tournaments, public.matches,
  public.match_maps, public.players, public.player_map_stats, public.x_posts
  to authenticated;                                            -- RLS: admins only

-- Profiles: no anon access; signed-in users read/update (RLS: own row, admins all).
revoke all on public.profiles from anon;
grant select, update on public.profiles to authenticated;

-- Comments: column-level read without ip_hash (re-applied here), admins moderate.
revoke all on public.comments from anon, authenticated;
grant select (id, news_id, parent_id, profile_id, anon_name, body, status,
  report_count, good_count, created_at, updated_at) on public.comments to anon, authenticated;
grant update (status, body) on public.comments to authenticated;   -- RLS: admins only
grant delete on public.comments to authenticated;                  -- RLS: admins only

-- Likes / goods: inserted only by the server (service role); users read own, admins delete.
revoke all on public.news_likes, public.comment_votes from anon, authenticated;
grant select on public.news_likes, public.comment_votes to anon, authenticated;
grant delete on public.news_likes, public.comment_votes to authenticated;

-- Reports: admin-only via RLS; inserted by the server.
revoke all on public.reports from anon, authenticated;
grant select, update, delete on public.reports to authenticated;

-- IP blocks (0005): admin-only via RLS.
revoke all on public.comment_blocks from anon, authenticated;
grant select, insert, update, delete on public.comment_blocks to authenticated;

-- Views.
grant select on public.public_profiles, public.comments_public to anon, authenticated, service_role;

-- Service role (server code, seed, ingest) bypasses RLS and needs full access.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;

-- Future tables created by later migrations: service role only; each migration grants the rest.
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
