-- 0001〜0010 をまとめたもの(新規プロジェクト用)。SQL Editor に全部貼って Run。

-- ===== migrations/0001_init.sql =====
-- =====================================================================
-- 0001_init.sql — tables, constraints, indexes (VCT fan site, Phase P0)
-- Spec: content/BACKEND.md. This file is the source of truth for columns.
-- Apply in order: 0001 → 0002 → 0003 → 0004.
-- =====================================================================

-- gen_random_uuid() is built into PostgreSQL 13+, no extension needed.

-- ---------------------------------------------------------------------
-- Generic helper: keep updated_at fresh on every UPDATE
-- ---------------------------------------------------------------------
-- Trigger args (TG_ARGV) name counter columns to ignore, so that e.g. a new
-- like does not bump news.updated_at. No-op updates do not bump it either.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  o jsonb := to_jsonb(old) - 'updated_at';
  n jsonb := to_jsonb(new) - 'updated_at';
  i int;
begin
  for i in 0 .. tg_nargs - 1 loop
    o := o - tg_argv[i];
    n := n - tg_argv[i];
  end loop;
  if n is distinct from o then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- teams: one row per data/teams/<slug>.json (data = the whole JSON)
-- ---------------------------------------------------------------------
create table public.teams (
  slug        text primary key
              check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  name        text not null check (char_length(name) between 1 and 100),
  short       text check (short is null or char_length(short) between 1 and 12),
  region      text,                       -- 'Japan' | 'Pacific' | ...
  tier        text,                       -- 'partner' | 'open' | ...
  team_color  text check (team_color is null or team_color ~ '^#[0-9A-Fa-f]{6}$'),
  data        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.teams is 'Teams. data = full former data/teams/<slug>.json document.';
create index teams_region_idx on public.teams (region);

-- ---------------------------------------------------------------------
-- profiles: 1:1 with auth.users (created by trigger in 0002)
-- ---------------------------------------------------------------------
create table public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  discord_id     text unique,
  display_name   text check (display_name is null or char_length(display_name) <= 64),
  avatar_url     text check (avatar_url is null or char_length(avatar_url) <= 500),
  role           text not null default 'member' check (role in ('member', 'admin')),
  fav_team_slug  text references public.teams (slug) on delete set null on update cascade,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
comment on table public.profiles is 'Site users (Discord login). role=admin unlocks the admin pages and RLS write access.';

-- ---------------------------------------------------------------------
-- news
-- ---------------------------------------------------------------------
create table public.news (
  id            text primary key
                check (id ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z0-9][a-z0-9-]*$'),  -- <date>-<slug>
  status        text not null default 'draft'
                check (status in ('draft', 'scheduled', 'published', 'archived')),
  title         text not null check (char_length(title) between 1 and 200),
  summary       text,
  body          jsonb not null default '[]'::jsonb
                check (jsonb_typeof(body) = 'array'),                 -- paragraphs (string[])
  category      text,
  regions       text[] not null default '{}',
  teams         text[] not null default '{}',                         -- team slugs (no FK: may mention non-listed teams)
  fact_status   text not null default 'unverified'
                check (fact_status in ('confirmed', 'reported', 'unverified')),
  sources       jsonb not null default '[]'::jsonb
                check (jsonb_typeof(sources) = 'array'),              -- [{title,url}]
  x_posts       text[] not null default '{}',
  x_image       jsonb check (x_image is null or jsonb_typeof(x_image) = 'object'),
  image_path    text,                                                 -- object path in bucket news-images
  image_credit  text,
  published_at  timestamptz,
  created_by    text not null default 'admin' check (created_by in ('claude', 'admin')),
  like_count    integer not null default 0 check (like_count >= 0),   -- maintained by trigger
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint news_published_needs_date
    check (status not in ('published', 'scheduled') or published_at is not null)
);
comment on table public.news is 'News articles. id = <YYYY-MM-DD>-<slug>. Claude drafts arrive with status=draft, created_by=claude.';
comment on column public.news.like_count is 'Denormalised count of news_likes (trigger-maintained).';
create index news_status_published_idx on public.news (status, published_at desc);
create index news_teams_gin on public.news using gin (teams);
create index news_regions_gin on public.news using gin (regions);
create index news_category_idx on public.news (category);

-- ---------------------------------------------------------------------
-- news_likes: one per profile or per device key (anon_key)
-- ---------------------------------------------------------------------
create table public.news_likes (
  id          bigint generated always as identity primary key,
  news_id     text not null references public.news (id) on delete cascade on update cascade,
  profile_id  uuid references public.profiles (id) on delete cascade,
  anon_key    text check (anon_key is null or char_length(anon_key) between 8 and 128),
  created_at  timestamptz not null default now(),
  constraint news_likes_who check (num_nonnulls(profile_id, anon_key) >= 1),
  -- NULLs are distinct, so these behave like "one per profile" / "one per device";
  -- plain (non-partial) constraints so ON CONFLICT (news_id, profile_id) works.
  constraint news_likes_one_per_profile unique (news_id, profile_id),
  constraint news_likes_one_per_device  unique (news_id, anon_key)
);
comment on table public.news_likes is 'Likes on news. Insert only from server routes (service role).';
create index news_likes_profile_idx on public.news_likes (profile_id) where profile_id is not null;

-- ---------------------------------------------------------------------
-- comments (replies are one level deep — enforced by trigger in 0002)
-- ---------------------------------------------------------------------
create table public.comments (
  id            uuid primary key default gen_random_uuid(),
  news_id       text not null references public.news (id) on delete cascade on update cascade,
  parent_id     uuid references public.comments (id) on delete cascade,
  profile_id    uuid references public.profiles (id) on delete set null,
  anon_name     text check (anon_name is null or char_length(anon_name) between 1 and 32),
  body          text not null check (char_length(btrim(body)) between 1 and 2000),
  status        text not null default 'visible' check (status in ('visible', 'hidden', 'deleted')),
  ip_hash       text,                                   -- salted hash, rate limiting only (never exposed)
  report_count  integer not null default 0 check (report_count >= 0),   -- unresolved reports (trigger)
  good_count    integer not null default 0 check (good_count >= 0),     -- comment_votes (trigger)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint comments_not_self_parent check (parent_id is null or parent_id <> id)
);
comment on table public.comments is 'Comments on news. Inserted only by server routes (service role) after Turnstile + rate limit.';
comment on column public.comments.ip_hash is 'Salted IP hash (IP_HASH_SALT). Not readable by anon/authenticated.';
create index comments_news_idx on public.comments (news_id, status, created_at);
create index comments_parent_idx on public.comments (parent_id) where parent_id is not null;
create index comments_profile_idx on public.comments (profile_id) where profile_id is not null;
create index comments_ip_hash_idx on public.comments (ip_hash, created_at) where ip_hash is not null;

-- ---------------------------------------------------------------------
-- comment_votes ("グッド"): one per profile or per device key
-- ---------------------------------------------------------------------
create table public.comment_votes (
  id          bigint generated always as identity primary key,
  comment_id  uuid not null references public.comments (id) on delete cascade,
  profile_id  uuid references public.profiles (id) on delete cascade,
  anon_key    text check (anon_key is null or char_length(anon_key) between 8 and 128),
  created_at  timestamptz not null default now(),
  constraint comment_votes_who check (num_nonnulls(profile_id, anon_key) >= 1),
  constraint comment_votes_one_per_profile unique (comment_id, profile_id),
  constraint comment_votes_one_per_device  unique (comment_id, anon_key)
);
comment on table public.comment_votes is 'Good votes on comments. Insert only from server routes.';
create index comment_votes_profile_idx on public.comment_votes (profile_id) where profile_id is not null;

-- ---------------------------------------------------------------------
-- reports: 3 unresolved reports → comment hidden (trigger in 0002)
-- ---------------------------------------------------------------------
create table public.reports (
  id           bigint generated always as identity primary key,
  comment_id   uuid not null references public.comments (id) on delete cascade,
  reason       text check (reason is null or char_length(reason) <= 500),
  profile_id   uuid references public.profiles (id) on delete set null,
  anon_key     text check (anon_key is null or char_length(anon_key) between 8 and 128),
  created_at   timestamptz not null default now(),
  resolved     boolean not null default false,
  resolved_at  timestamptz,
  resolved_by  uuid references public.profiles (id) on delete set null,
  constraint reports_who check (num_nonnulls(profile_id, anon_key) >= 1),
  constraint reports_one_per_profile unique (comment_id, profile_id),
  constraint reports_one_per_device  unique (comment_id, anon_key)
);
comment on table public.reports is 'Comment reports. Insert only from server routes; admins resolve them.';
create index reports_open_idx on public.reports (comment_id) where not resolved;

-- ---------------------------------------------------------------------
-- Match data (filled by ingest/ with the service role)
-- ---------------------------------------------------------------------
create table public.tournaments (
  id          bigint generated always as identity primary key,
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]*$'),
  name        text not null,
  region      text,
  tier        text,
  start_date  date,
  end_date    date,
  status      text not null default 'upcoming' check (status in ('upcoming', 'live', 'finished')),
  source      text,                           -- 'vlr' | 'liquipedia' | 'manual'
  source_id   text,
  bracket     jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint tournaments_dates check (end_date is null or start_date is null or end_date >= start_date),
  constraint tournaments_source_unique unique (source, source_id)
);
comment on table public.tournaments is 'Tournaments (VLR.gg / Liquipedia ingest). bracket = raw bracket structure for rendering.';

create table public.matches (
  id             bigint generated always as identity primary key,
  tournament_id  bigint references public.tournaments (id) on delete cascade,
  round_label    text,
  bracket_side   text check (bracket_side is null or bracket_side in ('upper', 'lower', 'final')),
  best_of        smallint check (best_of is null or best_of in (1, 3, 5)),
  team1_slug     text,       -- no FK: opponents may be teams we do not list
  team2_slug     text,
  team1_name     text,
  team2_name     text,
  score1         smallint check (score1 is null or score1 >= 0),
  score2         smallint check (score2 is null or score2 >= 0),
  status         text not null default 'upcoming' check (status in ('upcoming', 'live', 'finished')),
  start_time     timestamptz,
  stream_urls    jsonb not null default '[]'::jsonb,
  source         text,
  source_id      text,       -- VLR match id
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint matches_source_unique unique (source, source_id)
);
comment on table public.matches is 'Matches. source_id = VLR.gg match id.';
create index matches_tournament_idx on public.matches (tournament_id, start_time);
create index matches_start_idx on public.matches (start_time);
create index matches_team1_idx on public.matches (team1_slug);
create index matches_team2_idx on public.matches (team2_slug);
create index matches_status_idx on public.matches (status) where status <> 'finished';

create table public.match_maps (
  id          bigint generated always as identity primary key,
  match_id    bigint not null references public.matches (id) on delete cascade,
  map_order   smallint not null check (map_order between 1 and 5),
  map_name    text,
  score1      smallint check (score1 is null or score1 >= 0),
  score2      smallint check (score2 is null or score2 >= 0),
  picked_by   text,           -- team slug / 'decider'
  status      text not null default 'upcoming' check (status in ('upcoming', 'live', 'finished')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint match_maps_order_unique unique (match_id, map_order)
);
comment on table public.match_maps is 'Maps inside a match (map_order 1..5).';

create table public.players (
  id          bigint generated always as identity primary key,
  ign         text not null,
  name        text,
  country     text,
  team_slug   text,
  source_id   text unique,    -- VLR player id
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.players is 'Players (VLR.gg ingest).';
create index players_team_idx on public.players (team_slug);
create index players_ign_idx on public.players (lower(ign));

create table public.player_map_stats (
  id            bigint generated always as identity primary key,
  match_map_id  bigint not null references public.match_maps (id) on delete cascade,
  player_id     bigint not null references public.players (id) on delete cascade,
  team_slug     text,
  agent         text,
  rating        numeric(4,2),
  acs           smallint,
  kills         smallint check (kills is null or kills >= 0),
  deaths        smallint check (deaths is null or deaths >= 0),
  assists       smallint check (assists is null or assists >= 0),
  kd_diff       smallint,
  kast          numeric(5,2),  -- percent
  adr           numeric(6,2),
  hs_pct        numeric(5,2),  -- percent
  first_kills   smallint check (first_kills is null or first_kills >= 0),
  first_deaths  smallint check (first_deaths is null or first_deaths >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint player_map_stats_unique unique (match_map_id, player_id)
);
comment on table public.player_map_stats is 'Per-player per-map scoreboard row.';
create index player_map_stats_player_idx on public.player_map_stats (player_id);

-- ---------------------------------------------------------------------
-- x_posts: cache of data/x-posts.json (fallback text when the X embed fails)
-- ---------------------------------------------------------------------
create table public.x_posts (
  url         text primary key,
  post_id     text,
  account     text,
  name        text,
  posted_on   date,
  text        text,
  fetched_at  date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.x_posts is 'Fallback text for embedded X posts (from data/x-posts.json / scripts/fetch-x.mjs).';

-- ---------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['teams','profiles','tournaments','matches',
                           'match_maps','players','player_map_stats','x_posts']
  loop
    execute format(
      'create trigger %I before update on public.%I
         for each row execute function public.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;
end;
$$;

create trigger news_set_updated_at before update on public.news
  for each row execute function public.set_updated_at('like_count');
create trigger comments_set_updated_at before update on public.comments
  for each row execute function public.set_updated_at('good_count', 'report_count');

-- ===== migrations/0002_functions_triggers.sql =====
-- =====================================================================
-- 0002_functions_triggers.sql — helpers, profile sync, comment rules,
-- counters, auto-hide on reports.
-- All trigger functions that touch other tables are SECURITY DEFINER with an
-- empty search_path, so they work regardless of the caller's RLS view.
-- =====================================================================

-- ---------------------------------------------------------------------
-- is_admin(): true when the current JWT user has profiles.role = 'admin'
-- SECURITY DEFINER so it can read profiles without recursing into RLS.
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;
comment on function public.is_admin() is 'True when auth.uid() has profiles.role = admin. Used by RLS policies.';
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- Profiles from Discord metadata (auth.users.raw_user_meta_data)
--   provider_id            → discord_id
--   custom_claims.global_name / full_name / name → display_name
--   avatar_url             → avatar_url
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, discord_id, display_name, avatar_url)
  values (
    new.id,
    nullif(coalesce(meta ->> 'provider_id', meta ->> 'sub'), ''),
    left(coalesce(
      nullif(meta -> 'custom_claims' ->> 'global_name', ''),
      nullif(meta ->> 'full_name', ''),
      nullif(meta ->> 'name', ''),
      nullif(meta ->> 'user_name', '')
    ), 64),
    left(nullif(meta ->> 'avatar_url', ''), 500)
  )
  on conflict do nothing;   -- never block a sign-up
  return new;
end;
$$;

create or replace function public.handle_user_meta_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  -- Keep Discord id / avatar fresh; display_name is user-editable so it is left alone.
  update public.profiles p
     set discord_id = coalesce(nullif(coalesce(meta ->> 'provider_id', meta ->> 'sub'), ''), p.discord_id),
         avatar_url = coalesce(left(nullif(meta ->> 'avatar_url', ''), 500), p.avatar_url)
   where p.id = new.id;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.handle_user_meta_update() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists on_auth_user_meta_updated on auth.users;
create trigger on_auth_user_meta_updated
  after update of raw_user_meta_data on auth.users
  for each row
  when (old.raw_user_meta_data is distinct from new.raw_user_meta_data)
  execute function public.handle_user_meta_update();

-- Users may edit their own profile, but not role / discord_id / id.
-- (Admins and the service role / SQL editor may.)
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.role is distinct from old.role
      or new.discord_id is distinct from old.discord_id
      or new.id is distinct from old.id)
     and current_user in ('anon', 'authenticated')
     and not public.is_admin() then
    raise exception 'only admins can change role / discord_id'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- ---------------------------------------------------------------------
-- Comments: replies are one level deep and stay on the same article
-- ---------------------------------------------------------------------
create or replace function public.enforce_comment_reply_depth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
begin
  if new.parent_id is null then
    return new;
  end if;

  select c.parent_id, c.news_id into p
    from public.comments c where c.id = new.parent_id;

  if not found then
    raise exception 'parent comment % does not exist', new.parent_id
      using errcode = '23503';
  end if;
  if p.parent_id is not null then
    raise exception 'replies can only be one level deep (parent is itself a reply)'
      using errcode = '23514';
  end if;
  if p.news_id <> new.news_id then
    raise exception 'reply must belong to the same news article as its parent'
      using errcode = '23514';
  end if;
  -- A comment that already has replies cannot itself become a reply.
  if tg_op = 'UPDATE' and exists (select 1 from public.comments c where c.parent_id = new.id) then
    raise exception 'a comment with replies cannot become a reply'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger comments_reply_depth
  before insert or update of parent_id, news_id on public.comments
  for each row execute function public.enforce_comment_reply_depth();

-- ---------------------------------------------------------------------
-- Counters
-- ---------------------------------------------------------------------
create or replace function public.bump_news_like_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.news set like_count = like_count + 1 where id = new.news_id;
  elsif tg_op = 'DELETE' then
    update public.news set like_count = greatest(like_count - 1, 0) where id = old.news_id;
  end if;
  return null;
end;
$$;

create trigger news_likes_count
  after insert or delete on public.news_likes
  for each row execute function public.bump_news_like_count();

create or replace function public.bump_comment_good_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.comments set good_count = good_count + 1 where id = new.comment_id;
  elsif tg_op = 'DELETE' then
    update public.comments set good_count = greatest(good_count - 1, 0) where id = old.comment_id;
  end if;
  return null;
end;
$$;

create trigger comment_votes_count
  after insert or delete on public.comment_votes
  for each row execute function public.bump_comment_good_count();

-- ---------------------------------------------------------------------
-- Reports: report_count = unresolved reports; at 3 a visible comment is hidden.
-- ---------------------------------------------------------------------
create or replace function public.refresh_comment_reports(p_comment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  open_reports integer;
begin
  select count(*) into open_reports
    from public.reports r
   where r.comment_id = p_comment_id and not r.resolved;

  update public.comments c
     set report_count = open_reports,
         status = case when c.status = 'visible' and open_reports >= 3 then 'hidden' else c.status end
   where c.id = p_comment_id
     and (c.report_count is distinct from open_reports
          or (c.status = 'visible' and open_reports >= 3));
end;
$$;
revoke all on function public.refresh_comment_reports(uuid) from public, anon, authenticated;

create or replace function public.on_report_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.refresh_comment_reports(new.comment_id);
  end if;
  if tg_op in ('UPDATE', 'DELETE') and (tg_op = 'DELETE' or old.comment_id <> new.comment_id) then
    perform public.refresh_comment_reports(old.comment_id);
  end if;
  return null;
end;
$$;

create trigger reports_refresh_comment
  after insert or update or delete on public.reports
  for each row execute function public.on_report_change();

-- Stamp resolved_at / resolved_by when a report is resolved.
create or replace function public.stamp_report_resolution()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.resolved and not old.resolved then
    new.resolved_at := coalesce(new.resolved_at, now());
    new.resolved_by := coalesce(new.resolved_by, auth.uid());
  elsif not new.resolved then
    new.resolved_at := null;
    new.resolved_by := null;
  end if;
  return new;
end;
$$;

create trigger reports_stamp_resolution
  before update of resolved on public.reports
  for each row execute function public.stamp_report_resolution();

-- When an admin restores a hidden comment (hidden → visible), its open
-- reports are resolved so it is not immediately re-hidden by the next report.
create or replace function public.on_comment_restored()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.reports
     set resolved = true
   where comment_id = new.id and not resolved;
  return null;
end;
$$;

create trigger comments_restored
  after update of status on public.comments
  for each row
  when (old.status = 'hidden' and new.status = 'visible')
  execute function public.on_comment_restored();

-- ===== migrations/0003_rls.sql =====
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

-- ===== migrations/0004_storage.sql =====
-- =====================================================================
-- 0004_storage.sql — Storage bucket for news images.
--   news-images: public read (public bucket + select policy), admin write.
--   The service role bypasses these policies.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('news-images', 'news-images', true, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "news-images public read"  on storage.objects;
drop policy if exists "news-images admin insert" on storage.objects;
drop policy if exists "news-images admin update" on storage.objects;
drop policy if exists "news-images admin delete" on storage.objects;

create policy "news-images public read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'news-images');

create policy "news-images admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'news-images' and public.is_admin());

create policy "news-images admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'news-images' and public.is_admin())
  with check (bucket_id = 'news-images' and public.is_admin());

create policy "news-images admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'news-images' and public.is_admin());

-- ===== migrations/0005_moderation.sql =====
-- =====================================================================
-- 0005_moderation.sql — temporary comment blocks by hashed IP (admin page).
-- Run after 0001-0004. Same content as supabase/setup-0005.sql (for the SQL Editor).
--
--   comment_blocks: "this ip_hash may not comment until expires_at".
--   Written by the Next.js admin page with the service role; RLS: admins only
--   (anon has no access at all). Expired rows are deleted by the nightly cron
--   (/api/cron/cleanup), which also nulls comments.ip_hash older than 30 days.
-- =====================================================================

create table if not exists public.comment_blocks (
  id          bigint generated always as identity primary key,
  ip_hash     text not null check (char_length(ip_hash) between 16 and 128),
  reason      text check (reason is null or char_length(reason) <= 200),
  expires_at  timestamptz not null,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint comment_blocks_future check (expires_at > created_at)
);
comment on table public.comment_blocks is 'Temporary comment bans by salted IP hash (admin moderation). Never readable by anon.';
create index if not exists comment_blocks_lookup_idx on public.comment_blocks (ip_hash, expires_at);

alter table public.comment_blocks enable row level security;

drop policy if exists comment_blocks_admin_read   on public.comment_blocks;
drop policy if exists comment_blocks_admin_insert on public.comment_blocks;
drop policy if exists comment_blocks_admin_update on public.comment_blocks;
drop policy if exists comment_blocks_admin_delete on public.comment_blocks;
create policy comment_blocks_admin_read on public.comment_blocks
  for select to authenticated using (public.is_admin());
create policy comment_blocks_admin_insert on public.comment_blocks
  for insert to authenticated with check (public.is_admin());
create policy comment_blocks_admin_update on public.comment_blocks
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy comment_blocks_admin_delete on public.comment_blocks
  for delete to authenticated using (public.is_admin());

revoke all on public.comment_blocks from anon;
revoke truncate, references, trigger on public.comment_blocks from authenticated;
grant all on public.comment_blocks to service_role;

-- ===== migrations/0006_grants.sql =====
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

-- ===== migrations/0007_live.sql =====
-- =====================================================================
-- 0007_live.sql — Phase P3 LIVE: brackets, routing, streams, player profile.
--
-- * tournaments: Japanese name, stage list, default streams, display order, featured flag, location
-- * matches: stage, match number, bracket position (round / slot), winner / loser routing to the next
--   match slots, VOD URLs, "time TBD" flag, short note
-- * players: photo path, role;  new table player_teams (team history)
-- * explicit GRANTs (new Supabase projects do not auto-grant, see 0006) + RLS (admins write)
-- * Realtime: matches and match_maps join the supabase_realtime publication (skipped if missing)
--
-- Safe to run more than once (setup-0007.sql is the same file for the SQL Editor).
-- Requires 0001–0006.
-- =====================================================================

-- ---------------------------------------------------------------------
-- tournaments
-- ---------------------------------------------------------------------
alter table public.tournaments
  add column if not exists name_ja        text,
  add column if not exists short_name     text,
  add column if not exists location       text,
  add column if not exists summary        text,
  add column if not exists stages         jsonb   not null default '[]'::jsonb,  -- [{key, label, format}]
  add column if not exists stream_urls    jsonb   not null default '[]'::jsonb,  -- default streams for its matches
  add column if not exists display_order  integer not null default 0,
  add column if not exists is_featured    boolean not null default false;

comment on column public.tournaments.stages is
  'Stage list in display order: [{"key":"playoffs","label":"Playoffs","format":"double_elim"|"single_elim"|"group"|"swiss"|"list"}]. matches.stage refers to key.';
comment on column public.tournaments.stream_urls is
  'Default streams [{"name","platform","url"}] used for matches whose own stream_urls is empty.';

do $$
begin
  alter table public.tournaments add constraint tournaments_stages_array check (jsonb_typeof(stages) = 'array');
exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.tournaments add constraint tournaments_streams_array check (jsonb_typeof(stream_urls) = 'array');
exception when duplicate_object then null;
end $$;

create index if not exists tournaments_featured_idx on public.tournaments (is_featured, display_order);

-- ---------------------------------------------------------------------
-- matches
-- ---------------------------------------------------------------------
alter table public.matches
  add column if not exists stage                 text,      -- tournaments.stages[].key
  add column if not exists match_number          smallint,  -- "Match 11" as printed by the organiser
  add column if not exists bracket_round         smallint,  -- column inside its side (1 = first round)
  add column if not exists bracket_slot          smallint,  -- position inside the round (1 = top)
  add column if not exists next_match_id         bigint references public.matches (id) on delete set null,
  add column if not exists next_match_slot       smallint,  -- 1 = team1, 2 = team2 of next_match_id
  add column if not exists loser_next_match_id   bigint references public.matches (id) on delete set null,
  add column if not exists loser_next_match_slot smallint,
  add column if not exists vod_urls              jsonb   not null default '[]'::jsonb,
  add column if not exists time_tbd              boolean not null default false,  -- only the date is known
  add column if not exists note                  text;

comment on column public.matches.next_match_id is 'Winner goes to this match (slot next_match_slot: 1 = team1, 2 = team2).';
comment on column public.matches.loser_next_match_id is 'Loser goes to this match (double elimination).';
comment on column public.matches.time_tbd is 'true = start_time holds the date only (show 「時間未定」).';

do $$
begin
  alter table public.matches add constraint matches_next_slot check (
    -- a deleted next match leaves a harmless slot behind (on delete set null only clears the id)
    (next_match_id is null or next_match_slot is not null) and (next_match_slot is null or next_match_slot in (1, 2)));
exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.matches add constraint matches_loser_next_slot check (
    (loser_next_match_id is null or loser_next_match_slot is not null) and (loser_next_match_slot is null or loser_next_match_slot in (1, 2)));
exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.matches add constraint matches_next_not_self check (
    coalesce(next_match_id <> id, true) and coalesce(loser_next_match_id <> id, true));
exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.matches add constraint matches_bracket_pos check (
    (bracket_round is null or bracket_round between 1 and 20) and (bracket_slot is null or bracket_slot between 1 and 64)
    and (match_number is null or match_number > 0));
exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.matches add constraint matches_vods_array check (jsonb_typeof(vod_urls) = 'array');
exception when duplicate_object then null;
end $$;
do $$
begin
  alter table public.matches add constraint matches_streams_array check (jsonb_typeof(stream_urls) = 'array');
exception when duplicate_object then null;
end $$;

create index if not exists matches_next_idx       on public.matches (next_match_id);
create index if not exists matches_loser_next_idx on public.matches (loser_next_match_id);

-- ---------------------------------------------------------------------
-- players (+ team history)
-- ---------------------------------------------------------------------
alter table public.players
  add column if not exists photo_path text,   -- assets/… (public/) or a Storage object path
  add column if not exists role       text;   -- Duelist / Initiator / Controller / Sentinel / Flex / IGL …

create table if not exists public.player_teams (
  id          bigint generated always as identity primary key,
  player_id   bigint not null references public.players (id) on delete cascade,
  team_slug   text,      -- no FK: teams we do not list are free text in team_name
  team_name   text,
  joined_on   date,
  left_on     date,
  role        text,
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint player_teams_team check (team_slug is not null or team_name is not null),
  constraint player_teams_dates check (left_on is null or joined_on is null or left_on >= joined_on)
);
comment on table public.player_teams is 'Team history of a player (manual entry). Current team = players.team_slug.';
create index if not exists player_teams_player_idx on public.player_teams (player_id, joined_on);

drop trigger if exists player_teams_set_updated_at on public.player_teams;
create trigger player_teams_set_updated_at before update on public.player_teams
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- RLS: anyone reads, admins write (same as the other match tables in 0003)
-- ---------------------------------------------------------------------
alter table public.player_teams enable row level security;

drop policy if exists player_teams_public_read  on public.player_teams;
drop policy if exists player_teams_admin_insert on public.player_teams;
drop policy if exists player_teams_admin_update on public.player_teams;
drop policy if exists player_teams_admin_delete on public.player_teams;
create policy player_teams_public_read  on public.player_teams for select to anon, authenticated using (true);
create policy player_teams_admin_insert on public.player_teams for insert to authenticated with check (public.is_admin());
create policy player_teams_admin_update on public.player_teams for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy player_teams_admin_delete on public.player_teams for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- Grants (explicit: new projects grant nothing by default — see 0006)
-- ---------------------------------------------------------------------
grant select on public.tournaments, public.matches, public.match_maps, public.players,
  public.player_map_stats, public.player_teams to anon, authenticated;
grant insert, update, delete on public.tournaments, public.matches, public.match_maps, public.players,
  public.player_map_stats, public.player_teams to authenticated;            -- RLS: admins only
grant all on public.player_teams to service_role;
grant usage, select on sequence public.player_teams_id_seq to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Realtime: the LIVE page listens to changes on matches / match_maps (public data only).
-- Skipped when the publication does not exist (local PostgreSQL) or already publishes all tables.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'publication supabase_realtime not found: Realtime not enabled (polling still works)';
    return;
  end if;
  if (select puballtables from pg_publication where pubname = 'supabase_realtime') then
    return;
  end if;
  foreach t in array array['matches', 'match_maps'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ===== migrations/0008_match_details.sql =====

-- =====================================================================
-- 0008_match_details.sql — post-match details: round history, per-side player stats, per-map VOD.
--
-- * match_maps.rounds      jsonb array, one item per round in order:
--                          {"w":1|2, "side":"atk"|"def"|null, "how":"elim"|"boom"|"defuse"|"time"|null, "est":true?}
--                          w = winner (1 = team1 of the match), side = the winner's side,
--                          est = filled in from the final score (not in the source)
-- * match_maps.vod_url     archive link that starts at this map
-- * match_maps.detail_note short note about the data (e.g. a round missing at the source)
-- * player_map_stats.sides {"atk":{"k":8,"d":8,"a":1},"def":{"k":18,"d":20,"a":2}}
-- * matches.stats_source   where the stats / rounds came from (shown as 出典)
--
-- Written after the match by scripts/import-negitaku.ts (not live). Safe to run more than once.
-- Requires 0001–0007. Existing grants / RLS cover the new columns.
-- =====================================================================

alter table public.match_maps
  add column if not exists rounds      jsonb not null default '[]'::jsonb,
  add column if not exists vod_url     text,
  add column if not exists detail_note text;

do $$ begin
  alter table public.match_maps add constraint match_maps_rounds_array check (jsonb_typeof(rounds) = 'array');
exception when duplicate_object then null;
end $$;

alter table public.player_map_stats
  add column if not exists sides jsonb;

do $$ begin
  alter table public.player_map_stats add constraint player_map_stats_sides_object check (sides is null or jsonb_typeof(sides) = 'object');
exception when duplicate_object then null;
end $$;

alter table public.matches
  add column if not exists stats_source text;

comment on column public.match_maps.rounds is 'Round history [{w,side,how,est?}] (w: 1 = team1). See 0008.';
comment on column public.player_map_stats.sides is 'K/D/A per side {atk:{k,d,a}, def:{k,d,a}}. See 0008.';
comment on column public.matches.stats_source is 'Source of the post-match stats / rounds (出典).';

-- PostgREST: pick up the new columns now
notify pgrst, 'reload schema';

-- ===== migrations/0009_community.sql =====
-- =====================================================================
-- 0009_community.sql — community stats from the Discord bot (levels / XP, DP, achievements, predictions).
--
-- * community_guilds      one row per Discord server the bot syncs (name, icon, last sync)
-- * community_members     one row per (guild_id, discord_id), written ONLY by the site's server
--                         (POST /api/v1/community/snapshot, service role). Members missing from the latest
--                         snapshot of a guild are deleted by that endpoint.
-- * profiles.show_in_ranking  the 「ランキングに表示する」 switch on /me (default on)
-- * community_ranking     PUBLIC view: only members who logged in to VCT FAN with Discord
--                         (profiles.discord_id matches) and keep show_in_ranking on. No discord_id, no
--                         achievement list. Everyone else in the server is never readable by anon.
--
-- Privacy: anon cannot read community_members at all; a signed-in user can read only their own row
-- (RLS, for /me). Safe to run more than once. Requires 0001–0006.
-- =====================================================================

alter table public.profiles
  add column if not exists show_in_ranking boolean not null default true;
comment on column public.profiles.show_in_ranking is 'Show me on the public community ranking (/community). Switch on /me.';

create table if not exists public.community_guilds (
  guild_id      text primary key check (guild_id ~ '^[0-9]{5,25}$'),
  name          text not null check (char_length(name) between 1 and 100),
  icon_url      text check (icon_url is null or char_length(icon_url) <= 500),
  member_count  integer not null default 0 check (member_count >= 0),
  generated_at  timestamptz,
  synced_at     timestamptz not null default now()
);
comment on table public.community_guilds is 'Discord servers synced by the community bot (POST /api/v1/community/snapshot).';

create table if not exists public.community_members (
  guild_id            text not null references public.community_guilds (guild_id) on delete cascade,
  discord_id          text not null check (discord_id ~ '^[0-9]{5,25}$'),
  name                text not null check (char_length(name) between 1 and 100),
  avatar_url          text check (avatar_url is null or char_length(avatar_url) <= 500),
  level               integer not null default 0 check (level >= 0),
  xp                  bigint  not null default 0 check (xp >= 0),
  xp_in_level         bigint  not null default 0 check (xp_in_level >= 0),
  xp_needed           bigint  not null default 0 check (xp_needed >= 0),
  dp                  bigint  not null default 0,
  messages            bigint  not null default 0 check (messages >= 0),
  vc_seconds          bigint  not null default 0 check (vc_seconds >= 0),
  daily_streak        integer not null default 0 check (daily_streak >= 0),
  title               text check (title is null or char_length(title) <= 64),
  achievements        jsonb   not null default '[]'::jsonb check (jsonb_typeof(achievements) = 'array'),
  pred_total          integer not null default 0 check (pred_total >= 0),
  pred_correct        integer not null default 0 check (pred_correct >= 0 and pred_correct <= pred_total),
  pred_current_streak integer not null default 0 check (pred_current_streak >= 0),
  pred_best_streak    integer not null default 0 check (pred_best_streak >= 0),
  pred_profit         bigint  not null default 0,
  synced_at           timestamptz not null default now(),
  primary key (guild_id, discord_id)
);
comment on table public.community_members is 'Per-member stats from the community bot. Private: see the community_ranking view.';
create index if not exists community_members_discord_idx on public.community_members (discord_id);
create index if not exists community_members_synced_idx on public.community_members (guild_id, synced_at);

-- ---------------------------------------------------------------------
-- RLS: guilds are public; members readable only by the member themself. Writes: service role only
-- (no insert / update / delete policies, and no write grants below).
-- ---------------------------------------------------------------------
alter table public.community_guilds  enable row level security;
alter table public.community_members enable row level security;

drop policy if exists community_guilds_public_read on public.community_guilds;
create policy community_guilds_public_read on public.community_guilds
  for select to anon, authenticated using (true);

drop policy if exists community_members_self_read on public.community_members;
create policy community_members_self_read on public.community_members
  for select to authenticated
  using (discord_id = (select p.discord_id from public.profiles p where p.id = auth.uid()));

-- ---------------------------------------------------------------------
-- Public ranking view. Runs with the owner's rights on purpose (like public_profiles): it is the only
-- public window onto community_members and filters to opted-in site users itself.
-- ---------------------------------------------------------------------
drop view if exists public.community_ranking;
create view public.community_ranking as
  select m.guild_id, p.id as profile_id, m.name, m.avatar_url,
         m.level, m.xp, m.xp_in_level, m.xp_needed, m.dp, m.messages, m.vc_seconds, m.daily_streak, m.title,
         jsonb_array_length(m.achievements) as achievement_count,
         m.pred_total, m.pred_correct, m.pred_current_streak, m.pred_best_streak, m.pred_profit, m.synced_at
    from public.community_members m
    join public.profiles p on p.discord_id = m.discord_id
   where p.show_in_ranking;
comment on view public.community_ranking is 'Public community ranking: only VCT FAN users (Discord login) with show_in_ranking on.';

-- ---------------------------------------------------------------------
-- Grants (same model as 0006: RLS decides rows, these decide tables)
-- ---------------------------------------------------------------------
revoke all on public.community_guilds, public.community_members, public.community_ranking from anon, authenticated;
grant select on public.community_guilds to anon, authenticated;
grant select on public.community_members to authenticated;            -- RLS: own row only
grant select on public.community_ranking to anon, authenticated;
grant all on public.community_guilds, public.community_members, public.community_ranking to service_role;
-- profiles: authenticated already has select / update on the table (0006), which covers show_in_ranking.

-- PostgREST: pick up the new tables / column now
notify pgrst, 'reload schema';

-- ===== migrations/0010_site_settings.sql =====
-- =====================================================================
-- 0010_site_settings.sql — site-wide settings edited on /admin/site (key → JSON value).
--
-- * site_settings   one row per setting. key `home_top` = the home page's first screen (kicker, title,
--                   lead, buttons, top image). The site validates the value (web/lib/site-settings.ts)
--                   and falls back to the built-in content when the row is missing or broken.
--
-- RLS: anyone may read (the home page is public); only admins (is_admin()) write. The Next.js admin page
-- writes with the service role after its own admin check. Safe to run more than once. Requires 0001–0006.
-- =====================================================================

create table if not exists public.site_settings (
  key         text primary key check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  value       jsonb not null check (jsonb_typeof(value) = 'object' and pg_column_size(value) <= 16384),
  updated_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.site_settings is 'Site settings from /admin/site (home_top = the home page''s first screen). Public read, admin write.';

drop trigger if exists site_settings_set_updated_at on public.site_settings;
create trigger site_settings_set_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();

alter table public.site_settings enable row level security;

drop policy if exists site_settings_public_read  on public.site_settings;
drop policy if exists site_settings_admin_insert on public.site_settings;
drop policy if exists site_settings_admin_update on public.site_settings;
drop policy if exists site_settings_admin_delete on public.site_settings;
create policy site_settings_public_read on public.site_settings
  for select to anon, authenticated using (true);
create policy site_settings_admin_insert on public.site_settings
  for insert to authenticated with check (public.is_admin());
create policy site_settings_admin_update on public.site_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy site_settings_admin_delete on public.site_settings
  for delete to authenticated using (public.is_admin());

-- Grants (same model as 0006: RLS decides rows, these decide tables)
revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;   -- RLS: admins only
grant all on public.site_settings to service_role;

-- PostgREST: pick up the new table now
notify pgrst, 'reload schema';
