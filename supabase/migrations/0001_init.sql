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
