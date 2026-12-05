-- 0007 だけを当てるためのファイル(0001〜0006 は適用済みの前提)。
-- Supabase ダッシュボード → SQL Editor → New query に全部貼って Run。何度実行しても大丈夫です。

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
