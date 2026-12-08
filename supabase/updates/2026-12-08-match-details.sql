-- 0008 の列追加 + 日本予選 Playoffs 12/1〜12/6 の11試合(ラウンド経緯・選手の K/D/A・攻守別・エージェント・マップごとのVOD)。
-- 出典: Negitaku.org の試合ページ(m01〜m11)。QT DIG∞ 対 SCARZ のマップ3 Corrode は出典の記録が R22 までのため R23 を最終スコアから補完。
-- SQL Editor に全部貼って Run。何度実行しても同じ結果になります。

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

-- ===== data =====
begin;

-- match 1

insert into public.players (ign, country, team_slug, source_id) values
  ('Sayu', 'JP', 'amenochihare', 'nt:sayu'),
  ('yurimu', 'JP', 'amenochihare', 'nt:yurimu'),
  ('kellsea', 'JP', 'amenochihare', 'nt:kellsea'),
  ('ayuta', 'JP', 'amenochihare', 'nt:ayuta'),
  ('yuki', 'JP', 'amenochihare', 'nt:yuki'),
  ('Jremy', 'PH', 'reject', 'nt:jremy'),
  ('BRIAN', 'JP', 'reject', 'nt:brian'),
  ('Pkm', 'KR', 'reject', 'nt:pkm'),
  ('Dep', 'JP', 'reject', 'nt:dep'),
  ('Yoshiii', 'PH', 'reject', 'nt:yoshiii')
on conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"time"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=0xw0Jb5pZP4&t=2836s', detail_note = null
 where match_id = 1 and map_order = 1 and map_name = 'Sunset';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:sayu', 'amenochihare', 'Neon', 16, 17, 6, '{"atk":{"k":5,"d":7,"a":0},"def":{"k":11,"d":10,"a":6}}'),
  ('nt:yurimu', 'amenochihare', 'Omen', 15, 18, 7, '{"atk":{"k":6,"d":7,"a":2},"def":{"k":9,"d":11,"a":5}}'),
  ('nt:kellsea', 'amenochihare', 'Waylay', 14, 12, 4, '{"atk":{"k":3,"d":7,"a":2},"def":{"k":11,"d":5,"a":2}}'),
  ('nt:ayuta', 'amenochihare', 'Fade', 7, 17, 6, '{"atk":{"k":2,"d":7,"a":2},"def":{"k":5,"d":10,"a":4}}'),
  ('nt:yuki', 'amenochihare', 'Cypher', 5, 14, 4, '{"atk":{"k":0,"d":7,"a":1},"def":{"k":5,"d":7,"a":3}}'),
  ('nt:jremy', 'reject', 'Sage', 24, 10, 10, '{"atk":{"k":15,"d":7,"a":6},"def":{"k":9,"d":3,"a":4}}'),
  ('nt:brian', 'reject', 'Sova', 16, 13, 8, '{"atk":{"k":8,"d":8,"a":4},"def":{"k":8,"d":5,"a":4}}'),
  ('nt:pkm', 'reject', 'Neon', 14, 13, 11, '{"atk":{"k":8,"d":10,"a":9},"def":{"k":6,"d":3,"a":2}}'),
  ('nt:dep', 'reject', 'Chamber', 13, 11, 3, '{"atk":{"k":9,"d":8,"a":3},"def":{"k":4,"d":3,"a":0}}'),
  ('nt:yoshiii', 'reject', 'Omen', 11, 10, 8, '{"atk":{"k":3,"d":8,"a":5},"def":{"k":8,"d":2,"a":3}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 1 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=0xw0Jb5pZP4&t=6575s', detail_note = null
 where match_id = 1 and map_order = 2 and map_name = 'Lotus';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:kellsea', 'amenochihare', 'Chamber', 22, 15, 2, '{"atk":{"k":10,"d":9,"a":0},"def":{"k":12,"d":6,"a":2}}'),
  ('nt:sayu', 'amenochihare', 'Clove', 21, 26, 7, '{"atk":{"k":11,"d":13,"a":3},"def":{"k":10,"d":13,"a":4}}'),
  ('nt:ayuta', 'amenochihare', 'Skye', 15, 18, 9, '{"atk":{"k":7,"d":10,"a":5},"def":{"k":8,"d":8,"a":4}}'),
  ('nt:yuki', 'amenochihare', 'Raze', 14, 19, 6, '{"atk":{"k":11,"d":9,"a":2},"def":{"k":3,"d":10,"a":4}}'),
  ('nt:yurimu', 'amenochihare', 'Omen', 11, 19, 5, '{"atk":{"k":4,"d":11,"a":3},"def":{"k":7,"d":8,"a":2}}'),
  ('nt:jremy', 'reject', 'Hush', 25, 18, 14, '{"atk":{"k":10,"d":9,"a":8},"def":{"k":15,"d":9,"a":6}}'),
  ('nt:yoshiii', 'reject', 'Omen', 24, 15, 15, '{"atk":{"k":13,"d":7,"a":6},"def":{"k":11,"d":8,"a":9}}'),
  ('nt:brian', 'reject', 'Fade', 22, 16, 4, '{"atk":{"k":13,"d":7,"a":2},"def":{"k":9,"d":9,"a":2}}'),
  ('nt:dep', 'reject', 'Chamber', 14, 14, 4, '{"atk":{"k":5,"d":7,"a":3},"def":{"k":9,"d":7,"a":1}}'),
  ('nt:pkm', 'reject', 'Neon', 12, 20, 7, '{"atk":{"k":4,"d":10,"a":2},"def":{"k":8,"d":10,"a":5}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 1 and mm.map_order = 2 and mm.map_name = 'Lotus'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org' where id = 1;

-- match 2

insert into public.players (ign, country, team_slug, source_id) values
  ('popogachi', 'JP', 'detonation-focusme', 'nt:popogachi'),
  ('Minty', 'JP', 'detonation-focusme', 'nt:minty'),
  ('Lakia', 'KR', 'detonation-focusme', 'nt:lakia'),
  ('Suggest', 'KR', 'detonation-focusme', 'nt:suggest'),
  ('gyen', 'JP', 'detonation-focusme', 'nt:gyen'),
  ('Seoldam', 'KR', 'murash-gaming', 'nt:seoldam'),
  ('MrTenzouEz', 'JP', 'murash-gaming', 'nt:mrtenzouez'),
  ('Caedye', 'JP', 'murash-gaming', 'nt:caedye'),
  ('Xdll', 'JP', 'murash-gaming', 'nt:xdll'),
  ('HoneyBunny', 'JP', 'murash-gaming', 'nt:honeybunny')
on conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"time"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=0xw0Jb5pZP4&t=12080s', detail_note = null
 where match_id = 2 and map_order = 1 and map_name = 'Sunset';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:popogachi', 'detonation-focusme', 'Fade', 25, 16, 7, '{"atk":{"k":11,"d":9,"a":3},"def":{"k":14,"d":7,"a":4}}'),
  ('nt:minty', 'detonation-focusme', 'Cypher', 22, 20, 12, '{"atk":{"k":10,"d":10,"a":5},"def":{"k":12,"d":10,"a":7}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 21, 20, 14, '{"atk":{"k":10,"d":10,"a":6},"def":{"k":11,"d":10,"a":8}}'),
  ('nt:suggest', 'detonation-focusme', 'Yoru', 18, 22, 3, '{"atk":{"k":8,"d":12,"a":3},"def":{"k":10,"d":10,"a":0}}'),
  ('nt:gyen', 'detonation-focusme', 'Neon', 12, 22, 8, '{"atk":{"k":7,"d":13,"a":3},"def":{"k":5,"d":9,"a":5}}'),
  ('nt:seoldam', 'murash-gaming', 'Neon', 23, 20, 5, '{"atk":{"k":9,"d":11,"a":1},"def":{"k":14,"d":9,"a":4}}'),
  ('nt:mrtenzouez', 'murash-gaming', 'Fade', 22, 19, 17, '{"atk":{"k":7,"d":11,"a":8},"def":{"k":15,"d":8,"a":9}}'),
  ('nt:caedye', 'murash-gaming', 'Omen', 20, 21, 9, '{"atk":{"k":13,"d":10,"a":4},"def":{"k":7,"d":11,"a":5}}'),
  ('nt:xdll', 'murash-gaming', 'Sage', 18, 20, 6, '{"atk":{"k":8,"d":12,"a":5},"def":{"k":10,"d":8,"a":1}}'),
  ('nt:honeybunny', 'murash-gaming', 'Chamber', 17, 18, 7, '{"atk":{"k":9,"d":8,"a":2},"def":{"k":8,"d":10,"a":5}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 2 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"time"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=0xw0Jb5pZP4&t=16785s', detail_note = null
 where match_id = 2 and map_order = 2 and map_name = 'Abyss';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:minty', 'detonation-focusme', 'Astra', 24, 13, 5, '{"atk":{"k":11,"d":8,"a":2},"def":{"k":13,"d":5,"a":3}}'),
  ('nt:lakia', 'detonation-focusme', 'Harbor', 19, 16, 15, '{"atk":{"k":8,"d":8,"a":5},"def":{"k":11,"d":8,"a":10}}'),
  ('nt:suggest', 'detonation-focusme', 'Yoru', 17, 17, 5, '{"atk":{"k":8,"d":10,"a":3},"def":{"k":9,"d":7,"a":2}}'),
  ('nt:popogachi', 'detonation-focusme', 'Sova', 14, 15, 9, '{"atk":{"k":7,"d":8,"a":4},"def":{"k":7,"d":7,"a":5}}'),
  ('nt:gyen', 'detonation-focusme', 'Waylay', 14, 17, 5, '{"atk":{"k":6,"d":10,"a":2},"def":{"k":8,"d":7,"a":3}}'),
  ('nt:caedye', 'murash-gaming', 'Harbor', 17, 18, 6, '{"atk":{"k":8,"d":10,"a":4},"def":{"k":9,"d":8,"a":2}}'),
  ('nt:honeybunny', 'murash-gaming', 'Waylay', 17, 19, 0, '{"atk":{"k":7,"d":10,"a":0},"def":{"k":10,"d":9,"a":0}}'),
  ('nt:xdll', 'murash-gaming', 'Sova', 16, 16, 5, '{"atk":{"k":7,"d":9,"a":2},"def":{"k":9,"d":7,"a":3}}'),
  ('nt:seoldam', 'murash-gaming', 'Neon', 12, 19, 4, '{"atk":{"k":4,"d":10,"a":1},"def":{"k":8,"d":9,"a":3}}'),
  ('nt:mrtenzouez', 'murash-gaming', 'Omen', 11, 16, 6, '{"atk":{"k":3,"d":9,"a":5},"def":{"k":8,"d":7,"a":1}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 2 and mm.map_order = 2 and mm.map_name = 'Abyss'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=0xw0Jb5pZP4&t=20585s', detail_note = null
 where match_id = 2 and map_order = 3 and map_name = 'Lotus';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:gyen', 'detonation-focusme', 'Hush', 14, 13, 0, '{"atk":{"k":10,"d":4,"a":0},"def":{"k":4,"d":9,"a":0}}'),
  ('nt:minty', 'detonation-focusme', 'Vyse', 11, 14, 1, '{"atk":{"k":2,"d":5,"a":1},"def":{"k":9,"d":9,"a":0}}'),
  ('nt:popogachi', 'detonation-focusme', 'Fade', 10, 14, 5, '{"atk":{"k":3,"d":4,"a":3},"def":{"k":7,"d":10,"a":2}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 8, 14, 10, '{"atk":{"k":7,"d":4,"a":5},"def":{"k":1,"d":10,"a":5}}'),
  ('nt:suggest', 'detonation-focusme', 'Raze', 6, 15, 4, '{"atk":{"k":3,"d":4,"a":1},"def":{"k":3,"d":11,"a":3}}'),
  ('nt:xdll', 'murash-gaming', 'Viper', 18, 10, 5, '{"atk":{"k":14,"d":5,"a":4},"def":{"k":4,"d":5,"a":1}}'),
  ('nt:caedye', 'murash-gaming', 'Omen', 16, 11, 6, '{"atk":{"k":10,"d":6,"a":2},"def":{"k":6,"d":5,"a":4}}'),
  ('nt:honeybunny', 'murash-gaming', 'Chamber', 15, 9, 2, '{"atk":{"k":11,"d":4,"a":1},"def":{"k":4,"d":5,"a":1}}'),
  ('nt:mrtenzouez', 'murash-gaming', 'Skye', 11, 7, 11, '{"atk":{"k":8,"d":3,"a":7},"def":{"k":3,"d":4,"a":4}}'),
  ('nt:seoldam', 'murash-gaming', 'Neon', 10, 12, 7, '{"atk":{"k":6,"d":6,"a":6},"def":{"k":4,"d":6,"a":1}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 2 and mm.map_order = 3 and mm.map_name = 'Lotus'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org' where id = 2;

-- match 3

insert into public.players (ign, country, team_slug, source_id) values
  ('Meteor', 'KR', 'qt-dig', 'nt:meteor'),
  ('TenTen', 'KR', 'qt-dig', 'nt:tenten'),
  ('Yuran', 'JP', 'qt-dig', 'nt:yuran'),
  ('misaya', 'JP', 'qt-dig', 'nt:misaya'),
  ('Kippei', 'JP', 'qt-dig', 'nt:kippei'),
  ('Medusa', 'KR', 'lft', 'nt:medusa'),
  ('fukukeN', 'JP', 'lft', 'nt:fukuken'),
  ('TENNN', 'JP', 'lft', 'nt:tennn'),
  ('winnable', 'JP', 'lft', 'nt:winnable'),
  ('Anthem', 'JP', 'lft', 'nt:anthem')
on conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=fOsiZuwRGi4&t=2687s', detail_note = null
 where match_id = 3 and map_order = 1 and map_name = 'Haven';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:meteor', 'qt-dig', 'Phoenix', 17, 18, 8, '{"atk":{"k":7,"d":8,"a":6},"def":{"k":10,"d":10,"a":2}}'),
  ('nt:tenten', 'qt-dig', 'Neon', 15, 16, 9, '{"atk":{"k":7,"d":8,"a":4},"def":{"k":8,"d":8,"a":5}}'),
  ('nt:yuran', 'qt-dig', 'Cypher', 13, 18, 4, '{"atk":{"k":9,"d":9,"a":1},"def":{"k":4,"d":9,"a":3}}'),
  ('nt:misaya', 'qt-dig', 'Sova', 13, 21, 7, '{"atk":{"k":4,"d":9,"a":5},"def":{"k":9,"d":12,"a":2}}'),
  ('nt:kippei', 'qt-dig', 'Omen', 11, 17, 13, '{"atk":{"k":1,"d":7,"a":7},"def":{"k":10,"d":10,"a":6}}'),
  ('nt:medusa', 'lft', 'Cypher', 26, 11, 3, '{"atk":{"k":13,"d":7,"a":0},"def":{"k":13,"d":4,"a":3}}'),
  ('nt:fukuken', 'lft', 'Omen', 23, 13, 13, '{"atk":{"k":16,"d":7,"a":5},"def":{"k":7,"d":6,"a":8}}'),
  ('nt:tennn', 'lft', 'Phoenix', 15, 15, 5, '{"atk":{"k":7,"d":9,"a":4},"def":{"k":8,"d":6,"a":1}}'),
  ('nt:winnable', 'lft', 'Neon', 15, 18, 10, '{"atk":{"k":8,"d":10,"a":7},"def":{"k":7,"d":8,"a":3}}'),
  ('nt:anthem', 'lft', 'Sova', 11, 12, 13, '{"atk":{"k":5,"d":8,"a":7},"def":{"k":6,"d":4,"a":6}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 3 and mm.map_order = 1 and mm.map_name = 'Haven'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=fOsiZuwRGi4&t=6023s', detail_note = null
 where match_id = 3 and map_order = 2 and map_name = 'Lotus';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:kippei', 'qt-dig', 'Omen', 24, 15, 9, '{"atk":{"k":16,"d":5,"a":5},"def":{"k":8,"d":10,"a":4}}'),
  ('nt:tenten', 'qt-dig', 'Neon', 19, 19, 4, '{"atk":{"k":10,"d":8,"a":2},"def":{"k":9,"d":11,"a":2}}'),
  ('nt:misaya', 'qt-dig', 'Fade', 14, 13, 10, '{"atk":{"k":10,"d":3,"a":5},"def":{"k":4,"d":10,"a":5}}'),
  ('nt:meteor', 'qt-dig', 'Chamber', 14, 18, 1, '{"atk":{"k":8,"d":7,"a":1},"def":{"k":6,"d":11,"a":0}}'),
  ('nt:yuran', 'qt-dig', 'Viper', 14, 20, 5, '{"atk":{"k":8,"d":10,"a":3},"def":{"k":6,"d":10,"a":2}}'),
  ('nt:medusa', 'lft', 'Vyse', 21, 16, 3, '{"atk":{"k":15,"d":5,"a":1},"def":{"k":6,"d":11,"a":2}}'),
  ('nt:winnable', 'lft', 'Neon', 19, 16, 7, '{"atk":{"k":10,"d":6,"a":3},"def":{"k":9,"d":10,"a":4}}'),
  ('nt:tennn', 'lft', 'Hush', 15, 17, 5, '{"atk":{"k":10,"d":8,"a":4},"def":{"k":5,"d":9,"a":1}}'),
  ('nt:anthem', 'lft', 'Fade', 15, 18, 6, '{"atk":{"k":10,"d":7,"a":6},"def":{"k":5,"d":11,"a":0}}'),
  ('nt:fukuken', 'lft', 'Omen', 15, 18, 8, '{"atk":{"k":7,"d":7,"a":4},"def":{"k":8,"d":11,"a":4}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 3 and mm.map_order = 2 and mm.map_name = 'Lotus'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=fOsiZuwRGi4&t=9685s', detail_note = null
 where match_id = 3 and map_order = 3 and map_name = 'Corrode';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:kippei', 'qt-dig', 'Omen', 16, 8, 8, '{"atk":{"k":12,"d":5,"a":7},"def":{"k":4,"d":3,"a":1}}'),
  ('nt:yuran', 'qt-dig', 'Sage', 14, 9, 6, '{"atk":{"k":12,"d":8,"a":4},"def":{"k":2,"d":1,"a":2}}'),
  ('nt:misaya', 'qt-dig', 'Fade', 12, 10, 10, '{"atk":{"k":11,"d":8,"a":8},"def":{"k":1,"d":2,"a":2}}'),
  ('nt:tenten', 'qt-dig', 'Neon', 12, 13, 9, '{"atk":{"k":6,"d":11,"a":8},"def":{"k":6,"d":2,"a":1}}'),
  ('nt:meteor', 'qt-dig', 'Chamber', 10, 9, 3, '{"atk":{"k":8,"d":6,"a":3},"def":{"k":2,"d":3,"a":0}}'),
  ('nt:winnable', 'lft', 'Neon', 13, 13, 7, '{"atk":{"k":2,"d":3,"a":2},"def":{"k":11,"d":10,"a":5}}'),
  ('nt:medusa', 'lft', 'Viper', 10, 11, 1, '{"atk":{"k":3,"d":3,"a":0},"def":{"k":7,"d":8,"a":1}}'),
  ('nt:fukuken', 'lft', 'Omen', 9, 13, 6, '{"atk":{"k":0,"d":3,"a":2},"def":{"k":9,"d":10,"a":4}}'),
  ('nt:anthem', 'lft', 'Fade', 9, 14, 5, '{"atk":{"k":4,"d":3,"a":1},"def":{"k":5,"d":11,"a":4}}'),
  ('nt:tennn', 'lft', 'Yoru', 8, 13, 6, '{"atk":{"k":2,"d":3,"a":3},"def":{"k":6,"d":10,"a":3}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 3 and mm.map_order = 3 and mm.map_name = 'Corrode'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org' where id = 3;

-- match 4

insert into public.players (ign, country, team_slug, source_id) values
  ('muto', 'JP', 'fennel', 'nt:muto'),
  ('Magnyi', 'JP', 'fennel', 'nt:magnyi'),
  ('yutaro', 'JP', 'fennel', 'nt:yutaro'),
  ('JoxJo', 'KR', 'fennel', 'nt:joxjo'),
  ('Hals', 'JP', 'fennel', 'nt:hals'),
  ('YamadaTaroNO1', 'JP', 'scarz', 'nt:yamadatarono1'),
  ('thiefy', 'JP', 'scarz', 'nt:thiefy'),
  ('SacrificE', 'KR', 'scarz', 'nt:sacrifice'),
  ('gray', 'JP', 'scarz', 'nt:gray'),
  ('yamahamu', 'JP', 'scarz', 'nt:yamahamu')
on conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);

update public.match_maps set rounds = '[{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"time"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"time"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"time"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=fOsiZuwRGi4&t=14488s', detail_note = null
 where match_id = 4 and map_order = 1 and map_name = 'Summit';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:muto', 'fennel', 'Fade', 20, 13, 6, '{"atk":{"k":6,"d":7,"a":4},"def":{"k":14,"d":6,"a":2}}'),
  ('nt:magnyi', 'fennel', 'Neon', 20, 17, 3, '{"atk":{"k":14,"d":7,"a":1},"def":{"k":6,"d":10,"a":2}}'),
  ('nt:yutaro', 'fennel', 'Cypher', 18, 13, 3, '{"atk":{"k":7,"d":5,"a":1},"def":{"k":11,"d":8,"a":2}}'),
  ('nt:joxjo', 'fennel', 'Harbor', 13, 16, 12, '{"atk":{"k":7,"d":8,"a":8},"def":{"k":6,"d":8,"a":4}}'),
  ('nt:hals', 'fennel', 'KAY/O', 10, 17, 11, '{"atk":{"k":5,"d":8,"a":5},"def":{"k":5,"d":9,"a":6}}'),
  ('nt:yamadatarono1', 'scarz', 'Chamber', 18, 15, 4, '{"atk":{"k":10,"d":8,"a":2},"def":{"k":8,"d":7,"a":2}}'),
  ('nt:thiefy', 'scarz', 'Fade', 16, 16, 6, '{"atk":{"k":7,"d":8,"a":5},"def":{"k":9,"d":8,"a":1}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 16, 18, 2, '{"atk":{"k":9,"d":10,"a":2},"def":{"k":7,"d":8,"a":0}}'),
  ('nt:gray', 'scarz', 'Harbor', 14, 17, 5, '{"atk":{"k":8,"d":8,"a":4},"def":{"k":6,"d":9,"a":1}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 12, 15, 3, '{"atk":{"k":7,"d":8,"a":3},"def":{"k":5,"d":7,"a":0}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 4 and mm.map_order = 1 and mm.map_name = 'Summit'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=fOsiZuwRGi4&t=18531s', detail_note = null
 where match_id = 4 and map_order = 2 and map_name = 'Abyss';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:yutaro', 'fennel', 'Astra', 19, 13, 7, '{"atk":{"k":8,"d":6,"a":6},"def":{"k":11,"d":7,"a":1}}'),
  ('nt:hals', 'fennel', 'Waylay', 17, 16, 2, '{"atk":{"k":9,"d":10,"a":2},"def":{"k":8,"d":6,"a":0}}'),
  ('nt:magnyi', 'fennel', 'Neon', 15, 21, 5, '{"atk":{"k":9,"d":11,"a":5},"def":{"k":6,"d":10,"a":0}}'),
  ('nt:muto', 'fennel', 'Sova', 13, 18, 8, '{"atk":{"k":6,"d":10,"a":4},"def":{"k":7,"d":8,"a":4}}'),
  ('nt:joxjo', 'fennel', 'Omen', 11, 18, 8, '{"atk":{"k":10,"d":9,"a":3},"def":{"k":1,"d":9,"a":5}}'),
  ('nt:thiefy', 'scarz', 'Sova', 19, 14, 5, '{"atk":{"k":8,"d":6,"a":3},"def":{"k":11,"d":8,"a":2}}'),
  ('nt:yamahamu', 'scarz', 'Yoru', 19, 14, 7, '{"atk":{"k":8,"d":7,"a":3},"def":{"k":11,"d":7,"a":4}}'),
  ('nt:sacrifice', 'scarz', 'Waylay', 17, 15, 2, '{"atk":{"k":10,"d":6,"a":1},"def":{"k":7,"d":9,"a":1}}'),
  ('nt:yamadatarono1', 'scarz', 'Cypher', 15, 16, 4, '{"atk":{"k":5,"d":7,"a":3},"def":{"k":10,"d":9,"a":1}}'),
  ('nt:gray', 'scarz', 'Omen', 12, 16, 12, '{"atk":{"k":5,"d":7,"a":8},"def":{"k":7,"d":9,"a":4}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 4 and mm.map_order = 2 and mm.map_name = 'Abyss'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=fOsiZuwRGi4&t=22015s', detail_note = null
 where match_id = 4 and map_order = 3 and map_name = 'Sunset';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:hals', 'fennel', 'Sage', 22, 14, 5, '{"atk":{"k":16,"d":6,"a":3},"def":{"k":6,"d":8,"a":2}}'),
  ('nt:magnyi', 'fennel', 'Neon', 20, 15, 5, '{"atk":{"k":13,"d":7,"a":2},"def":{"k":7,"d":8,"a":3}}'),
  ('nt:muto', 'fennel', 'Fade', 9, 14, 10, '{"atk":{"k":4,"d":6,"a":6},"def":{"k":5,"d":8,"a":4}}'),
  ('nt:yutaro', 'fennel', 'Cypher', 7, 16, 3, '{"atk":{"k":1,"d":8,"a":1},"def":{"k":6,"d":8,"a":2}}'),
  ('nt:joxjo', 'fennel', 'Omen', 7, 18, 8, '{"atk":{"k":3,"d":7,"a":5},"def":{"k":4,"d":11,"a":3}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 22, 19, 3, '{"atk":{"k":10,"d":9,"a":3},"def":{"k":12,"d":10,"a":0}}'),
  ('nt:thiefy', 'scarz', 'Fade', 18, 11, 9, '{"atk":{"k":11,"d":4,"a":4},"def":{"k":7,"d":7,"a":5}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 16, 10, 7, '{"atk":{"k":11,"d":4,"a":4},"def":{"k":5,"d":6,"a":3}}'),
  ('nt:gray', 'scarz', 'Omen', 13, 12, 4, '{"atk":{"k":6,"d":5,"a":3},"def":{"k":7,"d":7,"a":1}}'),
  ('nt:yamadatarono1', 'scarz', 'Chamber', 8, 13, 1, '{"atk":{"k":5,"d":6,"a":1},"def":{"k":3,"d":7,"a":0}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 4 and mm.map_order = 3 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org' where id = 4;

-- match 5

insert into public.players (ign, country, team_slug, source_id) values
  ('kellsea', 'JP', 'amenochihare', 'nt:kellsea'),
  ('ayuta', 'JP', 'amenochihare', 'nt:ayuta'),
  ('yuki', 'JP', 'amenochihare', 'nt:yuki'),
  ('yurimu', 'JP', 'amenochihare', 'nt:yurimu'),
  ('Sayu', 'JP', 'amenochihare', 'nt:sayu'),
  ('Suggest', 'KR', 'detonation-focusme', 'nt:suggest'),
  ('Minty', 'JP', 'detonation-focusme', 'nt:minty'),
  ('Lakia', 'KR', 'detonation-focusme', 'nt:lakia'),
  ('popogachi', 'JP', 'detonation-focusme', 'nt:popogachi'),
  ('gyen', 'JP', 'detonation-focusme', 'nt:gyen')
on conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=k1BHRwoNn_A&t=3020s', detail_note = null
 where match_id = 5 and map_order = 1 and map_name = 'Sunset';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:kellsea', 'amenochihare', 'Waylay', 11, 15, 1, '{"atk":{"k":9,"d":11,"a":1},"def":{"k":2,"d":4,"a":0}}'),
  ('nt:ayuta', 'amenochihare', 'Fade', 10, 14, 3, '{"atk":{"k":8,"d":10,"a":3},"def":{"k":2,"d":4,"a":0}}'),
  ('nt:yuki', 'amenochihare', 'Cypher', 9, 15, 4, '{"atk":{"k":7,"d":11,"a":3},"def":{"k":2,"d":4,"a":1}}'),
  ('nt:yurimu', 'amenochihare', 'Omen', 6, 13, 6, '{"atk":{"k":2,"d":10,"a":5},"def":{"k":4,"d":3,"a":1}}'),
  ('nt:sayu', 'amenochihare', 'Neon', 5, 14, 6, '{"atk":{"k":4,"d":10,"a":4},"def":{"k":1,"d":4,"a":2}}'),
  ('nt:suggest', 'detonation-focusme', 'Yoru', 16, 8, 2, '{"atk":{"k":5,"d":1,"a":0},"def":{"k":11,"d":7,"a":2}}'),
  ('nt:minty', 'detonation-focusme', 'Cypher', 15, 7, 4, '{"atk":{"k":6,"d":2,"a":0},"def":{"k":9,"d":5,"a":4}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 15, 11, 9, '{"atk":{"k":2,"d":3,"a":1},"def":{"k":13,"d":8,"a":8}}'),
  ('nt:popogachi', 'detonation-focusme', 'Fade', 14, 6, 2, '{"atk":{"k":2,"d":2,"a":0},"def":{"k":12,"d":4,"a":2}}'),
  ('nt:gyen', 'detonation-focusme', 'Neon', 11, 9, 2, '{"atk":{"k":4,"d":3,"a":0},"def":{"k":7,"d":6,"a":2}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 5 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=k1BHRwoNn_A&t=5890s', detail_note = null
 where match_id = 5 and map_order = 2 and map_name = 'Lotus';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:sayu', 'amenochihare', 'Clove', 25, 11, 9, '{"atk":{"k":9,"d":2,"a":6},"def":{"k":16,"d":9,"a":3}}'),
  ('nt:kellsea', 'amenochihare', 'Chamber', 19, 9, 1, '{"atk":{"k":7,"d":4,"a":0},"def":{"k":12,"d":5,"a":1}}'),
  ('nt:yurimu', 'amenochihare', 'Omen', 12, 11, 11, '{"atk":{"k":5,"d":4,"a":4},"def":{"k":7,"d":7,"a":7}}'),
  ('nt:yuki', 'amenochihare', 'Neon', 12, 13, 7, '{"atk":{"k":4,"d":5,"a":2},"def":{"k":8,"d":8,"a":5}}'),
  ('nt:ayuta', 'amenochihare', 'Skye', 10, 9, 9, '{"atk":{"k":3,"d":4,"a":2},"def":{"k":7,"d":5,"a":7}}'),
  ('nt:minty', 'detonation-focusme', 'Vyse', 15, 13, 5, '{"atk":{"k":10,"d":8,"a":2},"def":{"k":5,"d":5,"a":3}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 12, 16, 5, '{"atk":{"k":9,"d":10,"a":1},"def":{"k":3,"d":6,"a":4}}'),
  ('nt:gyen', 'detonation-focusme', 'Hush', 12, 16, 4, '{"atk":{"k":8,"d":11,"a":3},"def":{"k":4,"d":5,"a":1}}'),
  ('nt:popogachi', 'detonation-focusme', 'Fade', 7, 16, 7, '{"atk":{"k":4,"d":10,"a":4},"def":{"k":3,"d":6,"a":3}}'),
  ('nt:suggest', 'detonation-focusme', 'Raze', 7, 17, 3, '{"atk":{"k":3,"d":11,"a":2},"def":{"k":4,"d":6,"a":1}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 5 and mm.map_order = 2 and mm.map_name = 'Lotus'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=k1BHRwoNn_A&t=9570s', detail_note = null
 where match_id = 5 and map_order = 3 and map_name = 'Haven';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:yuki', 'amenochihare', 'Cypher', 13, 15, 1, '{"atk":{"k":9,"d":11,"a":0},"def":{"k":4,"d":4,"a":1}}'),
  ('nt:ayuta', 'amenochihare', 'Sova', 10, 15, 3, '{"atk":{"k":5,"d":12,"a":3},"def":{"k":5,"d":3,"a":0}}'),
  ('nt:yurimu', 'amenochihare', 'Omen', 9, 16, 10, '{"atk":{"k":5,"d":12,"a":5},"def":{"k":4,"d":4,"a":5}}'),
  ('nt:kellsea', 'amenochihare', 'Waylay', 6, 16, 5, '{"atk":{"k":6,"d":12,"a":3},"def":{"k":0,"d":4,"a":2}}'),
  ('nt:sayu', 'amenochihare', 'Neon', 5, 15, 5, '{"atk":{"k":2,"d":11,"a":4},"def":{"k":3,"d":4,"a":1}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 24, 9, 9, '{"atk":{"k":8,"d":2,"a":1},"def":{"k":16,"d":7,"a":8}}'),
  ('nt:gyen', 'detonation-focusme', 'Neon', 17, 10, 3, '{"atk":{"k":4,"d":4,"a":0},"def":{"k":13,"d":6,"a":3}}'),
  ('nt:popogachi', 'detonation-focusme', 'Sova', 16, 8, 9, '{"atk":{"k":6,"d":3,"a":1},"def":{"k":10,"d":5,"a":8}}'),
  ('nt:suggest', 'detonation-focusme', 'Phoenix', 12, 8, 5, '{"atk":{"k":0,"d":4,"a":2},"def":{"k":12,"d":4,"a":3}}'),
  ('nt:minty', 'detonation-focusme', 'Cypher', 8, 8, 7, '{"atk":{"k":1,"d":3,"a":2},"def":{"k":7,"d":5,"a":5}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 5 and mm.map_order = 3 and mm.map_name = 'Haven'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org' where id = 5;

-- match 6

insert into public.players (ign, country, team_slug, source_id) values
  ('fukukeN', 'JP', 'lft', 'nt:fukuken'),
  ('winnable', 'JP', 'lft', 'nt:winnable'),
  ('Medusa', 'KR', 'lft', 'nt:medusa'),
  ('TENNN', 'JP', 'lft', 'nt:tennn'),
  ('Anthem', 'JP', 'lft', 'nt:anthem'),
  ('muto', 'JP', 'fennel', 'nt:muto'),
  ('JoxJo', 'KR', 'fennel', 'nt:joxjo'),
  ('yutaro', 'JP', 'fennel', 'nt:yutaro'),
  ('Hals', 'JP', 'fennel', 'nt:hals'),
  ('Magnyi', 'JP', 'fennel', 'nt:magnyi')
on conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);

update public.match_maps set rounds = '[{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=k1BHRwoNn_A&t=13985s', detail_note = null
 where match_id = 6 and map_order = 1 and map_name = 'Sunset';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:fukuken', 'lft', 'Omen', 26, 13, 8, '{"atk":{"k":15,"d":9,"a":6},"def":{"k":11,"d":4,"a":2}}'),
  ('nt:winnable', 'lft', 'Neon', 16, 15, 5, '{"atk":{"k":11,"d":11,"a":3},"def":{"k":5,"d":4,"a":2}}'),
  ('nt:medusa', 'lft', 'Cypher', 13, 13, 4, '{"atk":{"k":6,"d":8,"a":3},"def":{"k":7,"d":5,"a":1}}'),
  ('nt:tennn', 'lft', 'Phoenix', 13, 17, 7, '{"atk":{"k":10,"d":9,"a":5},"def":{"k":3,"d":8,"a":2}}'),
  ('nt:anthem', 'lft', 'Fade', 12, 16, 10, '{"atk":{"k":7,"d":8,"a":9},"def":{"k":5,"d":8,"a":1}}'),
  ('nt:muto', 'fennel', 'Fade', 23, 14, 3, '{"atk":{"k":8,"d":6,"a":2},"def":{"k":15,"d":8,"a":1}}'),
  ('nt:joxjo', 'fennel', 'Omen', 15, 14, 11, '{"atk":{"k":5,"d":5,"a":6},"def":{"k":10,"d":9,"a":5}}'),
  ('nt:yutaro', 'fennel', 'Cypher', 14, 16, 5, '{"atk":{"k":8,"d":7,"a":3},"def":{"k":6,"d":9,"a":2}}'),
  ('nt:hals', 'fennel', 'Sage', 11, 18, 9, '{"atk":{"k":5,"d":6,"a":2},"def":{"k":6,"d":12,"a":7}}'),
  ('nt:magnyi', 'fennel', 'Neon', 11, 18, 3, '{"atk":{"k":3,"d":7,"a":1},"def":{"k":8,"d":11,"a":2}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 6 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=k1BHRwoNn_A&t=18995s', detail_note = null
 where match_id = 6 and map_order = 2 and map_name = 'Corrode';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:fukuken', 'lft', 'Omen', 16, 14, 3, '{"atk":{"k":6,"d":4,"a":2},"def":{"k":10,"d":10,"a":1}}'),
  ('nt:medusa', 'lft', 'Viper', 15, 14, 6, '{"atk":{"k":8,"d":5,"a":3},"def":{"k":7,"d":9,"a":3}}'),
  ('nt:winnable', 'lft', 'Neon', 12, 17, 5, '{"atk":{"k":7,"d":6,"a":4},"def":{"k":5,"d":11,"a":1}}'),
  ('nt:anthem', 'lft', 'Fade', 11, 14, 2, '{"atk":{"k":2,"d":6,"a":0},"def":{"k":9,"d":8,"a":2}}'),
  ('nt:tennn', 'lft', 'Yoru', 7, 15, 0, '{"atk":{"k":2,"d":7,"a":0},"def":{"k":5,"d":8,"a":0}}'),
  ('nt:yutaro', 'fennel', 'Chamber', 17, 12, 4, '{"atk":{"k":11,"d":6,"a":1},"def":{"k":6,"d":6,"a":3}}'),
  ('nt:magnyi', 'fennel', 'Neon', 17, 13, 1, '{"atk":{"k":8,"d":8,"a":1},"def":{"k":9,"d":5,"a":0}}'),
  ('nt:hals', 'fennel', 'Astra', 15, 10, 7, '{"atk":{"k":13,"d":4,"a":3},"def":{"k":2,"d":6,"a":4}}'),
  ('nt:muto', 'fennel', 'Fade', 13, 12, 10, '{"atk":{"k":8,"d":8,"a":6},"def":{"k":5,"d":4,"a":4}}'),
  ('nt:joxjo', 'fennel', 'Omen', 12, 14, 7, '{"atk":{"k":6,"d":10,"a":4},"def":{"k":6,"d":4,"a":3}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 6 and mm.map_order = 2 and mm.map_name = 'Corrode'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=k1BHRwoNn_A&t=23170s', detail_note = null
 where match_id = 6 and map_order = 3 and map_name = 'Lotus';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:winnable', 'lft', 'Neon', 14, 12, 2, '{"atk":{"k":0,"d":4,"a":0},"def":{"k":14,"d":8,"a":2}}'),
  ('nt:tennn', 'lft', 'Hush', 7, 12, 1, '{"atk":{"k":2,"d":4,"a":0},"def":{"k":5,"d":8,"a":1}}'),
  ('nt:anthem', 'lft', 'Fade', 6, 12, 3, '{"atk":{"k":0,"d":4,"a":0},"def":{"k":6,"d":8,"a":3}}'),
  ('nt:fukuken', 'lft', 'Omen', 6, 12, 1, '{"atk":{"k":3,"d":4,"a":0},"def":{"k":3,"d":8,"a":1}}'),
  ('nt:medusa', 'lft', 'Vyse', 5, 12, 1, '{"atk":{"k":1,"d":4,"a":0},"def":{"k":4,"d":8,"a":1}}'),
  ('nt:hals', 'fennel', 'Viper', 16, 9, 6, '{"atk":{"k":9,"d":8,"a":2},"def":{"k":7,"d":1,"a":4}}'),
  ('nt:yutaro', 'fennel', 'Veto', 13, 6, 5, '{"atk":{"k":10,"d":6,"a":4},"def":{"k":3,"d":0,"a":1}}'),
  ('nt:magnyi', 'fennel', 'Neon', 12, 9, 3, '{"atk":{"k":7,"d":7,"a":3},"def":{"k":5,"d":2,"a":0}}'),
  ('nt:muto', 'fennel', 'Fade', 11, 8, 4, '{"atk":{"k":8,"d":6,"a":3},"def":{"k":3,"d":2,"a":1}}'),
  ('nt:joxjo', 'fennel', 'Omen', 8, 6, 5, '{"atk":{"k":6,"d":5,"a":3},"def":{"k":2,"d":1,"a":2}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 6 and mm.map_order = 3 and mm.map_name = 'Lotus'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org' where id = 6;

-- match 7

insert into public.players (ign, country, team_slug, source_id) values
  ('Jremy', 'PH', 'reject', 'nt:jremy'),
  ('Dep', 'JP', 'reject', 'nt:dep'),
  ('BRIAN', 'JP', 'reject', 'nt:brian'),
  ('Yoshiii', 'PH', 'reject', 'nt:yoshiii'),
  ('Pkm', 'KR', 'reject', 'nt:pkm'),
  ('Seoldam', 'KR', 'murash-gaming', 'nt:seoldam'),
  ('HoneyBunny', 'JP', 'murash-gaming', 'nt:honeybunny'),
  ('Caedye', 'JP', 'murash-gaming', 'nt:caedye'),
  ('MrTenzouEz', 'JP', 'murash-gaming', 'nt:mrtenzouez'),
  ('Xdll', 'JP', 'murash-gaming', 'nt:xdll')
on conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);

update public.match_maps set rounds = '[{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=zqI-Oubc4aM&t=2105s', detail_note = null
 where match_id = 7 and map_order = 1 and map_name = 'Sunset';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:jremy', 'reject', 'Sage', 18, 14, 0, '{"atk":{"k":7,"d":5,"a":0},"def":{"k":11,"d":9,"a":0}}'),
  ('nt:dep', 'reject', 'Chamber', 15, 15, 1, '{"atk":{"k":6,"d":7,"a":0},"def":{"k":9,"d":8,"a":1}}'),
  ('nt:brian', 'reject', 'Sova', 10, 15, 3, '{"atk":{"k":1,"d":5,"a":2},"def":{"k":9,"d":10,"a":1}}'),
  ('nt:yoshiii', 'reject', 'Omen', 10, 16, 6, '{"atk":{"k":3,"d":6,"a":3},"def":{"k":7,"d":10,"a":3}}'),
  ('nt:pkm', 'reject', 'Neon', 7, 18, 3, '{"atk":{"k":6,"d":6,"a":2},"def":{"k":1,"d":12,"a":1}}'),
  ('nt:seoldam', 'murash-gaming', 'Neon', 23, 13, 7, '{"atk":{"k":16,"d":8,"a":3},"def":{"k":7,"d":5,"a":4}}'),
  ('nt:honeybunny', 'murash-gaming', 'Chamber', 21, 11, 2, '{"atk":{"k":13,"d":7,"a":1},"def":{"k":8,"d":4,"a":1}}'),
  ('nt:caedye', 'murash-gaming', 'Omen', 13, 11, 8, '{"atk":{"k":5,"d":7,"a":5},"def":{"k":8,"d":4,"a":3}}'),
  ('nt:mrtenzouez', 'murash-gaming', 'Fade', 12, 11, 5, '{"atk":{"k":9,"d":6,"a":1},"def":{"k":3,"d":5,"a":4}}'),
  ('nt:xdll', 'murash-gaming', 'Sage', 9, 14, 6, '{"atk":{"k":6,"d":9,"a":5},"def":{"k":3,"d":5,"a":1}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 7 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=zqI-Oubc4aM&t=5480s', detail_note = null
 where match_id = 7 and map_order = 2 and map_name = 'Summit';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:yoshiii', 'reject', 'Harbor', 11, 13, 6, '{"atk":{"k":0,"d":3,"a":2},"def":{"k":11,"d":10,"a":4}}'),
  ('nt:dep', 'reject', 'Chamber', 9, 14, 2, '{"atk":{"k":5,"d":2,"a":1},"def":{"k":4,"d":12,"a":1}}'),
  ('nt:jremy', 'reject', 'Sage', 8, 14, 3, '{"atk":{"k":1,"d":3,"a":1},"def":{"k":7,"d":11,"a":2}}'),
  ('nt:pkm', 'reject', 'Neon', 8, 14, 3, '{"atk":{"k":1,"d":3,"a":1},"def":{"k":7,"d":11,"a":2}}'),
  ('nt:brian', 'reject', 'Fade', 7, 15, 1, '{"atk":{"k":3,"d":3,"a":0},"def":{"k":4,"d":12,"a":1}}'),
  ('nt:caedye', 'murash-gaming', 'Omen', 19, 7, 12, '{"atk":{"k":14,"d":6,"a":9},"def":{"k":5,"d":1,"a":3}}'),
  ('nt:xdll', 'murash-gaming', 'Sage', 18, 8, 5, '{"atk":{"k":15,"d":5,"a":4},"def":{"k":3,"d":3,"a":1}}'),
  ('nt:honeybunny', 'murash-gaming', 'Chamber', 14, 9, 3, '{"atk":{"k":13,"d":7,"a":1},"def":{"k":1,"d":2,"a":2}}'),
  ('nt:mrtenzouez', 'murash-gaming', 'Fade', 10, 8, 6, '{"atk":{"k":9,"d":6,"a":5},"def":{"k":1,"d":2,"a":1}}'),
  ('nt:seoldam', 'murash-gaming', 'Neon', 9, 11, 10, '{"atk":{"k":5,"d":9,"a":8},"def":{"k":4,"d":2,"a":2}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 7 and mm.map_order = 2 and mm.map_name = 'Summit'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org' where id = 7;

-- match 8

insert into public.players (ign, country, team_slug, source_id) values
  ('Meteor', 'KR', 'qt-dig', 'nt:meteor'),
  ('Kippei', 'JP', 'qt-dig', 'nt:kippei'),
  ('TenTen', 'KR', 'qt-dig', 'nt:tenten'),
  ('misaya', 'JP', 'qt-dig', 'nt:misaya'),
  ('Yuran', 'JP', 'qt-dig', 'nt:yuran'),
  ('yamahamu', 'JP', 'scarz', 'nt:yamahamu'),
  ('SacrificE', 'KR', 'scarz', 'nt:sacrifice'),
  ('YamadaTaroNO1', 'JP', 'scarz', 'nt:yamadatarono1'),
  ('thiefy', 'JP', 'scarz', 'nt:thiefy'),
  ('gray', 'JP', 'scarz', 'nt:gray')
on conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);

update public.match_maps set rounds = '[{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"time"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=zqI-Oubc4aM&t=9995s', detail_note = null
 where match_id = 8 and map_order = 1 and map_name = 'Summit';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:meteor', 'qt-dig', 'Chamber', 23, 14, 2, '{"atk":{"k":12,"d":9,"a":2},"def":{"k":11,"d":5,"a":0}}'),
  ('nt:kippei', 'qt-dig', 'Omen', 16, 20, 12, '{"atk":{"k":8,"d":10,"a":6},"def":{"k":8,"d":10,"a":6}}'),
  ('nt:tenten', 'qt-dig', 'Neon', 15, 20, 10, '{"atk":{"k":8,"d":12,"a":6},"def":{"k":7,"d":8,"a":4}}'),
  ('nt:misaya', 'qt-dig', 'Fade', 12, 16, 7, '{"atk":{"k":4,"d":9,"a":3},"def":{"k":8,"d":7,"a":4}}'),
  ('nt:yuran', 'qt-dig', 'Sage', 9, 17, 8, '{"atk":{"k":6,"d":9,"a":6},"def":{"k":3,"d":8,"a":2}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 22, 17, 9, '{"atk":{"k":13,"d":7,"a":4},"def":{"k":9,"d":10,"a":5}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 21, 15, 4, '{"atk":{"k":8,"d":7,"a":1},"def":{"k":13,"d":8,"a":3}}'),
  ('nt:yamadatarono1', 'scarz', 'Chamber', 19, 11, 7, '{"atk":{"k":9,"d":6,"a":5},"def":{"k":10,"d":5,"a":2}}'),
  ('nt:thiefy', 'scarz', 'Fade', 13, 15, 4, '{"atk":{"k":5,"d":9,"a":0},"def":{"k":8,"d":6,"a":4}}'),
  ('nt:gray', 'scarz', 'Harbor', 12, 17, 19, '{"atk":{"k":3,"d":8,"a":9},"def":{"k":9,"d":9,"a":10}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 8 and mm.map_order = 1 and mm.map_name = 'Summit'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"time"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=zqI-Oubc4aM&t=13490s', detail_note = null
 where match_id = 8 and map_order = 2 and map_name = 'Abyss';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:kippei', 'qt-dig', 'Astra', 21, 11, 11, '{"atk":{"k":12,"d":6,"a":7},"def":{"k":9,"d":5,"a":4}}'),
  ('nt:meteor', 'qt-dig', 'Reyna', 21, 18, 6, '{"atk":{"k":11,"d":10,"a":5},"def":{"k":10,"d":8,"a":1}}'),
  ('nt:yuran', 'qt-dig', 'Yoru', 16, 14, 4, '{"atk":{"k":7,"d":9,"a":2},"def":{"k":9,"d":5,"a":2}}'),
  ('nt:tenten', 'qt-dig', 'Waylay', 14, 15, 7, '{"atk":{"k":10,"d":9,"a":5},"def":{"k":4,"d":6,"a":2}}'),
  ('nt:misaya', 'qt-dig', 'Sova', 12, 18, 8, '{"atk":{"k":2,"d":10,"a":2},"def":{"k":10,"d":8,"a":6}}'),
  ('nt:yamahamu', 'scarz', 'Yoru', 23, 18, 5, '{"atk":{"k":9,"d":8,"a":3},"def":{"k":14,"d":10,"a":2}}'),
  ('nt:yamadatarono1', 'scarz', 'Cypher', 17, 16, 5, '{"atk":{"k":10,"d":8,"a":4},"def":{"k":7,"d":8,"a":1}}'),
  ('nt:sacrifice', 'scarz', 'Waylay', 14, 17, 1, '{"atk":{"k":7,"d":9,"a":0},"def":{"k":7,"d":8,"a":1}}'),
  ('nt:thiefy', 'scarz', 'Sova', 11, 15, 10, '{"atk":{"k":4,"d":7,"a":2},"def":{"k":7,"d":8,"a":8}}'),
  ('nt:gray', 'scarz', 'Omen', 11, 18, 19, '{"atk":{"k":2,"d":10,"a":4},"def":{"k":9,"d":8,"a":15}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 8 and mm.map_order = 2 and mm.map_name = 'Abyss'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"time"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":null,"est":true}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=zqI-Oubc4aM&t=16680s', detail_note = '出典の記録はR22まで。R23は最終スコアから補完(勝ち方は不明)。選手スタッツもR22までの集計です。'
 where match_id = 8 and map_order = 3 and map_name = 'Corrode';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:meteor', 'qt-dig', 'Chamber', 24, 15, 4, '{"atk":{"k":12,"d":9,"a":3},"def":{"k":12,"d":6,"a":1}}'),
  ('nt:tenten', 'qt-dig', 'Neon', 18, 16, 3, '{"atk":{"k":8,"d":9,"a":3},"def":{"k":10,"d":7,"a":0}}'),
  ('nt:misaya', 'qt-dig', 'Fade', 15, 12, 10, '{"atk":{"k":8,"d":7,"a":4},"def":{"k":7,"d":5,"a":6}}'),
  ('nt:yuran', 'qt-dig', 'Sage', 14, 15, 5, '{"atk":{"k":5,"d":9,"a":2},"def":{"k":9,"d":6,"a":3}}'),
  ('nt:kippei', 'qt-dig', 'Omen', 7, 12, 18, '{"atk":{"k":5,"d":8,"a":7},"def":{"k":2,"d":4,"a":11}}'),
  ('nt:yamadatarono1', 'scarz', 'Chamber', 18, 14, 1, '{"atk":{"k":7,"d":7,"a":0},"def":{"k":11,"d":7,"a":1}}'),
  ('nt:thiefy', 'scarz', 'Fade', 16, 17, 3, '{"atk":{"k":9,"d":9,"a":0},"def":{"k":7,"d":8,"a":3}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 15, 17, 3, '{"atk":{"k":3,"d":8,"a":1},"def":{"k":12,"d":9,"a":2}}'),
  ('nt:gray', 'scarz', 'Omen', 12, 15, 10, '{"atk":{"k":8,"d":7,"a":3},"def":{"k":4,"d":8,"a":7}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 9, 15, 4, '{"atk":{"k":1,"d":9,"a":3},"def":{"k":8,"d":6,"a":1}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 8 and mm.map_order = 3 and mm.map_name = 'Corrode'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org' where id = 8;

-- match 9

insert into public.players (ign, country, team_slug, source_id) values
  ('SacrificE', 'KR', 'scarz', 'nt:sacrifice'),
  ('yamahamu', 'JP', 'scarz', 'nt:yamahamu'),
  ('YamadaTaroNO1', 'JP', 'scarz', 'nt:yamadatarono1'),
  ('gray', 'JP', 'scarz', 'nt:gray'),
  ('thiefy', 'JP', 'scarz', 'nt:thiefy'),
  ('popogachi', 'JP', 'detonation-focusme', 'nt:popogachi'),
  ('Minty', 'JP', 'detonation-focusme', 'nt:minty'),
  ('Lakia', 'KR', 'detonation-focusme', 'nt:lakia'),
  ('Suggest', 'KR', 'detonation-focusme', 'nt:suggest'),
  ('gyen', 'JP', 'detonation-focusme', 'nt:gyen')
on conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);

update public.match_maps set rounds = '[{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=L9HYrOqtjsI&t=2155s', detail_note = null
 where match_id = 9 and map_order = 1 and map_name = 'Haven';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:sacrifice', 'scarz', 'Neon', 19, 12, 7, '{"atk":{"k":13,"d":9,"a":4},"def":{"k":6,"d":3,"a":3}}'),
  ('nt:yamahamu', 'scarz', 'Yoru', 15, 9, 9, '{"atk":{"k":11,"d":7,"a":4},"def":{"k":4,"d":2,"a":5}}'),
  ('nt:yamadatarono1', 'scarz', 'Cypher', 14, 8, 4, '{"atk":{"k":11,"d":6,"a":4},"def":{"k":3,"d":2,"a":0}}'),
  ('nt:gray', 'scarz', 'Omen', 14, 9, 14, '{"atk":{"k":7,"d":6,"a":9},"def":{"k":7,"d":3,"a":5}}'),
  ('nt:thiefy', 'scarz', 'Sova', 12, 8, 8, '{"atk":{"k":8,"d":5,"a":5},"def":{"k":4,"d":3,"a":3}}'),
  ('nt:popogachi', 'detonation-focusme', 'Sova', 12, 13, 3, '{"atk":{"k":4,"d":5,"a":1},"def":{"k":8,"d":8,"a":2}}'),
  ('nt:minty', 'detonation-focusme', 'Cypher', 11, 14, 1, '{"atk":{"k":5,"d":4,"a":0},"def":{"k":6,"d":10,"a":1}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 9, 16, 4, '{"atk":{"k":2,"d":5,"a":1},"def":{"k":7,"d":11,"a":3}}'),
  ('nt:suggest', 'detonation-focusme', 'Phoenix', 8, 15, 3, '{"atk":{"k":2,"d":5,"a":0},"def":{"k":6,"d":10,"a":3}}'),
  ('nt:gyen', 'detonation-focusme', 'Neon', 6, 16, 1, '{"atk":{"k":0,"d":5,"a":0},"def":{"k":6,"d":11,"a":1}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 9 and mm.map_order = 1 and mm.map_name = 'Haven'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=L9HYrOqtjsI&t=5665s', detail_note = null
 where match_id = 9 and map_order = 2 and map_name = 'Corrode';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:yamadatarono1', 'scarz', 'Chamber', 25, 11, 1, '{"atk":{"k":12,"d":7,"a":1},"def":{"k":13,"d":4,"a":0}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 23, 18, 8, '{"atk":{"k":10,"d":12,"a":6},"def":{"k":13,"d":6,"a":2}}'),
  ('nt:thiefy', 'scarz', 'Fade', 13, 16, 5, '{"atk":{"k":4,"d":9,"a":3},"def":{"k":9,"d":7,"a":2}}'),
  ('nt:gray', 'scarz', 'Omen', 10, 17, 8, '{"atk":{"k":4,"d":10,"a":5},"def":{"k":6,"d":7,"a":3}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 10, 17, 1, '{"atk":{"k":6,"d":10,"a":1},"def":{"k":4,"d":7,"a":0}}'),
  ('nt:suggest', 'detonation-focusme', 'Phoenix', 25, 14, 2, '{"atk":{"k":11,"d":8,"a":0},"def":{"k":14,"d":6,"a":2}}'),
  ('nt:gyen', 'detonation-focusme', 'Neon', 19, 16, 4, '{"atk":{"k":5,"d":9,"a":1},"def":{"k":14,"d":7,"a":3}}'),
  ('nt:minty', 'detonation-focusme', 'Vyse', 13, 16, 9, '{"atk":{"k":6,"d":9,"a":3},"def":{"k":7,"d":7,"a":6}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 12, 17, 13, '{"atk":{"k":3,"d":10,"a":4},"def":{"k":9,"d":7,"a":9}}'),
  ('nt:popogachi', 'detonation-focusme', 'Fade', 10, 18, 12, '{"atk":{"k":6,"d":9,"a":5},"def":{"k":4,"d":9,"a":7}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 9 and mm.map_order = 2 and mm.map_name = 'Corrode'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org' where id = 9;

-- match 10

insert into public.players (ign, country, team_slug, source_id) values
  ('Jremy', 'PH', 'reject', 'nt:jremy'),
  ('Yoshiii', 'PH', 'reject', 'nt:yoshiii'),
  ('BRIAN', 'JP', 'reject', 'nt:brian'),
  ('Dep', 'JP', 'reject', 'nt:dep'),
  ('Pkm', 'KR', 'reject', 'nt:pkm'),
  ('muto', 'JP', 'fennel', 'nt:muto'),
  ('Magnyi', 'JP', 'fennel', 'nt:magnyi'),
  ('yutaro', 'JP', 'fennel', 'nt:yutaro'),
  ('Hals', 'JP', 'fennel', 'nt:hals'),
  ('JoxJo', 'KR', 'fennel', 'nt:joxjo')
on conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"time"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"time"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=L9HYrOqtjsI&t=11390s', detail_note = null
 where match_id = 10 and map_order = 1 and map_name = 'Summit';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:jremy', 'reject', 'Sage', 21, 13, 4, '{"atk":{"k":8,"d":7,"a":2},"def":{"k":13,"d":6,"a":2}}'),
  ('nt:yoshiii', 'reject', 'Harbor', 20, 12, 9, '{"atk":{"k":11,"d":4,"a":4},"def":{"k":9,"d":8,"a":5}}'),
  ('nt:brian', 'reject', 'Fade', 17, 15, 8, '{"atk":{"k":8,"d":7,"a":4},"def":{"k":9,"d":8,"a":4}}'),
  ('nt:dep', 'reject', 'Neon', 15, 15, 5, '{"atk":{"k":4,"d":7,"a":0},"def":{"k":11,"d":8,"a":5}}'),
  ('nt:pkm', 'reject', 'Chamber', 5, 16, 7, '{"atk":{"k":2,"d":8,"a":5},"def":{"k":3,"d":8,"a":2}}'),
  ('nt:muto', 'fennel', 'Fade', 19, 15, 8, '{"atk":{"k":12,"d":8,"a":5},"def":{"k":7,"d":7,"a":3}}'),
  ('nt:magnyi', 'fennel', 'Neon', 14, 19, 1, '{"atk":{"k":12,"d":11,"a":0},"def":{"k":2,"d":8,"a":1}}'),
  ('nt:yutaro', 'fennel', 'Cypher', 13, 13, 4, '{"atk":{"k":6,"d":8,"a":1},"def":{"k":7,"d":5,"a":3}}'),
  ('nt:hals', 'fennel', 'KAY/O', 13, 16, 15, '{"atk":{"k":7,"d":9,"a":11},"def":{"k":6,"d":7,"a":4}}'),
  ('nt:joxjo', 'fennel', 'Harbor', 12, 15, 13, '{"atk":{"k":1,"d":9,"a":9},"def":{"k":11,"d":6,"a":4}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 10 and mm.map_order = 1 and mm.map_name = 'Summit'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"time"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=L9HYrOqtjsI&t=14605s', detail_note = null
 where match_id = 10 and map_order = 2 and map_name = 'Haven';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:jremy', 'reject', 'Yoru', 28, 15, 6, '{"atk":{"k":13,"d":10,"a":2},"def":{"k":15,"d":5,"a":4}}'),
  ('nt:yoshiii', 'reject', 'Killjoy', 20, 14, 5, '{"atk":{"k":8,"d":9,"a":3},"def":{"k":12,"d":5,"a":2}}'),
  ('nt:pkm', 'reject', 'Omen', 16, 16, 7, '{"atk":{"k":5,"d":9,"a":2},"def":{"k":11,"d":7,"a":5}}'),
  ('nt:dep', 'reject', 'Neon', 16, 17, 10, '{"atk":{"k":9,"d":9,"a":2},"def":{"k":7,"d":8,"a":8}}'),
  ('nt:brian', 'reject', 'Sova', 7, 20, 7, '{"atk":{"k":4,"d":12,"a":5},"def":{"k":3,"d":8,"a":2}}'),
  ('nt:hals', 'fennel', 'Yoru', 22, 18, 4, '{"atk":{"k":8,"d":11,"a":2},"def":{"k":14,"d":7,"a":2}}'),
  ('nt:muto', 'fennel', 'Sova', 19, 16, 6, '{"atk":{"k":9,"d":9,"a":2},"def":{"k":10,"d":7,"a":4}}'),
  ('nt:magnyi', 'fennel', 'Neon', 15, 20, 7, '{"atk":{"k":4,"d":11,"a":3},"def":{"k":11,"d":9,"a":4}}'),
  ('nt:joxjo', 'fennel', 'Omen', 14, 18, 15, '{"atk":{"k":4,"d":10,"a":11},"def":{"k":10,"d":8,"a":4}}'),
  ('nt:yutaro', 'fennel', 'Cypher', 12, 15, 5, '{"atk":{"k":8,"d":7,"a":1},"def":{"k":4,"d":8,"a":4}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 10 and mm.map_order = 2 and mm.map_name = 'Haven'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org' where id = 10;

-- match 11

insert into public.players (ign, country, team_slug, source_id) values
  ('YamadaTaroNO1', 'JP', 'scarz', 'nt:yamadatarono1'),
  ('gray', 'JP', 'scarz', 'nt:gray'),
  ('SacrificE', 'KR', 'scarz', 'nt:sacrifice'),
  ('yamahamu', 'JP', 'scarz', 'nt:yamahamu'),
  ('thiefy', 'JP', 'scarz', 'nt:thiefy'),
  ('BRIAN', 'JP', 'reject', 'nt:brian'),
  ('Yoshiii', 'PH', 'reject', 'nt:yoshiii'),
  ('Jremy', 'PH', 'reject', 'nt:jremy'),
  ('Dep', 'JP', 'reject', 'nt:dep'),
  ('Pkm', 'KR', 'reject', 'nt:pkm')
on conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=L9HYrOqtjsI&t=20990s', detail_note = null
 where match_id = 11 and map_order = 1 and map_name = 'Sunset';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:yamadatarono1', 'scarz', 'Chamber', 23, 15, 2, '{"atk":{"k":9,"d":7,"a":0},"def":{"k":14,"d":8,"a":2}}'),
  ('nt:gray', 'scarz', 'Omen', 19, 16, 8, '{"atk":{"k":9,"d":7,"a":6},"def":{"k":10,"d":9,"a":2}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 18, 21, 8, '{"atk":{"k":8,"d":12,"a":4},"def":{"k":10,"d":9,"a":4}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 16, 12, 10, '{"atk":{"k":13,"d":5,"a":8},"def":{"k":3,"d":7,"a":2}}'),
  ('nt:thiefy', 'scarz', 'Fade', 15, 18, 12, '{"atk":{"k":11,"d":9,"a":7},"def":{"k":4,"d":9,"a":5}}'),
  ('nt:brian', 'reject', 'Sova', 21, 17, 4, '{"atk":{"k":9,"d":7,"a":1},"def":{"k":12,"d":10,"a":3}}'),
  ('nt:yoshiii', 'reject', 'Chamber', 18, 17, 1, '{"atk":{"k":13,"d":7,"a":0},"def":{"k":5,"d":10,"a":1}}'),
  ('nt:jremy', 'reject', 'Sage', 16, 20, 7, '{"atk":{"k":6,"d":10,"a":4},"def":{"k":10,"d":10,"a":3}}'),
  ('nt:dep', 'reject', 'Neon', 15, 20, 7, '{"atk":{"k":9,"d":9,"a":7},"def":{"k":6,"d":11,"a":0}}'),
  ('nt:pkm', 'reject', 'Omen', 12, 17, 13, '{"atk":{"k":5,"d":8,"a":5},"def":{"k":7,"d":9,"a":8}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 11 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"time"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=L9HYrOqtjsI&t=25000s', detail_note = null
 where match_id = 11 and map_order = 2 and map_name = 'Haven';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:sacrifice', 'scarz', 'Neon', 19, 19, 8, '{"atk":{"k":7,"d":10,"a":3},"def":{"k":12,"d":9,"a":5}}'),
  ('nt:thiefy', 'scarz', 'Sova', 18, 15, 6, '{"atk":{"k":9,"d":8,"a":4},"def":{"k":9,"d":7,"a":2}}'),
  ('nt:gray', 'scarz', 'Omen', 16, 15, 7, '{"atk":{"k":9,"d":8,"a":6},"def":{"k":7,"d":7,"a":1}}'),
  ('nt:yamadatarono1', 'scarz', 'Cypher', 14, 18, 4, '{"atk":{"k":9,"d":11,"a":1},"def":{"k":5,"d":7,"a":3}}'),
  ('nt:yamahamu', 'scarz', 'Yoru', 13, 17, 4, '{"atk":{"k":6,"d":10,"a":1},"def":{"k":7,"d":7,"a":3}}'),
  ('nt:brian', 'reject', 'Sova', 23, 15, 7, '{"atk":{"k":15,"d":7,"a":3},"def":{"k":8,"d":8,"a":4}}'),
  ('nt:jremy', 'reject', 'Yoru', 18, 19, 4, '{"atk":{"k":6,"d":9,"a":3},"def":{"k":12,"d":10,"a":1}}'),
  ('nt:yoshiii', 'reject', 'Killjoy', 16, 14, 5, '{"atk":{"k":7,"d":6,"a":1},"def":{"k":9,"d":8,"a":4}}'),
  ('nt:dep', 'reject', 'Neon', 16, 17, 5, '{"atk":{"k":4,"d":9,"a":2},"def":{"k":12,"d":8,"a":3}}'),
  ('nt:pkm', 'reject', 'Omen', 11, 15, 12, '{"atk":{"k":5,"d":9,"a":4},"def":{"k":6,"d":6,"a":8}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 11 and mm.map_order = 2 and mm.map_name = 'Haven'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=L9HYrOqtjsI&t=28265s', detail_note = null
 where match_id = 11 and map_order = 3 and map_name = 'Summit';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d, v.sides::jsonb
from (values
  ('nt:sacrifice', 'scarz', 'Neon', 23, 16, 5, '{"atk":{"k":13,"d":9,"a":3},"def":{"k":10,"d":7,"a":2}}'),
  ('nt:thiefy', 'scarz', 'Fade', 22, 19, 13, '{"atk":{"k":9,"d":9,"a":8},"def":{"k":13,"d":10,"a":5}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 19, 15, 2, '{"atk":{"k":11,"d":7,"a":2},"def":{"k":8,"d":8,"a":0}}'),
  ('nt:gray', 'scarz', 'Harbor', 18, 15, 12, '{"atk":{"k":11,"d":8,"a":4},"def":{"k":7,"d":7,"a":8}}'),
  ('nt:yamadatarono1', 'scarz', 'Chamber', 14, 13, 2, '{"atk":{"k":8,"d":7,"a":1},"def":{"k":6,"d":6,"a":1}}'),
  ('nt:jremy', 'reject', 'Sage', 26, 16, 3, '{"atk":{"k":19,"d":6,"a":2},"def":{"k":7,"d":10,"a":1}}'),
  ('nt:brian', 'reject', 'Fade', 16, 20, 14, '{"atk":{"k":10,"d":9,"a":6},"def":{"k":6,"d":11,"a":8}}'),
  ('nt:dep', 'reject', 'Neon', 15, 20, 4, '{"atk":{"k":1,"d":11,"a":3},"def":{"k":14,"d":9,"a":1}}'),
  ('nt:pkm', 'reject', 'Chamber', 13, 21, 2, '{"atk":{"k":7,"d":10,"a":2},"def":{"k":6,"d":11,"a":0}}'),
  ('nt:yoshiii', 'reject', 'Harbor', 8, 19, 16, '{"atk":{"k":1,"d":8,"a":6},"def":{"k":7,"d":11,"a":10}}')
) as v(src, team_slug, agent, k, d, a, sides)
join public.match_maps mm on mm.match_id = 11 and mm.map_order = 3 and mm.map_name = 'Summit'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org' where id = 11;

commit;
