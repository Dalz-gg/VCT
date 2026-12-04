-- =====================================================================
-- 0003_rls.sql — Row Level Security, grants and public views.
--
-- Model (content/BACKEND.md):
--   * Public (anon + authenticated) read: published news, visible comments,
--     teams, all match data, x_posts.
--   * comments / news_likes / comment_votes / reports: NO direct insert by
--     anon or authenticated. Server Route Handlers insert with the service
--     role (which bypasses RLS) after Turnstile + rate-limit checks.
--   * news / teams / match data / x_posts: written by admins
--     (profiles.role = 'admin') or the service role.
--   * Admins moderate comments and reports.
--   * Users read / update their own profile (role & discord_id are
--     protected by trigger profiles_protect_columns).
-- =====================================================================

alter table public.teams            enable row level security;
alter table public.profiles         enable row level security;
alter table public.news             enable row level security;
alter table public.news_likes       enable row level security;
alter table public.comments         enable row level security;
alter table public.comment_votes    enable row level security;
alter table public.reports          enable row level security;
alter table public.tournaments      enable row level security;
alter table public.matches          enable row level security;
alter table public.match_maps       enable row level security;
alter table public.players          enable row level security;
alter table public.player_map_stats enable row level security;
alter table public.x_posts          enable row level security;

-- ---------------------------------------------------------------------
-- Public reference data: teams, match data, x_posts
--   read: everyone; write: admins (service role bypasses RLS)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['teams','tournaments','matches','match_maps','players',
                           'player_map_stats','x_posts']
  loop
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)',
                   t || '_public_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_admin())',
                   t || '_admin_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())',
                   t || '_admin_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_admin())',
                   t || '_admin_delete', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- news
--   read: published (and scheduled whose published_at has passed); admins see all
-- ---------------------------------------------------------------------
create policy news_public_read on public.news
  for select to anon, authenticated
  using (status = 'published'
         or (status = 'scheduled' and published_at <= now()));

create policy news_admin_read on public.news
  for select to authenticated using (public.is_admin());
create policy news_admin_insert on public.news
  for insert to authenticated with check (public.is_admin());
create policy news_admin_update on public.news
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy news_admin_delete on public.news
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create policy profiles_self_read on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_self_update on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());
-- no insert policy: rows are created by the auth.users trigger
-- no delete policy: deleting the auth user cascades

-- ---------------------------------------------------------------------
-- comments
--   read: visible comments on publicly readable news; admins see all
--   write: admins (moderation) only; inserts come from the service role
-- ---------------------------------------------------------------------
create policy comments_public_read on public.comments
  for select to anon, authenticated
  using (status = 'visible'
         and exists (select 1 from public.news n where n.id = comments.news_id));  -- news RLS applies here
create policy comments_admin_read on public.comments
  for select to authenticated using (public.is_admin());
create policy comments_admin_update on public.comments
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy comments_admin_delete on public.comments
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- news_likes / comment_votes
--   read: own rows (to show "liked" state) or admins; delete: admins
--   insert: service role only
-- ---------------------------------------------------------------------
create policy news_likes_self_read on public.news_likes
  for select to authenticated using (profile_id = auth.uid() or public.is_admin());
create policy news_likes_admin_delete on public.news_likes
  for delete to authenticated using (public.is_admin());

create policy comment_votes_self_read on public.comment_votes
  for select to authenticated using (profile_id = auth.uid() or public.is_admin());
create policy comment_votes_admin_delete on public.comment_votes
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- reports: admins only (insert via service role)
-- ---------------------------------------------------------------------
create policy reports_admin_read on public.reports
  for select to authenticated using (public.is_admin());
create policy reports_admin_update on public.reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy reports_admin_delete on public.reports
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Grants (defence in depth on top of RLS; Supabase grants ALL by default)
-- ---------------------------------------------------------------------
-- TRUNCATE bypasses RLS: never allow it to API roles.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;

-- No direct writes to user-generated tables from API roles except moderation.
revoke insert, update, delete on public.comments, public.news_likes, public.comment_votes, public.reports from anon;
revoke insert on public.comments, public.news_likes, public.comment_votes, public.reports from authenticated;
revoke update on public.news_likes, public.comment_votes from authenticated;

-- Anonymous users never touch profiles directly.
revoke all on public.profiles from anon;
revoke insert, delete on public.profiles from authenticated;

-- comments.ip_hash must never be readable through the API:
-- column-level SELECT grant without ip_hash. (Clients must select explicit
-- columns, or use the comments_public view; `select=*` on comments fails.)
revoke select, update on public.comments from anon, authenticated;
grant select (id, news_id, parent_id, profile_id, anon_name, body, status,
              report_count, good_count, created_at, updated_at)
  on public.comments to anon, authenticated;
grant update (status, body) on public.comments to authenticated;   -- RLS: admins only

grant all on all tables in schema public to service_role;

-- ---------------------------------------------------------------------
-- Public views
-- ---------------------------------------------------------------------
-- Public author card (no discord_id / role). Runs with owner rights on
-- purpose so anyone can see commenters' names and avatars.
create or replace view public.public_profiles as
  select id, display_name, avatar_url, fav_team_slug
  from public.profiles;
comment on view public.public_profiles is 'Non-sensitive profile fields for showing comment authors.';
revoke all on public.public_profiles from anon, authenticated;
grant select on public.public_profiles to anon, authenticated, service_role;

-- Comments with author info. security_invoker: comments RLS applies to the caller.
create or replace view public.comments_public
  with (security_invoker = true) as
  select c.id, c.news_id, c.parent_id, c.profile_id, c.anon_name, c.body,
         c.status, c.good_count, c.created_at,
         p.display_name as author_name, p.avatar_url as author_avatar_url
  from public.comments c
  left join public.public_profiles p on p.id = c.profile_id;
comment on view public.comments_public is 'Readable comments (RLS of the caller applies) + author name/avatar, without ip_hash.';
revoke all on public.comments_public from anon, authenticated;
grant select on public.comments_public to anon, authenticated, service_role;
