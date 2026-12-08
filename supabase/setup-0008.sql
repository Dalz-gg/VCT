-- 0008 だけを当てるためのファイル(0001〜0007 は適用済みの前提)。
-- Supabase ダッシュボード → SQL Editor → New query に全部貼って Run。何度実行しても大丈夫です。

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
