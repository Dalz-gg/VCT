-- 0009 だけを当てるためのファイル(0001〜0008 は適用済みの前提)。
-- Supabase ダッシュボード → SQL Editor → New query に全部貼って Run。何度実行しても大丈夫です。
-- Discord BOT のレベル・DP・実績・予想成績(/community のランキングとマイページ)用のテーブルです。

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
