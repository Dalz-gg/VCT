-- 0008 の列追加 + 日本予選 Playoffs 12/1〜12/6 の11試合(ラウンド経緯・選手の K/D/A・攻守別・エージェント・マップごとのVOD・Rating/ACS/KAST/ADR/HS%/FK/FD)。
-- 出典: Negitaku.org の試合ページ(m01〜m11)+ VLR.gg の試合ページ(Rating 以下の数値)。QT DIG∞ 対 SCARZ のマップ3 Corrode は Negitaku の記録が R22 までのため、ラウンド経緯と選手スタッツを VLR.gg の記録(R23 まで)にしています。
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

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:sayu', 'amenochihare', 'Neon', 16, 17, 6, 0.96, 238, 70, 151, 19, 4, 4, '{"atk":{"k":5,"d":7,"a":0,"rating":0.64,"acs":188,"kast":50,"adr":115,"hs":13,"fk":1,"fd":3},"def":{"k":11,"d":10,"a":6,"rating":1.17,"acs":273,"kast":83,"adr":176,"hs":22,"fk":3,"fd":1}}'),
  ('nt:yurimu', 'amenochihare', 'Omen', 15, 18, 7, 0.84, 237, 70, 143, 35, 1, 1, '{"atk":{"k":6,"d":7,"a":2,"rating":0.86,"acs":224,"kast":63,"adr":138,"hs":35,"fk":0,"fd":1},"def":{"k":9,"d":11,"a":5,"rating":0.82,"acs":247,"kast":75,"adr":147,"hs":35,"fk":1,"fd":0}}'),
  ('nt:kellsea', 'amenochihare', 'Waylay', 14, 12, 4, 1.13, 176, 70, 105, 22, 2, 2, '{"atk":{"k":3,"d":7,"a":2,"rating":0.36,"acs":93,"kast":63,"adr":45,"hs":25,"fk":1,"fd":2},"def":{"k":11,"d":5,"a":2,"rating":1.64,"acs":232,"kast":75,"adr":145,"hs":21,"fk":1,"fd":0}}'),
  ('nt:ayuta', 'amenochihare', 'Fade', 7, 17, 6, 0.56, 133, 60, 93, 19, 2, 1, '{"atk":{"k":2,"d":7,"a":2,"rating":0.65,"acs":124,"kast":50,"adr":96,"hs":25,"fk":0,"fd":0},"def":{"k":5,"d":10,"a":4,"rating":0.51,"acs":140,"kast":67,"adr":90,"hs":16,"fk":2,"fd":1}}'),
  ('nt:yuki', 'amenochihare', 'Cypher', 5, 14, 4, 0.44, 71, 50, 45, 29, 0, 3, '{"atk":{"k":0,"d":7,"a":1,"rating":0.06,"acs":22,"kast":25,"adr":22,"hs":25,"fk":0,"fd":0},"def":{"k":5,"d":7,"a":3,"rating":0.69,"acs":104,"kast":67,"adr":60,"hs":30,"fk":0,"fd":3}}'),
  ('nt:jremy', 'reject', 'Sage', 24, 10, 10, 1.88, 327, 85, 210, 22, 2, 1, '{"atk":{"k":15,"d":7,"a":6,"rating":1.86,"acs":325,"kast":83,"adr":207,"hs":22,"fk":0,"fd":1},"def":{"k":9,"d":3,"a":4,"rating":1.91,"acs":332,"kast":88,"adr":215,"hs":21,"fk":2,"fd":0}}'),
  ('nt:brian', 'reject', 'Sova', 16, 13, 8, 1.19, 240, 80, 154, 26, 4, 1, '{"atk":{"k":8,"d":8,"a":4,"rating":0.95,"acs":201,"kast":75,"adr":125,"hs":16,"fk":1,"fd":0},"def":{"k":8,"d":5,"a":4,"rating":1.53,"acs":299,"kast":88,"adr":198,"hs":37,"fk":3,"fd":1}}'),
  ('nt:pkm', 'reject', 'Neon', 14, 13, 11, 1.1, 202, 80, 145, 31, 3, 3, '{"atk":{"k":8,"d":10,"a":9,"rating":0.98,"acs":207,"kast":75,"adr":135,"hs":24,"fk":3,"fd":3},"def":{"k":6,"d":3,"a":2,"rating":1.29,"acs":197,"kast":88,"adr":159,"hs":44,"fk":0,"fd":0}}'),
  ('nt:dep', 'reject', 'Chamber', 13, 11, 3, 1.07, 187, 75, 110, 24, 2, 2, '{"atk":{"k":9,"d":8,"a":3,"rating":1.11,"acs":231,"kast":75,"adr":144,"hs":24,"fk":1,"fd":2},"def":{"k":4,"d":3,"a":0,"rating":1.01,"acs":122,"kast":75,"adr":59,"hs":25,"fk":1,"fd":0}}'),
  ('nt:yoshiii', 'reject', 'Omen', 11, 10, 8, 0.97, 139, 75, 85, 33, 0, 2, '{"atk":{"k":3,"d":8,"a":5,"rating":0.55,"acs":77,"kast":67,"adr":49,"hs":43,"fk":0,"fd":1},"def":{"k":8,"d":2,"a":3,"rating":1.59,"acs":234,"kast":88,"adr":139,"hs":29,"fk":0,"fd":1}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 1 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=0xw0Jb5pZP4&t=6575s', detail_note = null
 where match_id = 1 and map_order = 2 and map_name = 'Lotus';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:kellsea', 'amenochihare', 'Chamber', 22, 15, 2, 1.46, 249, 71, 161, 47, 5, 1, '{"atk":{"k":10,"d":9,"a":0,"rating":1.18,"acs":224,"kast":58,"adr":142,"hs":47,"fk":1,"fd":1},"def":{"k":12,"d":6,"a":2,"rating":1.75,"acs":275,"kast":83,"adr":181,"hs":47,"fk":4,"fd":0}}'),
  ('nt:sayu', 'amenochihare', 'Clove', 21, 26, 7, 0.74, 273, 67, 174, 31, 2, 2, '{"atk":{"k":11,"d":13,"a":3,"rating":0.78,"acs":298,"kast":67,"adr":184,"hs":30,"fk":1,"fd":2},"def":{"k":10,"d":13,"a":4,"rating":0.7,"acs":248,"kast":67,"adr":164,"hs":31,"fk":1,"fd":0}}'),
  ('nt:ayuta', 'amenochihare', 'Skye', 15, 18, 9, 0.82, 172, 67, 106, 19, 0, 1, '{"atk":{"k":7,"d":10,"a":5,"rating":0.68,"acs":169,"kast":67,"adr":107,"hs":12,"fk":0,"fd":0},"def":{"k":8,"d":8,"a":4,"rating":0.97,"acs":177,"kast":67,"adr":105,"hs":27,"fk":0,"fd":1}}'),
  ('nt:yuki', 'amenochihare', 'Raze', 14, 19, 6, 0.75, 182, 71, 119, 23, 3, 3, '{"atk":{"k":11,"d":9,"a":2,"rating":1.25,"acs":264,"kast":83,"adr":148,"hs":33,"fk":2,"fd":1},"def":{"k":3,"d":10,"a":4,"rating":0.24,"acs":101,"kast":58,"adr":90,"hs":13,"fk":1,"fd":2}}'),
  ('nt:yurimu', 'amenochihare', 'Omen', 11, 19, 5, 0.51, 120, 71, 77, 33, 2, 5, '{"atk":{"k":4,"d":11,"a":3,"rating":0.22,"acs":94,"kast":58,"adr":63,"hs":50,"fk":1,"fd":3},"def":{"k":7,"d":8,"a":2,"rating":0.81,"acs":148,"kast":83,"adr":92,"hs":24,"fk":1,"fd":2}}'),
  ('nt:jremy', 'reject', 'Hush', 25, 18, 14, 1.48, 322, 83, 215, 28, 3, 4, '{"atk":{"k":10,"d":9,"a":8,"rating":1.33,"acs":284,"kast":83,"adr":187,"hs":16,"fk":1,"fd":2},"def":{"k":15,"d":9,"a":6,"rating":1.63,"acs":361,"kast":83,"adr":243,"hs":42,"fk":2,"fd":2}}'),
  ('nt:yoshiii', 'reject', 'Omen', 24, 15, 15, 1.56, 278, 92, 170, 41, 1, 0, '{"atk":{"k":13,"d":7,"a":6,"rating":1.63,"acs":290,"kast":92,"adr":168,"hs":45,"fk":1,"fd":0},"def":{"k":11,"d":8,"a":9,"rating":1.48,"acs":266,"kast":92,"adr":172,"hs":38,"fk":0,"fd":0}}'),
  ('nt:brian', 'reject', 'Fade', 22, 16, 4, 1.26, 237, 88, 155, 31, 5, 2, '{"atk":{"k":13,"d":7,"a":2,"rating":1.54,"acs":269,"kast":83,"adr":158,"hs":26,"fk":2,"fd":1},"def":{"k":9,"d":9,"a":2,"rating":0.97,"acs":206,"kast":92,"adr":152,"hs":38,"fk":3,"fd":1}}'),
  ('nt:dep', 'reject', 'Chamber', 14, 14, 4, 0.96, 164, 63, 102, 24, 1, 0, '{"atk":{"k":5,"d":7,"a":3,"rating":0.8,"acs":129,"kast":67,"adr":83,"hs":15,"fk":0,"fd":0},"def":{"k":9,"d":7,"a":1,"rating":1.11,"acs":200,"kast":58,"adr":121,"hs":33,"fk":1,"fd":0}}'),
  ('nt:pkm', 'reject', 'Neon', 12, 20, 7, 0.55, 135, 83, 87, 29, 2, 6, '{"atk":{"k":4,"d":10,"a":2,"rating":0.3,"acs":100,"kast":75,"adr":66,"hs":40,"fk":1,"fd":4},"def":{"k":8,"d":10,"a":5,"rating":0.81,"acs":172,"kast":92,"adr":107,"hs":24,"fk":1,"fd":2}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 1 and mm.map_order = 2 and mm.map_name = 'Lotus'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org・VLR.gg' where id = 1;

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

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:popogachi', 'detonation-focusme', 'Fade', 25, 16, 7, 1.37, 250, 71, 169, 35, 1, 0, '{"atk":{"k":11,"d":9,"a":3,"rating":1.27,"acs":221,"kast":57,"adr":149,"hs":36,"fk":0,"fd":0},"def":{"k":14,"d":7,"a":4,"rating":1.46,"acs":281,"kast":86,"adr":189,"hs":34,"fk":1,"fd":0}}'),
  ('nt:minty', 'detonation-focusme', 'Cypher', 22, 20, 12, 1.13, 236, 75, 155, 19, 2, 1, '{"atk":{"k":10,"d":10,"a":5,"rating":1.08,"acs":207,"kast":71,"adr":139,"hs":27,"fk":1,"fd":1},"def":{"k":12,"d":10,"a":7,"rating":1.18,"acs":267,"kast":79,"adr":171,"hs":14,"fk":1,"fd":0}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 21, 20, 14, 1.08, 230, 68, 135, 19, 4, 2, '{"atk":{"k":10,"d":10,"a":6,"rating":0.98,"acs":186,"kast":64,"adr":97,"hs":14,"fk":1,"fd":0},"def":{"k":11,"d":10,"a":8,"rating":1.17,"acs":276,"kast":71,"adr":173,"hs":23,"fk":3,"fd":2}}'),
  ('nt:suggest', 'detonation-focusme', 'Yoru', 18, 22, 3, 0.79, 199, 64, 130, 31, 5, 3, '{"atk":{"k":8,"d":12,"a":3,"rating":0.61,"acs":175,"kast":64,"adr":111,"hs":35,"fk":2,"fd":1},"def":{"k":10,"d":10,"a":0,"rating":0.97,"acs":224,"kast":64,"adr":149,"hs":28,"fk":3,"fd":2}}'),
  ('nt:gyen', 'detonation-focusme', 'Neon', 12, 22, 8, 0.56, 118, 68, 76, 18, 3, 7, '{"atk":{"k":7,"d":13,"a":3,"rating":0.48,"acs":147,"kast":57,"adr":92,"hs":21,"fk":3,"fd":5},"def":{"k":5,"d":9,"a":5,"rating":0.65,"acs":90,"kast":79,"adr":60,"hs":14,"fk":0,"fd":2}}'),
  ('nt:seoldam', 'murash-gaming', 'Neon', 23, 20, 5, 1.14, 225, 75, 145, 25, 3, 7, '{"atk":{"k":9,"d":11,"a":1,"rating":0.71,"acs":176,"kast":71,"adr":105,"hs":22,"fk":2,"fd":5},"def":{"k":14,"d":9,"a":4,"rating":1.56,"acs":276,"kast":79,"adr":186,"hs":27,"fk":1,"fd":2}}'),
  ('nt:mrtenzouez', 'murash-gaming', 'Fade', 22, 19, 17, 1.23, 246, 86, 165, 44, 2, 2, '{"atk":{"k":7,"d":11,"a":8,"rating":0.77,"acs":181,"kast":79,"adr":105,"hs":38,"fk":1,"fd":1},"def":{"k":15,"d":8,"a":9,"rating":1.7,"acs":312,"kast":93,"adr":225,"hs":46,"fk":1,"fd":1}}'),
  ('nt:caedye', 'murash-gaming', 'Omen', 20, 21, 9, 0.97, 198, 79, 122, 32, 4, 0, '{"atk":{"k":13,"d":10,"a":4,"rating":1.22,"acs":240,"kast":86,"adr":138,"hs":46,"fk":1,"fd":0},"def":{"k":7,"d":11,"a":5,"rating":0.72,"acs":158,"kast":71,"adr":106,"hs":19,"fk":3,"fd":0}}'),
  ('nt:xdll', 'murash-gaming', 'Sage', 18, 20, 6, 0.9, 178, 71, 122, 30, 2, 2, '{"atk":{"k":8,"d":12,"a":5,"rating":0.82,"acs":167,"kast":71,"adr":111,"hs":22,"fk":1,"fd":1},"def":{"k":10,"d":8,"a":1,"rating":0.98,"acs":189,"kast":71,"adr":133,"hs":39,"fk":1,"fd":1}}'),
  ('nt:honeybunny', 'murash-gaming', 'Chamber', 17, 18, 7, 0.92, 175, 68, 110, 19, 2, 4, '{"atk":{"k":9,"d":8,"a":2,"rating":1.05,"acs":175,"kast":71,"adr":107,"hs":10,"fk":1,"fd":1},"def":{"k":8,"d":10,"a":5,"rating":0.8,"acs":176,"kast":64,"adr":114,"hs":29,"fk":1,"fd":3}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 2 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"time"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=0xw0Jb5pZP4&t=16785s', detail_note = null
 where match_id = 2 and map_order = 2 and map_name = 'Abyss';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:minty', 'detonation-focusme', 'Astra', 24, 13, 5, 1.51, 273, 79, 167, 25, 3, 0, '{"atk":{"k":11,"d":8,"a":2,"rating":1.43,"acs":250,"kast":83,"adr":163,"hs":30,"fk":1,"fd":0},"def":{"k":13,"d":5,"a":3,"rating":1.6,"acs":298,"kast":75,"adr":171,"hs":21,"fk":2,"fd":0}}'),
  ('nt:lakia', 'detonation-focusme', 'Harbor', 19, 16, 15, 1.12, 230, 83, 146, 36, 2, 2, '{"atk":{"k":8,"d":8,"a":5,"rating":0.96,"acs":186,"kast":75,"adr":119,"hs":20,"fk":0,"fd":1},"def":{"k":11,"d":8,"a":10,"rating":1.28,"acs":274,"kast":92,"adr":173,"hs":52,"fk":2,"fd":1}}'),
  ('nt:suggest', 'detonation-focusme', 'Yoru', 17, 17, 5, 1, 202, 63, 137, 29, 5, 5, '{"atk":{"k":8,"d":10,"a":3,"rating":0.86,"acs":195,"kast":67,"adr":123,"hs":27,"fk":3,"fd":4},"def":{"k":9,"d":7,"a":2,"rating":1.14,"acs":210,"kast":58,"adr":152,"hs":30,"fk":2,"fd":1}}'),
  ('nt:popogachi', 'detonation-focusme', 'Sova', 14, 15, 9, 1.04, 184, 79, 125, 24, 0, 1, '{"atk":{"k":7,"d":8,"a":4,"rating":1.21,"acs":197,"kast":83,"adr":144,"hs":32,"fk":0,"fd":1},"def":{"k":7,"d":7,"a":5,"rating":0.86,"acs":172,"kast":75,"adr":105,"hs":17,"fk":0,"fd":0}}'),
  ('nt:gyen', 'detonation-focusme', 'Waylay', 14, 17, 5, 0.84, 165, 67, 94, 18, 4, 1, '{"atk":{"k":6,"d":10,"a":2,"rating":0.64,"acs":146,"kast":75,"adr":81,"hs":20,"fk":2,"fd":0},"def":{"k":8,"d":7,"a":3,"rating":1.04,"acs":186,"kast":58,"adr":108,"hs":16,"fk":2,"fd":1}}'),
  ('nt:caedye', 'murash-gaming', 'Harbor', 17, 18, 6, 0.98, 200, 63, 132, 41, 4, 3, '{"atk":{"k":8,"d":10,"a":4,"rating":1.06,"acs":216,"kast":67,"adr":142,"hs":47,"fk":3,"fd":1},"def":{"k":9,"d":8,"a":2,"rating":0.89,"acs":186,"kast":58,"adr":122,"hs":33,"fk":1,"fd":2}}'),
  ('nt:honeybunny', 'murash-gaming', 'Waylay', 17, 19, 0, 0.77, 183, 50, 119, 33, 0, 4, '{"atk":{"k":7,"d":10,"a":0,"rating":0.66,"acs":163,"kast":50,"adr":96,"hs":28,"fk":0,"fd":3},"def":{"k":10,"d":9,"a":0,"rating":0.88,"acs":204,"kast":50,"adr":143,"hs":38,"fk":0,"fd":1}}'),
  ('nt:xdll', 'murash-gaming', 'Sova', 16, 16, 5, 1.03, 196, 75, 127, 19, 1, 2, '{"atk":{"k":7,"d":9,"a":2,"rating":0.93,"acs":190,"kast":75,"adr":121,"hs":21,"fk":0,"fd":0},"def":{"k":9,"d":7,"a":3,"rating":1.12,"acs":202,"kast":75,"adr":132,"hs":17,"fk":1,"fd":2}}'),
  ('nt:seoldam', 'murash-gaming', 'Neon', 12, 19, 4, 0.56, 146, 58, 91, 17, 3, 4, '{"atk":{"k":4,"d":10,"a":1,"rating":0.36,"acs":99,"kast":42,"adr":61,"hs":14,"fk":0,"fd":3},"def":{"k":8,"d":9,"a":3,"rating":0.76,"acs":194,"kast":75,"adr":121,"hs":21,"fk":3,"fd":1}}'),
  ('nt:mrtenzouez', 'murash-gaming', 'Omen', 11, 16, 6, 0.77, 136, 63, 91, 35, 1, 1, '{"atk":{"k":3,"d":9,"a":5,"rating":0.49,"acs":92,"kast":58,"adr":58,"hs":33,"fk":0,"fd":1},"def":{"k":8,"d":7,"a":1,"rating":1.05,"acs":182,"kast":67,"adr":124,"hs":35,"fk":1,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 2 and mm.map_order = 2 and mm.map_name = 'Abyss'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=0xw0Jb5pZP4&t=20585s', detail_note = null
 where match_id = 2 and map_order = 3 and map_name = 'Lotus';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:gyen', 'detonation-focusme', 'Hush', 14, 13, 0, 0.92, 205, 67, 122, 39, 2, 3, '{"atk":{"k":10,"d":4,"a":0,"rating":1.81,"acs":410,"kast":83,"adr":219,"hs":41,"fk":1,"fd":1},"def":{"k":4,"d":9,"a":0,"rating":0.47,"acs":103,"kast":58,"adr":74,"hs":36,"fk":1,"fd":2}}'),
  ('nt:minty', 'detonation-focusme', 'Vyse', 11, 14, 1, 0.75, 176, 67, 114, 36, 3, 4, '{"atk":{"k":2,"d":5,"a":1,"rating":0.16,"acs":100,"kast":83,"adr":63,"hs":0,"fk":0,"fd":2},"def":{"k":9,"d":9,"a":0,"rating":1.05,"acs":215,"kast":58,"adr":140,"hs":53,"fk":3,"fd":2}}'),
  ('nt:popogachi', 'detonation-focusme', 'Fade', 10, 14, 5, 0.8, 170, 67, 122, 20, 0, 0, '{"atk":{"k":3,"d":4,"a":3,"rating":0.81,"acs":141,"kast":83,"adr":86,"hs":25,"fk":0,"fd":0},"def":{"k":7,"d":10,"a":2,"rating":0.8,"acs":185,"kast":58,"adr":140,"hs":19,"fk":0,"fd":0}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 8, 14, 10, 0.65, 133, 61, 82, 7, 0, 2, '{"atk":{"k":7,"d":4,"a":5,"rating":1.53,"acs":301,"kast":100,"adr":159,"hs":5,"fk":0,"fd":0},"def":{"k":1,"d":10,"a":5,"rating":0.21,"acs":50,"kast":42,"adr":43,"hs":10,"fk":0,"fd":2}}'),
  ('nt:suggest', 'detonation-focusme', 'Raze', 6, 15, 4, 0.49, 112, 61, 78, 17, 2, 2, '{"atk":{"k":3,"d":4,"a":1,"rating":0.73,"acs":152,"kast":83,"adr":93,"hs":22,"fk":1,"fd":1},"def":{"k":3,"d":11,"a":3,"rating":0.36,"acs":93,"kast":50,"adr":70,"hs":13,"fk":1,"fd":1}}'),
  ('nt:xdll', 'murash-gaming', 'Viper', 18, 10, 5, 1.48, 275, 78, 171, 34, 2, 1, '{"atk":{"k":14,"d":5,"a":4,"rating":1.81,"acs":312,"kast":83,"adr":191,"hs":30,"fk":1,"fd":1},"def":{"k":4,"d":5,"a":1,"rating":0.82,"acs":203,"kast":67,"adr":133,"hs":46,"fk":1,"fd":0}}'),
  ('nt:caedye', 'murash-gaming', 'Omen', 16, 11, 6, 1.19, 233, 83, 143, 31, 2, 1, '{"atk":{"k":10,"d":6,"a":2,"rating":1.13,"acs":215,"kast":75,"adr":132,"hs":22,"fk":2,"fd":1},"def":{"k":6,"d":5,"a":4,"rating":1.31,"acs":272,"kast":100,"adr":166,"hs":50,"fk":0,"fd":0}}'),
  ('nt:honeybunny', 'murash-gaming', 'Chamber', 15, 9, 2, 1.33, 221, 83, 136, 19, 4, 1, '{"atk":{"k":11,"d":4,"a":1,"rating":1.52,"acs":235,"kast":83,"adr":142,"hs":12,"fk":2,"fd":1},"def":{"k":4,"d":5,"a":1,"rating":0.94,"acs":197,"kast":83,"adr":123,"hs":50,"fk":2,"fd":0}}'),
  ('nt:mrtenzouez', 'murash-gaming', 'Skye', 11, 7, 11, 1.33, 163, 83, 103, 36, 1, 0, '{"atk":{"k":8,"d":3,"a":7,"rating":1.49,"acs":164,"kast":92,"adr":95,"hs":33,"fk":1,"fd":0},"def":{"k":3,"d":4,"a":4,"rating":1,"acs":163,"kast":67,"adr":119,"hs":40,"fk":0,"fd":0}}'),
  ('nt:seoldam', 'murash-gaming', 'Neon', 10, 12, 7, 0.9, 158, 83, 106, 19, 2, 4, '{"atk":{"k":6,"d":6,"a":6,"rating":1.03,"acs":163,"kast":92,"adr":104,"hs":19,"fk":1,"fd":2},"def":{"k":4,"d":6,"a":1,"rating":0.64,"acs":149,"kast":67,"adr":111,"hs":20,"fk":1,"fd":2}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 2 and mm.map_order = 3 and mm.map_name = 'Lotus'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org・VLR.gg' where id = 2;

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

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:meteor', 'qt-dig', 'Phoenix', 17, 18, 8, 0.95, 208, 70, 149, 21, 0, 4, '{"atk":{"k":7,"d":8,"a":6,"rating":1.01,"acs":187,"kast":73,"adr":138,"hs":17,"fk":0,"fd":1},"def":{"k":10,"d":10,"a":2,"rating":0.9,"acs":229,"kast":67,"adr":159,"hs":24,"fk":0,"fd":3}}'),
  ('nt:tenten', 'qt-dig', 'Neon', 15, 16, 9, 1.15, 208, 78, 160, 15, 1, 3, '{"atk":{"k":7,"d":8,"a":4,"rating":1.01,"acs":203,"kast":73,"adr":154,"hs":14,"fk":1,"fd":2},"def":{"k":8,"d":8,"a":5,"rating":1.27,"acs":212,"kast":83,"adr":166,"hs":15,"fk":0,"fd":1}}'),
  ('nt:yuran', 'qt-dig', 'Cypher', 13, 18, 4, 0.71, 151, 61, 99, 42, 2, 4, '{"atk":{"k":9,"d":9,"a":1,"rating":0.84,"acs":210,"kast":73,"adr":111,"hs":35,"fk":2,"fd":2},"def":{"k":4,"d":9,"a":3,"rating":0.6,"acs":98,"kast":50,"adr":89,"hs":50,"fk":0,"fd":2}}'),
  ('nt:misaya', 'qt-dig', 'Sova', 13, 21, 7, 0.71, 174, 61, 122, 24, 2, 3, '{"atk":{"k":4,"d":9,"a":5,"rating":0.62,"acs":129,"kast":55,"adr":103,"hs":19,"fk":0,"fd":2},"def":{"k":9,"d":12,"a":2,"rating":0.79,"acs":216,"kast":67,"adr":140,"hs":28,"fk":2,"fd":1}}'),
  ('nt:kippei', 'qt-dig', 'Omen', 11, 17, 13, 0.86, 161, 74, 92, 26, 3, 1, '{"atk":{"k":1,"d":7,"a":7,"rating":0.49,"acs":58,"kast":73,"adr":35,"hs":9,"fk":0,"fd":1},"def":{"k":10,"d":10,"a":6,"rating":1.19,"acs":257,"kast":75,"adr":143,"hs":32,"fk":3,"fd":0}}'),
  ('nt:medusa', 'lft', 'Cypher', 26, 11, 3, 1.73, 279, 87, 182, 41, 2, 0, '{"atk":{"k":13,"d":7,"a":0,"rating":1.54,"acs":263,"kast":83,"adr":170,"hs":50,"fk":1,"fd":0},"def":{"k":13,"d":4,"a":3,"rating":1.93,"acs":297,"kast":91,"adr":196,"hs":34,"fk":1,"fd":0}}'),
  ('nt:fukuken', 'lft', 'Omen', 23, 13, 13, 1.47, 274, 78, 178, 49, 2, 3, '{"atk":{"k":16,"d":7,"a":5,"rating":1.83,"acs":351,"kast":83,"adr":229,"hs":53,"fk":1,"fd":2},"def":{"k":7,"d":6,"a":8,"rating":1.08,"acs":190,"kast":73,"adr":123,"hs":41,"fk":1,"fd":1}}'),
  ('nt:tennn', 'lft', 'Phoenix', 15, 15, 5, 0.88, 170, 65, 100, 29, 3, 2, '{"atk":{"k":7,"d":9,"a":4,"rating":0.74,"acs":147,"kast":75,"adr":96,"hs":18,"fk":2,"fd":1},"def":{"k":8,"d":6,"a":1,"rating":1.03,"acs":195,"kast":55,"adr":104,"hs":50,"fk":1,"fd":1}}'),
  ('nt:winnable', 'lft', 'Neon', 15, 18, 10, 0.83, 199, 87, 136, 24, 4, 3, '{"atk":{"k":8,"d":10,"a":7,"rating":0.74,"acs":214,"kast":83,"adr":157,"hs":34,"fk":1,"fd":2},"def":{"k":7,"d":8,"a":3,"rating":0.93,"acs":185,"kast":91,"adr":113,"hs":10,"fk":3,"fd":1}}'),
  ('nt:anthem', 'lft', 'Sova', 11, 12, 13, 1.09, 170, 83, 120, 27, 4, 0, '{"atk":{"k":5,"d":8,"a":7,"rating":0.73,"acs":132,"kast":83,"adr":89,"hs":12,"fk":2,"fd":0},"def":{"k":6,"d":4,"a":6,"rating":1.48,"acs":211,"kast":82,"adr":155,"hs":40,"fk":2,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 3 and mm.map_order = 1 and mm.map_name = 'Haven'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=fOsiZuwRGi4&t=6023s', detail_note = null
 where match_id = 3 and map_order = 2 and map_name = 'Lotus';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:kippei', 'qt-dig', 'Omen', 24, 15, 9, 1.43, 265, 83, 167, 36, 3, 3, '{"atk":{"k":16,"d":5,"a":5,"rating":1.94,"acs":346,"kast":92,"adr":208,"hs":42,"fk":2,"fd":1},"def":{"k":8,"d":10,"a":4,"rating":0.92,"acs":184,"kast":75,"adr":126,"hs":27,"fk":1,"fd":2}}'),
  ('nt:tenten', 'qt-dig', 'Neon', 19, 19, 4, 1.01, 229, 67, 141, 20, 4, 2, '{"atk":{"k":10,"d":8,"a":2,"rating":1.03,"acs":228,"kast":67,"adr":139,"hs":19,"fk":2,"fd":1},"def":{"k":9,"d":11,"a":2,"rating":0.99,"acs":232,"kast":67,"adr":143,"hs":21,"fk":2,"fd":1}}'),
  ('nt:misaya', 'qt-dig', 'Fade', 14, 13, 10, 1, 159, 75, 101, 25, 0, 0, '{"atk":{"k":10,"d":3,"a":5,"rating":1.47,"acs":205,"kast":92,"adr":128,"hs":33,"fk":0,"fd":0},"def":{"k":4,"d":10,"a":5,"rating":0.53,"acs":113,"kast":58,"adr":73,"hs":15,"fk":0,"fd":0}}'),
  ('nt:meteor', 'qt-dig', 'Chamber', 14, 18, 1, 0.72, 158, 54, 104, 47, 3, 4, '{"atk":{"k":8,"d":7,"a":1,"rating":0.91,"acs":174,"kast":67,"adr":118,"hs":40,"fk":1,"fd":0},"def":{"k":6,"d":11,"a":0,"rating":0.53,"acs":143,"kast":42,"adr":89,"hs":57,"fk":2,"fd":4}}'),
  ('nt:yuran', 'qt-dig', 'Viper', 14, 20, 5, 0.73, 163, 71, 105, 29, 4, 1, '{"atk":{"k":8,"d":10,"a":3,"rating":0.62,"acs":191,"kast":83,"adr":124,"hs":29,"fk":4,"fd":1},"def":{"k":6,"d":10,"a":2,"rating":0.83,"acs":136,"kast":58,"adr":87,"hs":29,"fk":0,"fd":0}}'),
  ('nt:medusa', 'lft', 'Vyse', 21, 16, 3, 1.11, 236, 71, 159, 40, 1, 0, '{"atk":{"k":15,"d":5,"a":1,"rating":1.78,"acs":304,"kast":92,"adr":197,"hs":44,"fk":1,"fd":0},"def":{"k":6,"d":11,"a":2,"rating":0.45,"acs":170,"kast":50,"adr":122,"hs":35,"fk":0,"fd":0}}'),
  ('nt:winnable', 'lft', 'Neon', 19, 16, 7, 1.19, 239, 75, 164, 30, 3, 6, '{"atk":{"k":10,"d":6,"a":3,"rating":1.23,"acs":213,"kast":75,"adr":155,"hs":33,"fk":1,"fd":3},"def":{"k":9,"d":10,"a":4,"rating":1.15,"acs":266,"kast":75,"adr":173,"hs":27,"fk":2,"fd":3}}'),
  ('nt:tennn', 'lft', 'Hush', 15, 17, 5, 0.86, 170, 63, 98, 36, 4, 5, '{"atk":{"k":10,"d":8,"a":4,"rating":1.09,"acs":229,"kast":83,"adr":142,"hs":43,"fk":3,"fd":1},"def":{"k":5,"d":9,"a":1,"rating":0.63,"acs":112,"kast":42,"adr":55,"hs":25,"fk":1,"fd":4}}'),
  ('nt:anthem', 'lft', 'Fade', 15, 18, 6, 0.85, 176, 54, 119, 39, 2, 3, '{"atk":{"k":10,"d":7,"a":6,"rating":1.25,"acs":234,"kast":75,"adr":160,"hs":39,"fk":2,"fd":1},"def":{"k":5,"d":11,"a":0,"rating":0.46,"acs":119,"kast":33,"adr":77,"hs":40,"fk":0,"fd":2}}'),
  ('nt:fukuken', 'lft', 'Omen', 15, 18, 8, 0.83, 158, 75, 107, 18, 0, 0, '{"atk":{"k":7,"d":7,"a":4,"rating":0.74,"acs":137,"kast":83,"adr":102,"hs":33,"fk":0,"fd":0},"def":{"k":8,"d":11,"a":4,"rating":0.92,"acs":180,"kast":67,"adr":113,"hs":9,"fk":0,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 3 and mm.map_order = 2 and mm.map_name = 'Lotus'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=fOsiZuwRGi4&t=9685s', detail_note = null
 where match_id = 3 and map_order = 3 and map_name = 'Corrode';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:kippei', 'qt-dig', 'Omen', 16, 8, 8, 1.54, 273, 100, 161, 27, 2, 0, '{"atk":{"k":12,"d":5,"a":7,"rating":1.63,"acs":245,"kast":100,"adr":149,"hs":24,"fk":1,"fd":0},"def":{"k":4,"d":3,"a":1,"rating":1.17,"acs":386,"kast":100,"adr":212,"hs":31,"fk":1,"fd":0}}'),
  ('nt:yuran', 'qt-dig', 'Sage', 14, 9, 6, 1.42, 231, 100, 140, 41, 0, 0, '{"atk":{"k":12,"d":8,"a":4,"rating":1.38,"acs":257,"kast":100,"adr":154,"hs":43,"fk":0,"fd":0},"def":{"k":2,"d":1,"a":2,"rating":1.56,"acs":130,"kast":100,"adr":84,"hs":33,"fk":0,"fd":0}}'),
  ('nt:misaya', 'qt-dig', 'Fade', 12, 10, 10, 1.21, 212, 87, 130, 15, 1, 0, '{"atk":{"k":11,"d":8,"a":8,"rating":1.35,"acs":244,"kast":83,"adr":147,"hs":19,"fk":1,"fd":0},"def":{"k":1,"d":2,"a":2,"rating":0.68,"acs":86,"kast":100,"adr":64,"hs":0,"fk":0,"fd":0}}'),
  ('nt:tenten', 'qt-dig', 'Neon', 12, 13, 9, 0.74, 209, 87, 138, 14, 2, 4, '{"atk":{"k":6,"d":11,"a":8,"rating":0.36,"acs":142,"kast":83,"adr":86,"hs":11,"fk":2,"fd":4},"def":{"k":6,"d":2,"a":1,"rating":2.26,"acs":478,"kast":100,"adr":346,"hs":18,"fk":0,"fd":0}}'),
  ('nt:meteor', 'qt-dig', 'Chamber', 10, 9, 3, 0.97, 178, 87, 106, 8, 4, 2, '{"atk":{"k":8,"d":6,"a":3,"rating":1.11,"acs":182,"kast":83,"adr":106,"hs":6,"fk":2,"fd":2},"def":{"k":2,"d":3,"a":0,"rating":0.42,"acs":168,"kast":100,"adr":107,"hs":11,"fk":2,"fd":0}}'),
  ('nt:winnable', 'lft', 'Neon', 13, 13, 7, 1.18, 281, 87, 186, 32, 2, 3, '{"atk":{"k":2,"d":3,"a":2,"rating":0.77,"acs":270,"kast":100,"adr":177,"hs":20,"fk":0,"fd":2},"def":{"k":11,"d":10,"a":5,"rating":1.28,"acs":285,"kast":83,"adr":189,"hs":38,"fk":2,"fd":1}}'),
  ('nt:medusa', 'lft', 'Viper', 10, 11, 1, 0.95, 201, 67, 130, 39, 1, 0, '{"atk":{"k":3,"d":3,"a":0,"rating":1.19,"acs":298,"kast":100,"adr":195,"hs":31,"fk":0,"fd":0},"def":{"k":7,"d":8,"a":1,"rating":0.89,"acs":177,"kast":58,"adr":114,"hs":47,"fk":1,"fd":0}}'),
  ('nt:fukuken', 'lft', 'Omen', 9, 13, 6, 0.88, 192, 67, 110, 43, 2, 1, '{"atk":{"k":0,"d":3,"a":2,"rating":0.05,"acs":40,"kast":100,"adr":31,"hs":50,"fk":0,"fd":0},"def":{"k":9,"d":10,"a":4,"rating":1.09,"acs":230,"kast":58,"adr":130,"hs":43,"fk":2,"fd":1}}'),
  ('nt:anthem', 'lft', 'Fade', 9, 14, 5, 0.76, 197, 67, 130, 21, 0, 1, '{"atk":{"k":4,"d":3,"a":1,"rating":1.48,"acs":376,"kast":67,"adr":221,"hs":27,"fk":0,"fd":0},"def":{"k":5,"d":11,"a":4,"rating":0.58,"acs":153,"kast":67,"adr":107,"hs":17,"fk":0,"fd":1}}'),
  ('nt:tennn', 'lft', 'Yoru', 8, 13, 6, 0.6, 148, 73, 85, 18, 1, 4, '{"atk":{"k":2,"d":3,"a":3,"rating":0.98,"acs":198,"kast":100,"adr":120,"hs":20,"fk":0,"fd":1},"def":{"k":6,"d":10,"a":3,"rating":0.5,"acs":136,"kast":67,"adr":77,"hs":17,"fk":1,"fd":3}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 3 and mm.map_order = 3 and mm.map_name = 'Corrode'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org・VLR.gg' where id = 3;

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

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:muto', 'fennel', 'Fade', 20, 13, 6, 1.34, 223, 70, 145, 33, 0, 1, '{"atk":{"k":6,"d":7,"a":4,"rating":0.88,"acs":157,"kast":64,"adr":98,"hs":16,"fk":0,"fd":0},"def":{"k":14,"d":6,"a":2,"rating":1.75,"acs":285,"kast":75,"adr":189,"hs":46,"fk":0,"fd":1}}'),
  ('nt:magnyi', 'fennel', 'Neon', 20, 17, 3, 1.19, 239, 78, 156, 45, 7, 5, '{"atk":{"k":14,"d":7,"a":1,"rating":1.78,"acs":344,"kast":82,"adr":193,"hs":52,"fk":5,"fd":3},"def":{"k":6,"d":10,"a":2,"rating":0.65,"acs":143,"kast":75,"adr":122,"hs":31,"fk":2,"fd":2}}'),
  ('nt:yutaro', 'fennel', 'Cypher', 18, 13, 3, 1.22, 225, 78, 151, 41, 2, 2, '{"atk":{"k":7,"d":5,"a":1,"rating":1.19,"acs":171,"kast":82,"adr":123,"hs":53,"fk":0,"fd":2},"def":{"k":11,"d":8,"a":2,"rating":1.25,"acs":275,"kast":75,"adr":177,"hs":34,"fk":2,"fd":0}}'),
  ('nt:joxjo', 'fennel', 'Harbor', 13, 16, 12, 0.97, 147, 74, 102, 28, 1, 1, '{"atk":{"k":7,"d":8,"a":8,"rating":1.01,"acs":142,"kast":91,"adr":106,"hs":25,"fk":0,"fd":0},"def":{"k":6,"d":8,"a":4,"rating":0.93,"acs":153,"kast":58,"adr":98,"hs":30,"fk":1,"fd":1}}'),
  ('nt:hals', 'fennel', 'KAY/O', 10, 17, 11, 0.71, 140, 61, 92, 46, 0, 4, '{"atk":{"k":5,"d":8,"a":5,"rating":0.76,"acs":147,"kast":64,"adr":103,"hs":33,"fk":0,"fd":1},"def":{"k":5,"d":9,"a":6,"rating":0.66,"acs":134,"kast":58,"adr":82,"hs":67,"fk":0,"fd":3}}'),
  ('nt:yamadatarono1', 'scarz', 'Chamber', 18, 15, 4, 1.08, 225, 65, 145, 24, 5, 2, '{"atk":{"k":10,"d":8,"a":2,"rating":1.1,"acs":236,"kast":58,"adr":158,"hs":38,"fk":3,"fd":0},"def":{"k":8,"d":7,"a":2,"rating":1.06,"acs":214,"kast":73,"adr":130,"hs":6,"fk":2,"fd":2}}'),
  ('nt:thiefy', 'scarz', 'Fade', 16, 16, 6, 1.05, 209, 65, 138, 26, 3, 2, '{"atk":{"k":7,"d":8,"a":5,"rating":1.02,"acs":166,"kast":75,"adr":110,"hs":16,"fk":1,"fd":0},"def":{"k":9,"d":8,"a":1,"rating":1.09,"acs":256,"kast":55,"adr":168,"hs":39,"fk":2,"fd":2}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 16, 18, 2, 0.72, 188, 65, 117, 48, 4, 4, '{"atk":{"k":9,"d":10,"a":2,"rating":0.76,"acs":207,"kast":83,"adr":127,"hs":39,"fk":2,"fd":4},"def":{"k":7,"d":8,"a":0,"rating":0.68,"acs":168,"kast":45,"adr":107,"hs":70,"fk":2,"fd":0}}'),
  ('nt:gray', 'scarz', 'Harbor', 14, 17, 5, 0.75, 181, 61, 116, 29, 0, 1, '{"atk":{"k":8,"d":8,"a":4,"rating":0.91,"acs":202,"kast":75,"adr":127,"hs":21,"fk":0,"fd":1},"def":{"k":6,"d":9,"a":1,"rating":0.57,"acs":159,"kast":45,"adr":103,"hs":46,"fk":0,"fd":0}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 12, 15, 3, 0.84, 131, 70, 86, 50, 1, 1, '{"atk":{"k":7,"d":8,"a":3,"rating":0.97,"acs":149,"kast":75,"adr":99,"hs":40,"fk":1,"fd":0},"def":{"k":5,"d":7,"a":0,"rating":0.7,"acs":111,"kast":64,"adr":71,"hs":71,"fk":0,"fd":1}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 4 and mm.map_order = 1 and mm.map_name = 'Summit'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=fOsiZuwRGi4&t=18531s', detail_note = null
 where match_id = 4 and map_order = 2 and map_name = 'Abyss';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:yutaro', 'fennel', 'Astra', 19, 13, 7, 1.42, 213, 68, 132, 50, 1, 2, '{"atk":{"k":8,"d":6,"a":6,"rating":1.4,"acs":169,"kast":67,"adr":93,"hs":25,"fk":1,"fd":0},"def":{"k":11,"d":7,"a":1,"rating":1.43,"acs":267,"kast":70,"adr":180,"hs":86,"fk":0,"fd":2}}'),
  ('nt:hals', 'fennel', 'Waylay', 17, 16, 2, 0.96, 199, 64, 139, 43, 1, 3, '{"atk":{"k":9,"d":10,"a":2,"rating":0.77,"acs":200,"kast":58,"adr":147,"hs":35,"fk":0,"fd":2},"def":{"k":8,"d":6,"a":0,"rating":1.2,"acs":199,"kast":70,"adr":131,"hs":58,"fk":1,"fd":1}}'),
  ('nt:magnyi', 'fennel', 'Neon', 15, 21, 5, 0.59, 196, 59, 137, 29, 6, 5, '{"atk":{"k":9,"d":11,"a":5,"rating":0.85,"acs":223,"kast":75,"adr":156,"hs":19,"fk":4,"fd":2},"def":{"k":6,"d":10,"a":0,"rating":0.27,"acs":165,"kast":40,"adr":114,"hs":55,"fk":2,"fd":3}}'),
  ('nt:muto', 'fennel', 'Sova', 13, 18, 8, 0.83, 173, 64, 118, 26, 0, 1, '{"atk":{"k":6,"d":10,"a":4,"rating":0.64,"acs":143,"kast":67,"adr":101,"hs":29,"fk":0,"fd":0},"def":{"k":7,"d":8,"a":4,"rating":1.05,"acs":211,"kast":60,"adr":139,"hs":24,"fk":0,"fd":1}}'),
  ('nt:joxjo', 'fennel', 'Omen', 11, 18, 8, 0.64, 138, 59, 92, 22, 2, 1, '{"atk":{"k":10,"d":9,"a":3,"rating":1.04,"acs":202,"kast":67,"adr":129,"hs":26,"fk":2,"fd":1},"def":{"k":1,"d":9,"a":5,"rating":0.16,"acs":62,"kast":50,"adr":49,"hs":11,"fk":0,"fd":0}}'),
  ('nt:thiefy', 'scarz', 'Sova', 19, 14, 5, 1.32, 268, 64, 173, 22, 3, 1, '{"atk":{"k":8,"d":6,"a":3,"rating":1.35,"acs":231,"kast":70,"adr":157,"hs":22,"fk":3,"fd":0},"def":{"k":11,"d":8,"a":2,"rating":1.29,"acs":299,"kast":58,"adr":186,"hs":21,"fk":0,"fd":1}}'),
  ('nt:yamahamu', 'scarz', 'Yoru', 19, 14, 7, 1.26, 233, 77, 144, 31, 3, 0, '{"atk":{"k":8,"d":7,"a":3,"rating":1.14,"acs":216,"kast":70,"adr":132,"hs":25,"fk":2,"fd":0},"def":{"k":11,"d":7,"a":4,"rating":1.36,"acs":249,"kast":83,"adr":154,"hs":35,"fk":1,"fd":0}}'),
  ('nt:sacrifice', 'scarz', 'Waylay', 17, 15, 2, 1.02, 183, 73, 110, 26, 3, 5, '{"atk":{"k":10,"d":6,"a":1,"rating":1.45,"acs":227,"kast":90,"adr":140,"hs":25,"fk":1,"fd":2},"def":{"k":7,"d":9,"a":1,"rating":0.67,"acs":146,"kast":58,"adr":85,"hs":27,"fk":2,"fd":3}}'),
  ('nt:yamadatarono1', 'scarz', 'Cypher', 15, 16, 4, 0.95, 192, 86, 133, 26, 2, 0, '{"atk":{"k":5,"d":7,"a":3,"rating":0.79,"acs":158,"kast":80,"adr":117,"hs":21,"fk":1,"fd":0},"def":{"k":10,"d":9,"a":1,"rating":1.09,"acs":222,"kast":92,"adr":146,"hs":29,"fk":1,"fd":0}}'),
  ('nt:gray', 'scarz', 'Omen', 12, 16, 12, 0.8, 164, 73, 117, 18, 1, 4, '{"atk":{"k":5,"d":7,"a":8,"rating":0.74,"acs":168,"kast":80,"adr":106,"hs":9,"fk":0,"fd":1},"def":{"k":7,"d":9,"a":4,"rating":0.85,"acs":162,"kast":67,"adr":126,"hs":27,"fk":1,"fd":3}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 4 and mm.map_order = 2 and mm.map_name = 'Abyss'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=fOsiZuwRGi4&t=22015s', detail_note = null
 where match_id = 4 and map_order = 3 and map_name = 'Sunset';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:hals', 'fennel', 'Sage', 22, 14, 5, 1.28, 265, 68, 167, 48, 1, 3, '{"atk":{"k":16,"d":6,"a":3,"rating":1.8,"acs":352,"kast":83,"adr":225,"hs":47,"fk":1,"fd":1},"def":{"k":6,"d":8,"a":2,"rating":0.65,"acs":162,"kast":50,"adr":98,"hs":50,"fk":0,"fd":2}}'),
  ('nt:magnyi', 'fennel', 'Neon', 20, 15, 5, 1.27, 248, 68, 169, 28, 6, 5, '{"atk":{"k":13,"d":7,"a":2,"rating":1.47,"acs":287,"kast":75,"adr":201,"hs":26,"fk":4,"fd":3},"def":{"k":7,"d":8,"a":3,"rating":1.02,"acs":202,"kast":60,"adr":131,"hs":30,"fk":2,"fd":2}}'),
  ('nt:muto', 'fennel', 'Fade', 9, 14, 10, 0.88, 140, 77, 96, 19, 0, 2, '{"atk":{"k":4,"d":6,"a":6,"rating":1.01,"acs":119,"kast":75,"adr":80,"hs":17,"fk":0,"fd":1},"def":{"k":5,"d":8,"a":4,"rating":0.73,"acs":166,"kast":80,"adr":115,"hs":20,"fk":0,"fd":1}}'),
  ('nt:yutaro', 'fennel', 'Cypher', 7, 16, 3, 0.52, 82, 64, 50, 40, 0, 1, '{"atk":{"k":1,"d":8,"a":1,"rating":0.38,"acs":27,"kast":50,"adr":19,"hs":20,"fk":0,"fd":1},"def":{"k":6,"d":8,"a":2,"rating":0.68,"acs":150,"kast":80,"adr":88,"hs":50,"fk":0,"fd":0}}'),
  ('nt:joxjo', 'fennel', 'Omen', 7, 18, 8, 0.52, 99, 64, 66, 13, 2, 2, '{"atk":{"k":3,"d":7,"a":5,"rating":0.68,"acs":78,"kast":75,"adr":57,"hs":6,"fk":1,"fd":0},"def":{"k":4,"d":11,"a":3,"rating":0.33,"acs":125,"kast":50,"adr":76,"hs":19,"fk":1,"fd":2}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 22, 19, 3, 1.09, 271, 77, 162, 24, 1, 3, '{"atk":{"k":10,"d":9,"a":3,"rating":1.07,"acs":258,"kast":100,"adr":152,"hs":23,"fk":1,"fd":1},"def":{"k":12,"d":10,"a":0,"rating":1.1,"acs":284,"kast":58,"adr":171,"hs":25,"fk":0,"fd":2}}'),
  ('nt:thiefy', 'scarz', 'Fade', 18, 11, 9, 1.34, 234, 86, 168, 25, 3, 1, '{"atk":{"k":11,"d":4,"a":4,"rating":1.68,"acs":287,"kast":100,"adr":192,"hs":23,"fk":2,"fd":0},"def":{"k":7,"d":7,"a":5,"rating":1.06,"acs":191,"kast":75,"adr":148,"hs":28,"fk":1,"fd":1}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 16, 10, 7, 1.35, 202, 86, 128, 37, 3, 2, '{"atk":{"k":11,"d":4,"a":4,"rating":1.88,"acs":305,"kast":100,"adr":189,"hs":36,"fk":3,"fd":1},"def":{"k":5,"d":6,"a":3,"rating":0.91,"acs":117,"kast":75,"adr":77,"hs":38,"fk":0,"fd":1}}'),
  ('nt:gray', 'scarz', 'Omen', 13, 12, 4, 0.95, 147, 73, 91, 27, 3, 1, '{"atk":{"k":6,"d":5,"a":3,"rating":1.01,"acs":134,"kast":70,"adr":77,"hs":30,"fk":0,"fd":0},"def":{"k":7,"d":7,"a":1,"rating":0.9,"acs":159,"kast":75,"adr":103,"hs":25,"fk":3,"fd":1}}'),
  ('nt:yamadatarono1', 'scarz', 'Chamber', 8, 13, 1, 0.63, 105, 68, 69, 14, 3, 2, '{"atk":{"k":5,"d":6,"a":1,"rating":0.74,"acs":132,"kast":80,"adr":93,"hs":22,"fk":1,"fd":1},"def":{"k":3,"d":7,"a":0,"rating":0.53,"acs":84,"kast":58,"adr":49,"hs":0,"fk":2,"fd":1}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 4 and mm.map_order = 3 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org・VLR.gg' where id = 4;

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

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:kellsea', 'amenochihare', 'Waylay', 11, 15, 1, 0.94, 216, 63, 134, 46, 6, 2, '{"atk":{"k":9,"d":11,"a":1,"rating":1.04,"acs":240,"kast":67,"adr":146,"hs":43,"fk":4,"fd":1},"def":{"k":2,"d":4,"a":0,"rating":0.61,"acs":145,"kast":50,"adr":96,"hs":67,"fk":2,"fd":1}}'),
  ('nt:ayuta', 'amenochihare', 'Fade', 10, 14, 3, 0.81, 168, 63, 92, 25, 0, 2, '{"atk":{"k":8,"d":10,"a":3,"rating":0.99,"acs":183,"kast":67,"adr":99,"hs":24,"fk":0,"fd":1},"def":{"k":2,"d":4,"a":0,"rating":0.28,"acs":126,"kast":50,"adr":70,"hs":33,"fk":0,"fd":1}}'),
  ('nt:yuki', 'amenochihare', 'Cypher', 9, 15, 4, 0.61, 163, 63, 114, 21, 0, 1, '{"atk":{"k":7,"d":11,"a":3,"rating":0.68,"acs":180,"kast":67,"adr":123,"hs":22,"fk":0,"fd":1},"def":{"k":2,"d":4,"a":1,"rating":0.41,"acs":115,"kast":50,"adr":87,"hs":20,"fk":0,"fd":0}}'),
  ('nt:yurimu', 'amenochihare', 'Omen', 6, 13, 6, 0.53, 109, 56, 80, 57, 0, 1, '{"atk":{"k":2,"d":10,"a":5,"rating":0.21,"acs":57,"kast":50,"adr":44,"hs":50,"fk":0,"fd":1},"def":{"k":4,"d":3,"a":1,"rating":1.49,"acs":267,"kast":75,"adr":188,"hs":63,"fk":0,"fd":0}}'),
  ('nt:sayu', 'amenochihare', 'Neon', 5, 14, 6, 0.44, 121, 56, 83, 11, 1, 3, '{"atk":{"k":4,"d":10,"a":4,"rating":0.45,"acs":120,"kast":50,"adr":79,"hs":13,"fk":1,"fd":3},"def":{"k":1,"d":4,"a":2,"rating":0.39,"acs":126,"kast":75,"adr":96,"hs":7,"fk":0,"fd":0}}'),
  ('nt:suggest', 'detonation-focusme', 'Yoru', 16, 8, 2, 1.39, 252, 75, 174, 47, 2, 2, '{"atk":{"k":5,"d":1,"a":0,"rating":2.07,"acs":311,"kast":100,"adr":214,"hs":44,"fk":0,"fd":0},"def":{"k":11,"d":7,"a":2,"rating":1.16,"acs":233,"kast":67,"adr":160,"hs":48,"fk":2,"fd":2}}'),
  ('nt:minty', 'detonation-focusme', 'Cypher', 15, 7, 4, 1.54, 250, 94, 182, 34, 1, 0, '{"atk":{"k":6,"d":2,"a":0,"rating":2.08,"acs":383,"kast":100,"adr":270,"hs":63,"fk":1,"fd":0},"def":{"k":9,"d":5,"a":4,"rating":1.36,"acs":206,"kast":92,"adr":153,"hs":26,"fk":0,"fd":0}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 15, 11, 9, 1.19, 274, 81, 156, 23, 2, 2, '{"atk":{"k":2,"d":3,"a":1,"rating":0.38,"acs":130,"kast":75,"adr":61,"hs":0,"fk":0,"fd":1},"def":{"k":13,"d":8,"a":8,"rating":1.45,"acs":322,"kast":83,"adr":187,"hs":27,"fk":2,"fd":1}}'),
  ('nt:popogachi', 'detonation-focusme', 'Fade', 14, 6, 2, 1.41, 225, 88, 144, 24, 1, 0, '{"atk":{"k":2,"d":2,"a":0,"rating":0.98,"acs":118,"kast":75,"adr":103,"hs":50,"fk":0,"fd":0},"def":{"k":12,"d":4,"a":2,"rating":1.55,"acs":261,"kast":92,"adr":158,"hs":19,"fk":1,"fd":0}}'),
  ('nt:gyen', 'detonation-focusme', 'Neon', 11, 9, 2, 1.03, 187, 75, 109, 9, 3, 3, '{"atk":{"k":4,"d":3,"a":0,"rating":0.89,"acs":281,"kast":100,"adr":155,"hs":9,"fk":1,"fd":1},"def":{"k":7,"d":6,"a":2,"rating":1.07,"acs":157,"kast":67,"adr":94,"hs":8,"fk":2,"fd":2}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 5 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=k1BHRwoNn_A&t=5890s', detail_note = null
 where match_id = 5 and map_order = 2 and map_name = 'Lotus';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:sayu', 'amenochihare', 'Clove', 25, 11, 9, 1.59, 339, 89, 226, 21, 2, 1, '{"atk":{"k":9,"d":2,"a":6,"rating":2.43,"acs":380,"kast":100,"adr":238,"hs":18,"fk":0,"fd":0},"def":{"k":16,"d":9,"a":3,"rating":1.17,"acs":320,"kast":83,"adr":220,"hs":23,"fk":2,"fd":1}}'),
  ('nt:kellsea', 'amenochihare', 'Chamber', 19, 9, 1, 1.52, 285, 72, 171, 35, 7, 2, '{"atk":{"k":7,"d":4,"a":0,"rating":1.44,"acs":324,"kast":67,"adr":194,"hs":29,"fk":2,"fd":1},"def":{"k":12,"d":5,"a":1,"rating":1.57,"acs":267,"kast":75,"adr":159,"hs":43,"fk":5,"fd":1}}'),
  ('nt:yurimu', 'amenochihare', 'Omen', 12, 11, 11, 0.99, 166, 78, 98, 14, 1, 1, '{"atk":{"k":5,"d":4,"a":4,"rating":1.06,"acs":222,"kast":67,"adr":121,"hs":30,"fk":0,"fd":1},"def":{"k":7,"d":7,"a":7,"rating":0.96,"acs":139,"kast":83,"adr":87,"hs":8,"fk":1,"fd":0}}'),
  ('nt:yuki', 'amenochihare', 'Neon', 12, 13, 7, 0.98, 200, 78, 155, 31, 1, 2, '{"atk":{"k":4,"d":5,"a":2,"rating":0.87,"acs":180,"kast":83,"adr":128,"hs":36,"fk":1,"fd":1},"def":{"k":8,"d":8,"a":5,"rating":1.04,"acs":210,"kast":75,"adr":169,"hs":29,"fk":0,"fd":1}}'),
  ('nt:ayuta', 'amenochihare', 'Skye', 10, 9, 9, 1.06, 138, 89, 107, 29, 1, 0, '{"atk":{"k":3,"d":4,"a":2,"rating":0.72,"acs":104,"kast":83,"adr":73,"hs":43,"fk":0,"fd":0},"def":{"k":7,"d":5,"a":7,"rating":1.22,"acs":156,"kast":92,"adr":125,"hs":25,"fk":1,"fd":0}}'),
  ('nt:minty', 'detonation-focusme', 'Vyse', 15, 13, 5, 1.33, 243, 72, 161, 22, 2, 0, '{"atk":{"k":10,"d":8,"a":2,"rating":1.34,"acs":237,"kast":75,"adr":165,"hs":31,"fk":1,"fd":0},"def":{"k":5,"d":5,"a":3,"rating":1.32,"acs":255,"kast":67,"adr":153,"hs":13,"fk":1,"fd":0}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 12, 16, 5, 0.88, 222, 61, 145, 33, 0, 2, '{"atk":{"k":9,"d":10,"a":1,"rating":1.07,"acs":234,"kast":50,"adr":146,"hs":39,"fk":0,"fd":1},"def":{"k":3,"d":6,"a":4,"rating":0.5,"acs":200,"kast":83,"adr":143,"hs":25,"fk":0,"fd":1}}'),
  ('nt:gyen', 'detonation-focusme', 'Hush', 12, 16, 4, 0.8, 199, 61, 135, 25, 0, 5, '{"atk":{"k":8,"d":11,"a":3,"rating":0.84,"acs":221,"kast":50,"adr":158,"hs":31,"fk":0,"fd":4},"def":{"k":4,"d":5,"a":1,"rating":0.71,"acs":156,"kast":83,"adr":90,"hs":10,"fk":0,"fd":1}}'),
  ('nt:popogachi', 'detonation-focusme', 'Fade', 7, 16, 7, 0.62, 122, 67, 84, 21, 1, 0, '{"atk":{"k":4,"d":10,"a":4,"rating":0.64,"acs":119,"kast":58,"adr":82,"hs":20,"fk":1,"fd":0},"def":{"k":3,"d":6,"a":3,"rating":0.58,"acs":128,"kast":83,"adr":87,"hs":22,"fk":0,"fd":0}}'),
  ('nt:suggest', 'detonation-focusme', 'Raze', 7, 17, 3, 0.47, 133, 56, 88, 19, 3, 5, '{"atk":{"k":3,"d":11,"a":2,"rating":0.36,"acs":88,"kast":58,"adr":65,"hs":15,"fk":1,"fd":4},"def":{"k":4,"d":6,"a":1,"rating":0.68,"acs":226,"kast":50,"adr":133,"hs":25,"fk":2,"fd":1}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 5 and mm.map_order = 2 and mm.map_name = 'Lotus'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=k1BHRwoNn_A&t=9570s', detail_note = null
 where match_id = 5 and map_order = 3 and map_name = 'Haven';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:yuki', 'amenochihare', 'Cypher', 13, 15, 1, 1.03, 217, 47, 143, 34, 1, 2, '{"atk":{"k":9,"d":11,"a":0,"rating":0.98,"acs":210,"kast":42,"adr":144,"hs":35,"fk":1,"fd":2},"def":{"k":4,"d":4,"a":1,"rating":1.14,"acs":234,"kast":60,"adr":141,"hs":33,"fk":0,"fd":0}}'),
  ('nt:ayuta', 'amenochihare', 'Sova', 10, 15, 3, 0.67, 145, 59, 86, 24, 0, 0, '{"atk":{"k":5,"d":12,"a":3,"rating":0.53,"acs":134,"kast":50,"adr":89,"hs":29,"fk":0,"fd":0},"def":{"k":5,"d":3,"a":0,"rating":1.01,"acs":175,"kast":80,"adr":79,"hs":14,"fk":0,"fd":0}}'),
  ('nt:yurimu', 'amenochihare', 'Omen', 9, 16, 10, 0.73, 162, 65, 118, 30, 1, 3, '{"atk":{"k":5,"d":12,"a":5,"rating":0.44,"acs":122,"kast":58,"adr":90,"hs":38,"fk":0,"fd":2},"def":{"k":4,"d":4,"a":5,"rating":1.43,"acs":261,"kast":80,"adr":187,"hs":24,"fk":1,"fd":1}}'),
  ('nt:kellsea', 'amenochihare', 'Waylay', 6, 16, 5, 0.38, 119, 59, 80, 16, 0, 5, '{"atk":{"k":6,"d":12,"a":3,"rating":0.46,"acs":151,"kast":58,"adr":95,"hs":14,"fk":0,"fd":3},"def":{"k":0,"d":4,"a":2,"rating":0.2,"acs":44,"kast":60,"adr":44,"hs":25,"fk":0,"fd":2}}'),
  ('nt:sayu', 'amenochihare', 'Neon', 5, 15, 5, 0.54, 105, 59, 76, 10, 1, 4, '{"atk":{"k":2,"d":11,"a":4,"rating":0.43,"acs":82,"kast":50,"adr":64,"hs":8,"fk":0,"fd":4},"def":{"k":3,"d":4,"a":1,"rating":0.82,"acs":162,"kast":80,"adr":107,"hs":12,"fk":1,"fd":0}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 24, 9, 9, 2.04, 366, 94, 227, 24, 6, 0, '{"atk":{"k":8,"d":2,"a":1,"rating":2.45,"acs":381,"kast":80,"adr":218,"hs":28,"fk":1,"fd":0},"def":{"k":16,"d":7,"a":8,"rating":1.87,"acs":360,"kast":100,"adr":230,"hs":22,"fk":5,"fd":0}}'),
  ('nt:gyen', 'detonation-focusme', 'Neon', 17, 10, 3, 1.24, 264, 76, 155, 30, 5, 0, '{"atk":{"k":4,"d":4,"a":0,"rating":0.9,"acs":233,"kast":60,"adr":128,"hs":43,"fk":2,"fd":0},"def":{"k":13,"d":6,"a":3,"rating":1.38,"acs":277,"kast":83,"adr":167,"hs":28,"fk":3,"fd":0}}'),
  ('nt:popogachi', 'detonation-focusme', 'Sova', 16, 8, 9, 1.46, 242, 100, 165, 23, 2, 0, '{"atk":{"k":6,"d":3,"a":1,"rating":1.36,"acs":324,"kast":100,"adr":206,"hs":31,"fk":0,"fd":0},"def":{"k":10,"d":5,"a":8,"rating":1.5,"acs":209,"kast":100,"adr":148,"hs":19,"fk":2,"fd":0}}'),
  ('nt:suggest', 'detonation-focusme', 'Phoenix', 12, 8, 5, 1.07, 180, 82, 120, 26, 0, 2, '{"atk":{"k":0,"d":4,"a":2,"rating":0.03,"acs":19,"kast":60,"adr":19,"hs":0,"fk":0,"fd":2},"def":{"k":12,"d":4,"a":3,"rating":1.54,"acs":248,"kast":92,"adr":163,"hs":29,"fk":0,"fd":0}}'),
  ('nt:minty', 'detonation-focusme', 'Cypher', 8, 8, 7, 1, 150, 88, 132, 25, 1, 1, '{"atk":{"k":1,"d":3,"a":2,"rating":0.67,"acs":86,"kast":60,"adr":94,"hs":22,"fk":0,"fd":0},"def":{"k":7,"d":5,"a":5,"rating":1.15,"acs":178,"kast":100,"adr":148,"hs":26,"fk":1,"fd":1}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 5 and mm.map_order = 3 and mm.map_name = 'Haven'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org・VLR.gg' where id = 5;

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

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:fukuken', 'lft', 'Omen', 26, 13, 8, 1.64, 320, 90, 223, 49, 2, 1, '{"atk":{"k":15,"d":9,"a":6,"rating":1.56,"acs":341,"kast":92,"adr":230,"hs":50,"fk":2,"fd":0},"def":{"k":11,"d":4,"a":2,"rating":1.75,"acs":293,"kast":89,"adr":212,"hs":48,"fk":0,"fd":1}}'),
  ('nt:winnable', 'lft', 'Neon', 16, 15, 5, 0.93, 199, 76, 115, 43, 2, 3, '{"atk":{"k":11,"d":11,"a":3,"rating":0.8,"acs":229,"kast":75,"adr":130,"hs":56,"fk":0,"fd":3},"def":{"k":5,"d":4,"a":2,"rating":1.11,"acs":161,"kast":78,"adr":96,"hs":25,"fk":2,"fd":0}}'),
  ('nt:medusa', 'lft', 'Cypher', 13, 13, 4, 0.94, 166, 52, 114, 28, 2, 1, '{"atk":{"k":6,"d":8,"a":3,"rating":0.75,"acs":134,"kast":50,"adr":111,"hs":38,"fk":0,"fd":1},"def":{"k":7,"d":5,"a":1,"rating":1.2,"acs":210,"kast":56,"adr":118,"hs":21,"fk":2,"fd":0}}'),
  ('nt:tennn', 'lft', 'Phoenix', 13, 17, 7, 0.81, 174, 67, 118, 25, 3, 2, '{"atk":{"k":10,"d":9,"a":5,"rating":1.12,"acs":227,"kast":75,"adr":148,"hs":29,"fk":2,"fd":1},"def":{"k":3,"d":8,"a":2,"rating":0.41,"acs":104,"kast":56,"adr":79,"hs":17,"fk":1,"fd":1}}'),
  ('nt:anthem', 'lft', 'Fade', 12, 16, 10, 0.8, 177, 71, 119, 26, 1, 4, '{"atk":{"k":7,"d":8,"a":9,"rating":1.05,"acs":189,"kast":75,"adr":125,"hs":23,"fk":1,"fd":2},"def":{"k":5,"d":8,"a":1,"rating":0.46,"acs":162,"kast":67,"adr":111,"hs":31,"fk":0,"fd":2}}'),
  ('nt:muto', 'fennel', 'Fade', 23, 14, 3, 1.52, 291, 81, 199, 43, 2, 1, '{"atk":{"k":8,"d":6,"a":2,"rating":1.24,"acs":248,"kast":78,"adr":170,"hs":40,"fk":1,"fd":1},"def":{"k":15,"d":8,"a":1,"rating":1.73,"acs":324,"kast":83,"adr":220,"hs":44,"fk":1,"fd":0}}'),
  ('nt:joxjo', 'fennel', 'Omen', 15, 14, 11, 1.22, 203, 86, 140, 31, 1, 0, '{"atk":{"k":5,"d":5,"a":6,"rating":1.31,"acs":165,"kast":89,"adr":112,"hs":26,"fk":1,"fd":0},"def":{"k":10,"d":9,"a":5,"rating":1.16,"acs":233,"kast":83,"adr":162,"hs":33,"fk":0,"fd":0}}'),
  ('nt:yutaro', 'fennel', 'Cypher', 14, 16, 5, 1.01, 193, 81, 150, 42, 2, 1, '{"atk":{"k":8,"d":7,"a":3,"rating":1.28,"acs":251,"kast":89,"adr":196,"hs":58,"fk":0,"fd":0},"def":{"k":6,"d":9,"a":2,"rating":0.81,"acs":150,"kast":75,"adr":115,"hs":31,"fk":2,"fd":1}}'),
  ('nt:hals', 'fennel', 'Sage', 11, 18, 9, 0.76, 175, 76, 130, 24, 2, 1, '{"atk":{"k":5,"d":6,"a":2,"rating":0.95,"acs":180,"kast":67,"adr":135,"hs":26,"fk":1,"fd":1},"def":{"k":6,"d":12,"a":7,"rating":0.62,"acs":173,"kast":83,"adr":126,"hs":23,"fk":1,"fd":0}}'),
  ('nt:magnyi', 'fennel', 'Neon', 11, 18, 3, 0.63, 157, 67, 118, 35, 4, 7, '{"atk":{"k":3,"d":7,"a":1,"rating":0.3,"acs":71,"kast":67,"adr":58,"hs":29,"fk":1,"fd":3},"def":{"k":8,"d":11,"a":2,"rating":0.87,"acs":221,"kast":67,"adr":164,"hs":37,"fk":3,"fd":4}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 6 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=k1BHRwoNn_A&t=18995s', detail_note = null
 where match_id = 6 and map_order = 2 and map_name = 'Corrode';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:fukuken', 'lft', 'Omen', 16, 14, 3, 1.14, 220, 80, 148, 47, 1, 1, '{"atk":{"k":6,"d":4,"a":2,"rating":1.3,"acs":189,"kast":75,"adr":144,"hs":43,"fk":0,"fd":0},"def":{"k":10,"d":10,"a":1,"rating":1.04,"acs":242,"kast":83,"adr":151,"hs":50,"fk":1,"fd":1}}'),
  ('nt:medusa', 'lft', 'Viper', 15, 14, 6, 1.02, 206, 60, 138, 28, 0, 2, '{"atk":{"k":8,"d":5,"a":3,"rating":1.44,"acs":267,"kast":63,"adr":171,"hs":33,"fk":0,"fd":1},"def":{"k":7,"d":9,"a":3,"rating":0.74,"acs":166,"kast":58,"adr":117,"hs":24,"fk":0,"fd":1}}'),
  ('nt:winnable', 'lft', 'Neon', 12, 17, 5, 0.71, 178, 70, 133, 26, 0, 6, '{"atk":{"k":7,"d":6,"a":4,"rating":1.3,"acs":267,"kast":75,"adr":191,"hs":30,"fk":0,"fd":1},"def":{"k":5,"d":11,"a":1,"rating":0.32,"acs":119,"kast":67,"adr":94,"hs":20,"fk":0,"fd":5}}'),
  ('nt:anthem', 'lft', 'Fade', 11, 14, 2, 0.83, 168, 60, 120, 18, 0, 2, '{"atk":{"k":2,"d":6,"a":0,"rating":0.29,"acs":78,"kast":25,"adr":61,"hs":11,"fk":0,"fd":2},"def":{"k":9,"d":8,"a":2,"rating":1.19,"acs":229,"kast":83,"adr":160,"hs":21,"fk":0,"fd":0}}'),
  ('nt:tennn', 'lft', 'Yoru', 7, 15, 0, 0.35, 96, 60, 60, 36, 3, 5, '{"atk":{"k":2,"d":7,"a":0,"rating":0.04,"acs":69,"kast":50,"adr":39,"hs":100,"fk":1,"fd":3},"def":{"k":5,"d":8,"a":0,"rating":0.57,"acs":115,"kast":67,"adr":73,"hs":22,"fk":2,"fd":2}}'),
  ('nt:yutaro', 'fennel', 'Chamber', 17, 12, 4, 1.36, 232, 85, 149, 36, 7, 1, '{"atk":{"k":11,"d":6,"a":1,"rating":1.45,"acs":243,"kast":83,"adr":159,"hs":25,"fk":4,"fd":0},"def":{"k":6,"d":6,"a":3,"rating":1.23,"acs":218,"kast":88,"adr":134,"hs":56,"fk":3,"fd":1}}'),
  ('nt:magnyi', 'fennel', 'Neon', 17, 13, 1, 1.05, 217, 65, 129, 39, 3, 2, '{"atk":{"k":8,"d":8,"a":1,"rating":0.73,"acs":171,"kast":67,"adr":99,"hs":40,"fk":2,"fd":2},"def":{"k":9,"d":5,"a":0,"rating":1.54,"acs":286,"kast":63,"adr":173,"hs":38,"fk":1,"fd":0}}'),
  ('nt:hals', 'fennel', 'Astra', 15, 10, 7, 1.34, 212, 80, 143, 36, 2, 0, '{"atk":{"k":13,"d":4,"a":3,"rating":1.87,"acs":293,"kast":83,"adr":193,"hs":35,"fk":1,"fd":0},"def":{"k":2,"d":6,"a":4,"rating":0.54,"acs":92,"kast":75,"adr":67,"hs":40,"fk":1,"fd":0}}'),
  ('nt:muto', 'fennel', 'Fade', 13, 12, 10, 1.17, 192, 80, 147, 25, 1, 0, '{"atk":{"k":8,"d":8,"a":6,"rating":1.04,"acs":180,"kast":92,"adr":133,"hs":27,"fk":0,"fd":0},"def":{"k":5,"d":4,"a":4,"rating":1.38,"acs":213,"kast":63,"adr":168,"hs":23,"fk":1,"fd":0}}'),
  ('nt:joxjo', 'fennel', 'Omen', 12, 14, 7, 0.68, 181, 85, 108, 24, 3, 1, '{"atk":{"k":6,"d":10,"a":4,"rating":0.5,"acs":157,"kast":83,"adr":90,"hs":29,"fk":2,"fd":1},"def":{"k":6,"d":4,"a":3,"rating":0.95,"acs":217,"kast":88,"adr":134,"hs":20,"fk":1,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 6 and mm.map_order = 2 and mm.map_name = 'Corrode'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=k1BHRwoNn_A&t=23170s', detail_note = null
 where match_id = 6 and map_order = 3 and map_name = 'Lotus';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:winnable', 'lft', 'Neon', 14, 12, 2, 1.04, 275, 56, 170, 44, 3, 3, '{"atk":{"k":0,"d":4,"a":0,"rating":0.02,"acs":20,"kast":25,"adr":20,"hs":100,"fk":0,"fd":1},"def":{"k":14,"d":8,"a":2,"rating":1.41,"acs":361,"kast":67,"adr":220,"hs":43,"fk":3,"fd":2}}'),
  ('nt:tennn', 'lft', 'Hush', 7, 12, 1, 0.53, 132, 69, 90, 20, 1, 4, '{"atk":{"k":2,"d":4,"a":0,"rating":0.41,"acs":157,"kast":50,"adr":105,"hs":11,"fk":0,"fd":2},"def":{"k":5,"d":8,"a":1,"rating":0.57,"acs":124,"kast":75,"adr":85,"hs":25,"fk":1,"fd":2}}'),
  ('nt:anthem', 'lft', 'Fade', 6, 12, 3, 0.55, 121, 63, 84, 23, 1, 1, '{"atk":{"k":0,"d":4,"a":0,"rating":0.02,"acs":4,"kast":25,"adr":4,"hs":0,"fk":0,"fd":0},"def":{"k":6,"d":8,"a":3,"rating":0.76,"acs":160,"kast":75,"adr":110,"hs":24,"fk":1,"fd":1}}'),
  ('nt:fukuken', 'lft', 'Omen', 6, 12, 1, 0.52, 131, 50, 92, 27, 0, 1, '{"atk":{"k":3,"d":4,"a":0,"rating":0.67,"acs":217,"kast":25,"adr":153,"hs":43,"fk":0,"fd":0},"def":{"k":3,"d":8,"a":1,"rating":0.46,"acs":103,"kast":58,"adr":72,"hs":20,"fk":0,"fd":1}}'),
  ('nt:medusa', 'lft', 'Vyse', 5, 12, 1, 0.45, 109, 50, 75, 23, 1, 1, '{"atk":{"k":1,"d":4,"a":0,"rating":0.29,"acs":100,"kast":25,"adr":65,"hs":0,"fk":1,"fd":0},"def":{"k":4,"d":8,"a":1,"rating":0.5,"acs":113,"kast":58,"adr":78,"hs":33,"fk":0,"fd":1}}'),
  ('nt:hals', 'fennel', 'Viper', 16, 9, 6, 1.34, 261, 75, 203, 47, 3, 1, '{"atk":{"k":9,"d":8,"a":2,"rating":0.9,"acs":200,"kast":67,"adr":133,"hs":44,"fk":3,"fd":1},"def":{"k":7,"d":1,"a":4,"rating":2.68,"acs":446,"kast":100,"adr":412,"hs":50,"fk":0,"fd":0}}'),
  ('nt:yutaro', 'fennel', 'Veto', 13, 6, 5, 1.52, 216, 88, 135, 33, 3, 3, '{"atk":{"k":10,"d":6,"a":4,"rating":1.4,"acs":226,"kast":83,"adr":141,"hs":28,"fk":2,"fd":3},"def":{"k":3,"d":0,"a":1,"rating":1.9,"acs":187,"kast":100,"adr":116,"hs":57,"fk":1,"fd":0}}'),
  ('nt:magnyi', 'fennel', 'Neon', 12, 9, 3, 1.08, 188, 75, 118, 38, 2, 0, '{"atk":{"k":7,"d":7,"a":3,"rating":0.94,"acs":152,"kast":75,"adr":98,"hs":33,"fk":1,"fd":0},"def":{"k":5,"d":2,"a":0,"rating":1.5,"acs":298,"kast":75,"adr":178,"hs":44,"fk":1,"fd":0}}'),
  ('nt:muto', 'fennel', 'Fade', 11, 8, 4, 1.16, 177, 75, 127, 26, 0, 2, '{"atk":{"k":8,"d":6,"a":3,"rating":1.17,"acs":167,"kast":67,"adr":120,"hs":24,"fk":0,"fd":1},"def":{"k":3,"d":2,"a":1,"rating":1.15,"acs":208,"kast":100,"adr":150,"hs":33,"fk":0,"fd":1}}'),
  ('nt:joxjo', 'fennel', 'Omen', 8, 6, 5, 1.23, 145, 75, 94, 26, 2, 0, '{"atk":{"k":6,"d":5,"a":3,"rating":1.16,"acs":145,"kast":67,"adr":104,"hs":26,"fk":1,"fd":0},"def":{"k":2,"d":1,"a":2,"rating":1.41,"acs":149,"kast":100,"adr":62,"hs":25,"fk":1,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 6 and mm.map_order = 3 and mm.map_name = 'Lotus'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org・VLR.gg' where id = 6;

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

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:jremy', 'reject', 'Sage', 18, 14, 0, 1.3, 280, 63, 175, 37, 0, 3, '{"atk":{"k":7,"d":5,"a":0,"rating":1.51,"acs":283,"kast":57,"adr":176,"hs":39,"fk":0,"fd":0},"def":{"k":11,"d":9,"a":0,"rating":1.18,"acs":279,"kast":67,"adr":174,"hs":36,"fk":0,"fd":3}}'),
  ('nt:dep', 'reject', 'Chamber', 15, 15, 1, 0.99, 207, 74, 125, 32, 3, 2, '{"atk":{"k":6,"d":7,"a":0,"rating":0.73,"acs":227,"kast":71,"adr":116,"hs":44,"fk":2,"fd":0},"def":{"k":9,"d":8,"a":1,"rating":1.15,"acs":196,"kast":75,"adr":130,"hs":27,"fk":1,"fd":2}}'),
  ('nt:brian', 'reject', 'Sova', 10, 15, 3, 0.76, 168, 47, 111, 32, 2, 1, '{"atk":{"k":1,"d":5,"a":2,"rating":0.33,"acs":84,"kast":43,"adr":67,"hs":60,"fk":0,"fd":1},"def":{"k":9,"d":10,"a":1,"rating":1.01,"acs":218,"kast":50,"adr":137,"hs":26,"fk":2,"fd":0}}'),
  ('nt:yoshiii', 'reject', 'Omen', 10, 16, 6, 0.66, 174, 58, 115, 26, 2, 1, '{"atk":{"k":3,"d":6,"a":3,"rating":0.53,"acs":147,"kast":57,"adr":87,"hs":23,"fk":0,"fd":1},"def":{"k":7,"d":10,"a":3,"rating":0.73,"acs":191,"kast":58,"adr":131,"hs":27,"fk":2,"fd":0}}'),
  ('nt:pkm', 'reject', 'Neon', 7, 18, 3, 0.24, 109, 42, 68, 35, 2, 3, '{"atk":{"k":6,"d":6,"a":2,"rating":0.88,"acs":220,"kast":71,"adr":125,"hs":38,"fk":1,"fd":2},"def":{"k":1,"d":12,"a":1,"rating":0.02,"acs":45,"kast":25,"adr":35,"hs":29,"fk":1,"fd":1}}'),
  ('nt:seoldam', 'murash-gaming', 'Neon', 23, 13, 7, 1.62, 327, 89, 195, 27, 5, 3, '{"atk":{"k":16,"d":8,"a":3,"rating":1.67,"acs":339,"kast":83,"adr":196,"hs":36,"fk":4,"fd":2},"def":{"k":7,"d":5,"a":4,"rating":1.55,"acs":308,"kast":100,"adr":192,"hs":16,"fk":1,"fd":1}}'),
  ('nt:honeybunny', 'murash-gaming', 'Chamber', 21, 11, 2, 1.55, 302, 68, 195, 22, 4, 1, '{"atk":{"k":13,"d":7,"a":1,"rating":1.56,"acs":312,"kast":67,"adr":197,"hs":26,"fk":2,"fd":0},"def":{"k":8,"d":4,"a":1,"rating":1.53,"acs":287,"kast":71,"adr":193,"hs":14,"fk":2,"fd":1}}'),
  ('nt:caedye', 'murash-gaming', 'Omen', 13, 11, 8, 1.12, 187, 74, 123, 41, 0, 3, '{"atk":{"k":5,"d":7,"a":5,"rating":0.8,"acs":132,"kast":67,"adr":93,"hs":31,"fk":0,"fd":2},"def":{"k":8,"d":4,"a":3,"rating":1.67,"acs":281,"kast":86,"adr":175,"hs":50,"fk":0,"fd":1}}'),
  ('nt:mrtenzouez', 'murash-gaming', 'Fade', 12, 11, 5, 1.02, 168, 84, 116, 31, 0, 1, '{"atk":{"k":9,"d":6,"a":1,"rating":1.15,"acs":187,"kast":83,"adr":123,"hs":37,"fk":0,"fd":1},"def":{"k":3,"d":5,"a":4,"rating":0.8,"acs":136,"kast":86,"adr":104,"hs":20,"fk":0,"fd":0}}'),
  ('nt:xdll', 'murash-gaming', 'Sage', 9, 14, 6, 0.6, 145, 74, 111, 25, 1, 1, '{"atk":{"k":6,"d":9,"a":5,"rating":0.66,"acs":141,"kast":83,"adr":115,"hs":35,"fk":0,"fd":1},"def":{"k":3,"d":5,"a":1,"rating":0.5,"acs":153,"kast":57,"adr":104,"hs":13,"fk":1,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 7 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=zqI-Oubc4aM&t=5480s', detail_note = null
 where match_id = 7 and map_order = 2 and map_name = 'Summit';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:yoshiii', 'reject', 'Harbor', 11, 13, 6, 1.05, 205, 87, 122, 33, 1, 0, '{"atk":{"k":0,"d":3,"a":2,"rating":0.11,"acs":16,"kast":100,"adr":8,"hs":0,"fk":0,"fd":0},"def":{"k":11,"d":10,"a":4,"rating":1.29,"acs":253,"kast":83,"adr":151,"hs":35,"fk":1,"fd":0}}'),
  ('nt:dep', 'reject', 'Chamber', 9, 14, 2, 0.7, 175, 53, 105, 53, 1, 4, '{"atk":{"k":5,"d":2,"a":1,"rating":2.3,"acs":430,"kast":67,"adr":256,"hs":50,"fk":0,"fd":1},"def":{"k":4,"d":12,"a":1,"rating":0.3,"acs":112,"kast":50,"adr":67,"hs":57,"fk":1,"fd":3}}'),
  ('nt:jremy', 'reject', 'Sage', 8, 14, 3, 0.76, 187, 67, 130, 38, 0, 0, '{"atk":{"k":1,"d":3,"a":1,"rating":0.32,"acs":110,"kast":100,"adr":68,"hs":20,"fk":0,"fd":0},"def":{"k":7,"d":11,"a":2,"rating":0.86,"acs":207,"kast":58,"adr":145,"hs":43,"fk":0,"fd":0}}'),
  ('nt:pkm', 'reject', 'Neon', 8, 14, 3, 0.52, 161, 53, 97, 17, 2, 5, '{"atk":{"k":1,"d":3,"a":1,"rating":0.2,"acs":112,"kast":67,"adr":63,"hs":25,"fk":1,"fd":1},"def":{"k":7,"d":11,"a":2,"rating":0.59,"acs":174,"kast":50,"adr":106,"hs":15,"fk":1,"fd":4}}'),
  ('nt:brian', 'reject', 'Fade', 7, 15, 1, 0.4, 147, 40, 99, 39, 0, 2, '{"atk":{"k":3,"d":3,"a":0,"rating":0.85,"acs":245,"kast":67,"adr":146,"hs":40,"fk":0,"fd":0},"def":{"k":4,"d":12,"a":1,"rating":0.28,"acs":123,"kast":33,"adr":87,"hs":39,"fk":0,"fd":2}}'),
  ('nt:caedye', 'murash-gaming', 'Omen', 19, 7, 12, 1.84, 322, 93, 186, 24, 1, 1, '{"atk":{"k":14,"d":6,"a":9,"rating":1.69,"acs":294,"kast":92,"adr":181,"hs":31,"fk":1,"fd":1},"def":{"k":5,"d":1,"a":3,"rating":2.43,"acs":436,"kast":100,"adr":209,"hs":10,"fk":0,"fd":0}}'),
  ('nt:xdll', 'murash-gaming', 'Sage', 18, 8, 5, 1.45, 285, 80, 152, 29, 2, 1, '{"atk":{"k":15,"d":5,"a":4,"rating":1.59,"acs":294,"kast":83,"adr":153,"hs":39,"fk":2,"fd":0},"def":{"k":3,"d":3,"a":1,"rating":0.91,"acs":248,"kast":67,"adr":146,"hs":8,"fk":0,"fd":1}}'),
  ('nt:honeybunny', 'murash-gaming', 'Chamber', 14, 9, 3, 1.3, 256, 93, 148, 33, 5, 2, '{"atk":{"k":13,"d":7,"a":1,"rating":1.43,"acs":295,"kast":92,"adr":168,"hs":31,"fk":5,"fd":2},"def":{"k":1,"d":2,"a":2,"rating":0.79,"acs":101,"kast":100,"adr":69,"hs":40,"fk":0,"fd":0}}'),
  ('nt:mrtenzouez', 'murash-gaming', 'Fade', 10, 8, 6, 1.1, 181, 93, 112, 38, 1, 0, '{"atk":{"k":9,"d":6,"a":5,"rating":1.2,"acs":195,"kast":92,"adr":121,"hs":44,"fk":0,"fd":0},"def":{"k":1,"d":2,"a":1,"rating":0.7,"acs":128,"kast":100,"adr":80,"hs":25,"fk":1,"fd":0}}'),
  ('nt:seoldam', 'murash-gaming', 'Neon', 9, 11, 10, 0.91, 203, 93, 138, 19, 2, 0, '{"atk":{"k":5,"d":9,"a":8,"rating":0.73,"acs":151,"kast":100,"adr":111,"hs":13,"fk":1,"fd":0},"def":{"k":4,"d":2,"a":2,"rating":1.62,"acs":413,"kast":67,"adr":248,"hs":28,"fk":1,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 7 and mm.map_order = 2 and mm.map_name = 'Summit'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org・VLR.gg' where id = 7;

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

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:meteor', 'qt-dig', 'Chamber', 23, 14, 2, 1.34, 255, 73, 159, 38, 6, 4, '{"atk":{"k":12,"d":9,"a":2,"rating":1.26,"acs":264,"kast":75,"adr":155,"hs":43,"fk":4,"fd":2},"def":{"k":11,"d":5,"a":0,"rating":1.44,"acs":247,"kast":70,"adr":163,"hs":33,"fk":2,"fd":2}}'),
  ('nt:kippei', 'qt-dig', 'Omen', 16, 20, 12, 1.05, 227, 73, 146, 40, 2, 1, '{"atk":{"k":8,"d":10,"a":6,"rating":1.06,"acs":211,"kast":75,"adr":150,"hs":32,"fk":0,"fd":0},"def":{"k":8,"d":10,"a":6,"rating":1.03,"acs":248,"kast":70,"adr":142,"hs":53,"fk":2,"fd":1}}'),
  ('nt:tenten', 'qt-dig', 'Neon', 15, 20, 10, 0.74, 205, 77, 130, 22, 1, 3, '{"atk":{"k":8,"d":12,"a":6,"rating":0.55,"acs":187,"kast":67,"adr":117,"hs":25,"fk":1,"fd":2},"def":{"k":7,"d":8,"a":4,"rating":0.97,"acs":227,"kast":90,"adr":146,"hs":19,"fk":0,"fd":1}}'),
  ('nt:misaya', 'qt-dig', 'Fade', 12, 16, 7, 0.87, 165, 59, 108, 22, 1, 1, '{"atk":{"k":4,"d":9,"a":3,"rating":0.59,"acs":119,"kast":58,"adr":80,"hs":19,"fk":0,"fd":1},"def":{"k":8,"d":7,"a":4,"rating":1.21,"acs":221,"kast":60,"adr":143,"hs":25,"fk":1,"fd":0}}'),
  ('nt:yuran', 'qt-dig', 'Sage', 9, 17, 8, 0.62, 107, 59, 88, 28, 1, 2, '{"atk":{"k":6,"d":9,"a":6,"rating":0.85,"acs":126,"kast":67,"adr":93,"hs":33,"fk":1,"fd":1},"def":{"k":3,"d":8,"a":2,"rating":0.34,"acs":86,"kast":50,"adr":82,"hs":21,"fk":0,"fd":1}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 22, 17, 9, 1.3, 276, 82, 193, 43, 2, 2, '{"atk":{"k":13,"d":7,"a":4,"rating":1.83,"acs":357,"kast":90,"adr":223,"hs":48,"fk":1,"fd":0},"def":{"k":9,"d":10,"a":5,"rating":0.86,"acs":210,"kast":75,"adr":168,"hs":37,"fk":1,"fd":2}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 21, 15, 4, 1.23, 244, 68, 167, 31, 4, 3, '{"atk":{"k":8,"d":7,"a":1,"rating":1.1,"acs":206,"kast":60,"adr":119,"hs":30,"fk":3,"fd":2},"def":{"k":13,"d":8,"a":3,"rating":1.33,"acs":277,"kast":75,"adr":207,"hs":31,"fk":1,"fd":1}}'),
  ('nt:yamadatarono1', 'scarz', 'Chamber', 19, 11, 7, 1.47, 236, 82, 160, 19, 3, 2, '{"atk":{"k":9,"d":6,"a":5,"rating":1.46,"acs":270,"kast":80,"adr":190,"hs":18,"fk":1,"fd":0},"def":{"k":10,"d":5,"a":2,"rating":1.48,"acs":208,"kast":83,"adr":134,"hs":20,"fk":2,"fd":2}}'),
  ('nt:thiefy', 'scarz', 'Fade', 13, 15, 4, 0.84, 165, 77, 109, 17, 1, 1, '{"atk":{"k":5,"d":9,"a":0,"rating":0.31,"acs":123,"kast":70,"adr":79,"hs":29,"fk":0,"fd":1},"def":{"k":8,"d":6,"a":4,"rating":1.28,"acs":202,"kast":83,"adr":133,"hs":12,"fk":1,"fd":0}}'),
  ('nt:gray', 'scarz', 'Harbor', 12, 17, 19, 0.88, 183, 82, 122, 20, 1, 3, '{"atk":{"k":3,"d":8,"a":9,"rating":0.52,"acs":120,"kast":80,"adr":80,"hs":10,"fk":0,"fd":2},"def":{"k":9,"d":9,"a":10,"rating":1.18,"acs":237,"kast":83,"adr":157,"hs":27,"fk":1,"fd":1}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 8 and mm.map_order = 1 and mm.map_name = 'Summit'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"time"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=zqI-Oubc4aM&t=13490s', detail_note = null
 where match_id = 8 and map_order = 2 and map_name = 'Abyss';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:kippei', 'qt-dig', 'Astra', 21, 11, 11, 1.67, 223, 86, 155, 53, 2, 2, '{"atk":{"k":12,"d":6,"a":7,"rating":1.82,"acs":260,"kast":75,"adr":183,"hs":57,"fk":1,"fd":1},"def":{"k":9,"d":5,"a":4,"rating":1.49,"acs":181,"kast":100,"adr":120,"hs":47,"fk":1,"fd":1}}'),
  ('nt:meteor', 'qt-dig', 'Reyna', 21, 18, 6, 0.96, 263, 77, 170, 29, 3, 3, '{"atk":{"k":11,"d":10,"a":5,"rating":0.99,"acs":255,"kast":83,"adr":179,"hs":26,"fk":2,"fd":3},"def":{"k":10,"d":8,"a":1,"rating":0.93,"acs":275,"kast":70,"adr":159,"hs":37,"fk":1,"fd":0}}'),
  ('nt:yuran', 'qt-dig', 'Yoru', 16, 14, 4, 1.07, 188, 82, 128, 43, 2, 3, '{"atk":{"k":7,"d":9,"a":2,"rating":0.62,"acs":151,"kast":67,"adr":102,"hs":43,"fk":0,"fd":3},"def":{"k":9,"d":5,"a":2,"rating":1.61,"acs":234,"kast":100,"adr":160,"hs":44,"fk":2,"fd":0}}'),
  ('nt:tenten', 'qt-dig', 'Waylay', 14, 15, 7, 0.88, 169, 77, 103, 12, 1, 1, '{"atk":{"k":10,"d":9,"a":5,"rating":1.05,"acs":233,"kast":83,"adr":143,"hs":12,"fk":0,"fd":0},"def":{"k":4,"d":6,"a":2,"rating":0.68,"acs":92,"kast":70,"adr":56,"hs":11,"fk":1,"fd":1}}'),
  ('nt:misaya', 'qt-dig', 'Sova', 12, 18, 8, 0.67, 186, 77, 132, 14, 3, 2, '{"atk":{"k":2,"d":10,"a":2,"rating":0.19,"acs":66,"kast":58,"adr":53,"hs":9,"fk":1,"fd":1},"def":{"k":10,"d":8,"a":6,"rating":1.26,"acs":330,"kast":100,"adr":227,"hs":15,"fk":2,"fd":1}}'),
  ('nt:yamahamu', 'scarz', 'Yoru', 23, 18, 5, 1.29, 299, 82, 192, 45, 5, 5, '{"atk":{"k":9,"d":8,"a":3,"rating":1.12,"acs":259,"kast":80,"adr":172,"hs":36,"fk":1,"fd":4},"def":{"k":14,"d":10,"a":2,"rating":1.44,"acs":333,"kast":83,"adr":210,"hs":52,"fk":4,"fd":1}}'),
  ('nt:yamadatarono1', 'scarz', 'Cypher', 17, 16, 5, 1.14, 202, 68, 142, 30, 2, 0, '{"atk":{"k":10,"d":8,"a":4,"rating":1.3,"acs":265,"kast":70,"adr":155,"hs":27,"fk":0,"fd":0},"def":{"k":7,"d":8,"a":1,"rating":1,"acs":150,"kast":67,"adr":130,"hs":33,"fk":2,"fd":0}}'),
  ('nt:sacrifice', 'scarz', 'Waylay', 14, 17, 1, 0.88, 173, 68, 119, 38, 2, 2, '{"atk":{"k":7,"d":9,"a":0,"rating":0.69,"acs":177,"kast":60,"adr":107,"hs":45,"fk":1,"fd":1},"def":{"k":7,"d":8,"a":1,"rating":1.04,"acs":171,"kast":75,"adr":129,"hs":33,"fk":1,"fd":1}}'),
  ('nt:thiefy', 'scarz', 'Sova', 11, 15, 10, 0.9, 154, 68, 118, 21, 1, 3, '{"atk":{"k":4,"d":7,"a":2,"rating":0.79,"acs":133,"kast":50,"adr":94,"hs":6,"fk":0,"fd":1},"def":{"k":7,"d":8,"a":8,"rating":0.98,"acs":172,"kast":83,"adr":138,"hs":38,"fk":1,"fd":2}}'),
  ('nt:gray', 'scarz', 'Omen', 11, 18, 19, 0.76, 151, 73, 88, 24, 1, 1, '{"atk":{"k":2,"d":10,"a":4,"rating":0.05,"acs":78,"kast":50,"adr":49,"hs":11,"fk":1,"fd":1},"def":{"k":9,"d":8,"a":15,"rating":1.35,"acs":213,"kast":92,"adr":120,"hs":30,"fk":0,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 8 and mm.map_order = 2 and mm.map_name = 'Abyss'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"time"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=zqI-Oubc4aM&t=16680s', detail_note = 'Negitaku の記録が途中までのため、このマップのラウンド経緯・選手スタッツは VLR.gg の記録です。'
 where match_id = 8 and map_order = 3 and map_name = 'Corrode';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:meteor', 'qt-dig', 'Chamber', 24, 15, 4, 1.37, 288, 78, 180, 40, 6, 2, '{"atk":{"k":12,"d":9,"a":3,"rating":1.23,"acs":273,"kast":75,"adr":184,"hs":44,"fk":2,"fd":1},"def":{"k":12,"d":6,"a":1,"rating":1.54,"acs":305,"kast":82,"adr":176,"hs":35,"fk":4,"fd":1}}'),
  ('nt:tenten', 'qt-dig', 'Neon', 20, 17, 4, 1.03, 240, 61, 144, 28, 4, 3, '{"atk":{"k":8,"d":9,"a":3,"rating":0.85,"acs":200,"kast":58,"adr":125,"hs":17,"fk":0,"fd":3},"def":{"k":12,"d":8,"a":1,"rating":1.22,"acs":284,"kast":64,"adr":165,"hs":42,"fk":4,"fd":0}}'),
  ('nt:misaya', 'qt-dig', 'Fade', 17, 13, 10, 1.23, 213, 70, 137, 22, 1, 1, '{"atk":{"k":8,"d":7,"a":4,"rating":1.23,"acs":190,"kast":58,"adr":125,"hs":32,"fk":0,"fd":0},"def":{"k":9,"d":6,"a":6,"rating":1.24,"acs":240,"kast":82,"adr":151,"hs":16,"fk":1,"fd":1}}'),
  ('nt:yuran', 'qt-dig', 'Sage', 15, 15, 6, 0.86, 168, 74, 108, 37, 2, 3, '{"atk":{"k":5,"d":9,"a":2,"rating":0.54,"acs":123,"kast":50,"adr":85,"hs":55,"fk":2,"fd":3},"def":{"k":10,"d":6,"a":4,"rating":1.22,"acs":218,"kast":100,"adr":133,"hs":29,"fk":0,"fd":0}}'),
  ('nt:kippei', 'qt-dig', 'Omen', 7, 12, 18, 0.89, 107, 78, 73, 19, 0, 1, '{"atk":{"k":5,"d":8,"a":7,"rating":0.79,"acs":120,"kast":75,"adr":78,"hs":18,"fk":0,"fd":1},"def":{"k":2,"d":4,"a":11,"rating":1,"acs":94,"kast":82,"adr":67,"hs":21,"fk":0,"fd":0}}'),
  ('nt:yamadatarono1', 'scarz', 'Chamber', 18, 15, 1, 1.19, 222, 65, 147, 26, 5, 2, '{"atk":{"k":7,"d":8,"a":0,"rating":0.9,"acs":165,"kast":64,"adr":114,"hs":44,"fk":1,"fd":1},"def":{"k":11,"d":7,"a":1,"rating":1.46,"acs":275,"kast":67,"adr":177,"hs":20,"fk":4,"fd":1}}'),
  ('nt:thiefy', 'scarz', 'Fade', 17, 18, 3, 0.98, 224, 65, 139, 30, 3, 2, '{"atk":{"k":10,"d":10,"a":0,"rating":1.16,"acs":267,"kast":64,"adr":163,"hs":50,"fk":1,"fd":1},"def":{"k":7,"d":8,"a":3,"rating":0.82,"acs":185,"kast":67,"adr":118,"hs":15,"fk":2,"fd":1}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 15, 18, 3, 0.67, 164, 52, 107, 29, 1, 4, '{"atk":{"k":3,"d":9,"a":1,"rating":0.25,"acs":80,"kast":27,"adr":50,"hs":43,"fk":0,"fd":3},"def":{"k":12,"d":9,"a":2,"rating":1.06,"acs":242,"kast":75,"adr":159,"hs":25,"fk":1,"fd":1}}'),
  ('nt:gray', 'scarz', 'Omen', 13, 16, 10, 0.93, 175, 74, 103, 17, 0, 2, '{"atk":{"k":9,"d":8,"a":3,"rating":1.11,"acs":227,"kast":82,"adr":124,"hs":22,"fk":0,"fd":1},"def":{"k":4,"d":8,"a":7,"rating":0.77,"acs":128,"kast":67,"adr":83,"hs":11,"fk":0,"fd":1}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 9, 16, 4, 0.7, 114, 65, 70, 38, 1, 3, '{"atk":{"k":1,"d":10,"a":3,"rating":0.18,"acs":48,"kast":64,"adr":36,"hs":29,"fk":0,"fd":3},"def":{"k":8,"d":6,"a":1,"rating":1.17,"acs":175,"kast":67,"adr":101,"hs":43,"fk":1,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 8 and mm.map_order = 3 and mm.map_name = 'Corrode'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org・VLR.gg' where id = 8;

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

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:sacrifice', 'scarz', 'Neon', 19, 12, 7, 1.48, 300, 76, 212, 43, 3, 3, '{"atk":{"k":13,"d":9,"a":4,"rating":1.29,"acs":286,"kast":75,"adr":188,"hs":40,"fk":2,"fd":2},"def":{"k":6,"d":3,"a":3,"rating":1.92,"acs":338,"kast":80,"adr":271,"hs":50,"fk":1,"fd":1}}'),
  ('nt:yamahamu', 'scarz', 'Yoru', 15, 9, 9, 1.51, 228, 88, 164, 31, 3, 1, '{"atk":{"k":11,"d":7,"a":4,"rating":1.49,"acs":257,"kast":83,"adr":179,"hs":37,"fk":3,"fd":1},"def":{"k":4,"d":2,"a":5,"rating":1.58,"acs":162,"kast":100,"adr":129,"hs":13,"fk":0,"fd":0}}'),
  ('nt:yamadatarono1', 'scarz', 'Cypher', 14, 8, 4, 1.45, 217, 82, 146, 55, 2, 1, '{"atk":{"k":11,"d":6,"a":4,"rating":1.63,"acs":256,"kast":83,"adr":179,"hs":58,"fk":2,"fd":1},"def":{"k":3,"d":2,"a":0,"rating":1.01,"acs":125,"kast":80,"adr":66,"hs":40,"fk":0,"fd":0}}'),
  ('nt:gray', 'scarz', 'Omen', 14, 9, 14, 1.36, 223, 88, 147, 21, 3, 0, '{"atk":{"k":7,"d":6,"a":9,"rating":1.16,"acs":158,"kast":83,"adr":118,"hs":23,"fk":1,"fd":0},"def":{"k":7,"d":3,"a":5,"rating":1.84,"acs":382,"kast":100,"adr":217,"hs":18,"fk":2,"fd":0}}'),
  ('nt:thiefy', 'scarz', 'Sova', 12, 8, 8, 1.27, 197, 88, 137, 37, 1, 0, '{"atk":{"k":8,"d":5,"a":5,"rating":1.28,"acs":169,"kast":92,"adr":115,"hs":47,"fk":0,"fd":0},"def":{"k":4,"d":3,"a":3,"rating":1.26,"acs":266,"kast":80,"adr":189,"hs":25,"fk":1,"fd":0}}'),
  ('nt:popogachi', 'detonation-focusme', 'Sova', 12, 13, 3, 1, 204, 59, 121, 15, 0, 1, '{"atk":{"k":4,"d":5,"a":1,"rating":0.98,"acs":258,"kast":60,"adr":152,"hs":14,"fk":0,"fd":0},"def":{"k":8,"d":8,"a":2,"rating":1.01,"acs":182,"kast":58,"adr":108,"hs":15,"fk":0,"fd":1}}'),
  ('nt:minty', 'detonation-focusme', 'Cypher', 11, 14, 1, 0.74, 189, 59, 112, 35, 1, 2, '{"atk":{"k":5,"d":4,"a":0,"rating":1.02,"acs":242,"kast":60,"adr":137,"hs":27,"fk":0,"fd":1},"def":{"k":6,"d":10,"a":1,"rating":0.62,"acs":167,"kast":58,"adr":102,"hs":40,"fk":1,"fd":1}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 9, 16, 4, 0.61, 146, 53, 97, 36, 1, 1, '{"atk":{"k":2,"d":5,"a":1,"rating":0.6,"acs":130,"kast":40,"adr":97,"hs":33,"fk":0,"fd":0},"def":{"k":7,"d":11,"a":3,"rating":0.61,"acs":153,"kast":58,"adr":97,"hs":38,"fk":1,"fd":1}}'),
  ('nt:suggest', 'detonation-focusme', 'Phoenix', 8, 15, 3, 0.51, 141, 53, 98, 38, 2, 4, '{"atk":{"k":2,"d":5,"a":0,"rating":0.15,"acs":114,"kast":40,"adr":69,"hs":40,"fk":1,"fd":2},"def":{"k":6,"d":10,"a":3,"rating":0.66,"acs":153,"kast":58,"adr":111,"hs":38,"fk":1,"fd":2}}'),
  ('nt:gyen', 'detonation-focusme', 'Neon', 6, 16, 1, 0.21, 100, 47, 77, 13, 1, 4, '{"atk":{"k":0,"d":5,"a":0,"rating":0.02,"acs":12,"kast":20,"adr":12,"hs":0,"fk":0,"fd":1},"def":{"k":6,"d":11,"a":1,"rating":0.37,"acs":138,"kast":58,"adr":104,"hs":14,"fk":1,"fd":3}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 9 and mm.map_order = 1 and mm.map_name = 'Haven'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=L9HYrOqtjsI&t=5665s', detail_note = null
 where match_id = 9 and map_order = 2 and map_name = 'Corrode';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:yamadatarono1', 'scarz', 'Chamber', 25, 11, 1, 1.76, 295, 78, 196, 24, 5, 1, '{"atk":{"k":12,"d":7,"a":1,"rating":1.63,"acs":267,"kast":75,"adr":177,"hs":23,"fk":2,"fd":0},"def":{"k":13,"d":4,"a":0,"rating":1.91,"acs":326,"kast":82,"adr":217,"hs":27,"fk":3,"fd":1}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 23, 18, 8, 1.32, 305, 65, 211, 43, 4, 4, '{"atk":{"k":10,"d":12,"a":6,"rating":0.96,"acs":273,"kast":67,"adr":171,"hs":39,"fk":3,"fd":3},"def":{"k":13,"d":6,"a":2,"rating":1.7,"acs":341,"kast":64,"adr":254,"hs":47,"fk":1,"fd":1}}'),
  ('nt:thiefy', 'scarz', 'Fade', 13, 16, 5, 0.81, 160, 65, 112, 37, 1, 2, '{"atk":{"k":4,"d":9,"a":3,"rating":0.55,"acs":95,"kast":58,"adr":63,"hs":31,"fk":0,"fd":1},"def":{"k":9,"d":7,"a":2,"rating":1.11,"acs":233,"kast":73,"adr":166,"hs":41,"fk":1,"fd":1}}'),
  ('nt:gray', 'scarz', 'Omen', 10, 17, 8, 0.65, 116, 70, 81, 24, 2, 3, '{"atk":{"k":4,"d":10,"a":5,"rating":0.51,"acs":108,"kast":67,"adr":69,"hs":19,"fk":1,"fd":1},"def":{"k":6,"d":7,"a":3,"rating":0.8,"acs":126,"kast":73,"adr":93,"hs":28,"fk":1,"fd":2}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 10, 17, 1, 0.49, 107, 48, 84, 36, 1, 0, '{"atk":{"k":6,"d":10,"a":1,"rating":0.54,"acs":127,"kast":42,"adr":90,"hs":40,"fk":1,"fd":0},"def":{"k":4,"d":7,"a":0,"rating":0.43,"acs":87,"kast":55,"adr":77,"hs":31,"fk":0,"fd":0}}'),
  ('nt:suggest', 'detonation-focusme', 'Phoenix', 25, 14, 2, 1.56, 291, 61, 201, 27, 1, 1, '{"atk":{"k":11,"d":8,"a":0,"rating":1.58,"acs":285,"kast":55,"adr":197,"hs":26,"fk":1,"fd":0},"def":{"k":14,"d":6,"a":2,"rating":1.54,"acs":297,"kast":67,"adr":205,"hs":28,"fk":0,"fd":1}}'),
  ('nt:gyen', 'detonation-focusme', 'Neon', 19, 16, 4, 1.03, 221, 61, 127, 31, 6, 7, '{"atk":{"k":5,"d":9,"a":1,"rating":0.53,"acs":109,"kast":55,"adr":65,"hs":25,"fk":3,"fd":5},"def":{"k":14,"d":7,"a":3,"rating":1.49,"acs":324,"kast":67,"adr":184,"hs":33,"fk":3,"fd":2}}'),
  ('nt:minty', 'detonation-focusme', 'Vyse', 13, 16, 9, 0.94, 173, 70, 126, 31, 1, 2, '{"atk":{"k":6,"d":9,"a":3,"rating":0.81,"acs":180,"kast":55,"adr":124,"hs":31,"fk":1,"fd":1},"def":{"k":7,"d":7,"a":6,"rating":1.07,"acs":168,"kast":83,"adr":129,"hs":32,"fk":0,"fd":1}}'),
  ('nt:lakia', 'detonation-focusme', 'Omen', 12, 17, 13, 0.8, 152, 70, 86, 29, 1, 0, '{"atk":{"k":3,"d":10,"a":4,"rating":0.27,"acs":89,"kast":45,"adr":44,"hs":38,"fk":0,"fd":0},"def":{"k":9,"d":7,"a":9,"rating":1.29,"acs":212,"kast":92,"adr":125,"hs":27,"fk":1,"fd":0}}'),
  ('nt:popogachi', 'detonation-focusme', 'Fade', 10, 18, 12, 0.7, 134, 74, 91, 20, 1, 3, '{"atk":{"k":6,"d":9,"a":5,"rating":0.77,"acs":155,"kast":73,"adr":111,"hs":28,"fk":0,"fd":0},"def":{"k":4,"d":9,"a":7,"rating":0.63,"acs":115,"kast":75,"adr":73,"hs":12,"fk":1,"fd":3}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 9 and mm.map_order = 2 and mm.map_name = 'Corrode'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org・VLR.gg' where id = 9;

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

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:jremy', 'reject', 'Sage', 21, 13, 4, 1.43, 281, 57, 190, 43, 2, 1, '{"atk":{"k":8,"d":7,"a":2,"rating":1.09,"acs":251,"kast":44,"adr":169,"hs":39,"fk":1,"fd":1},"def":{"k":13,"d":6,"a":2,"rating":1.69,"acs":304,"kast":67,"adr":205,"hs":46,"fk":1,"fd":0}}'),
  ('nt:yoshiii', 'reject', 'Harbor', 20, 12, 9, 1.48, 245, 71, 161, 23, 1, 1, '{"atk":{"k":11,"d":4,"a":4,"rating":2.01,"acs":316,"kast":78,"adr":208,"hs":20,"fk":0,"fd":0},"def":{"k":9,"d":8,"a":5,"rating":1.09,"acs":193,"kast":67,"adr":125,"hs":27,"fk":1,"fd":1}}'),
  ('nt:brian', 'reject', 'Fade', 17, 15, 8, 1.12, 224, 71, 144, 33, 1, 4, '{"atk":{"k":8,"d":7,"a":4,"rating":1.14,"acs":253,"kast":67,"adr":155,"hs":41,"fk":0,"fd":3},"def":{"k":9,"d":8,"a":4,"rating":1.11,"acs":202,"kast":75,"adr":135,"hs":25,"fk":1,"fd":1}}'),
  ('nt:dep', 'reject', 'Neon', 15, 15, 5, 0.87, 200, 71, 134, 48, 2, 2, '{"atk":{"k":4,"d":7,"a":0,"rating":0.52,"acs":118,"kast":56,"adr":81,"hs":83,"fk":0,"fd":0},"def":{"k":11,"d":8,"a":5,"rating":1.13,"acs":263,"kast":83,"adr":174,"hs":41,"fk":2,"fd":2}}'),
  ('nt:pkm', 'reject', 'Chamber', 5, 16, 7, 0.31, 89, 67, 58, 20, 1, 6, '{"atk":{"k":2,"d":8,"a":5,"rating":0.2,"acs":104,"kast":67,"adr":68,"hs":20,"fk":0,"fd":4},"def":{"k":3,"d":8,"a":2,"rating":0.39,"acs":79,"kast":67,"adr":51,"hs":20,"fk":1,"fd":2}}'),
  ('nt:muto', 'fennel', 'Fade', 19, 15, 8, 1.36, 273, 71, 167, 31, 3, 1, '{"atk":{"k":12,"d":8,"a":5,"rating":1.55,"acs":299,"kast":75,"adr":191,"hs":25,"fk":0,"fd":0},"def":{"k":7,"d":7,"a":3,"rating":1.1,"acs":240,"kast":67,"adr":136,"hs":41,"fk":3,"fd":1}}'),
  ('nt:magnyi', 'fennel', 'Neon', 14, 19, 1, 0.69, 204, 52, 138, 32, 4, 4, '{"atk":{"k":12,"d":11,"a":0,"rating":1.05,"acs":295,"kast":50,"adr":187,"hs":31,"fk":2,"fd":4},"def":{"k":2,"d":8,"a":1,"rating":0.2,"acs":85,"kast":56,"adr":73,"hs":38,"fk":2,"fd":0}}'),
  ('nt:yutaro', 'fennel', 'Cypher', 13, 13, 4, 0.97, 193, 57, 137, 27, 4, 1, '{"atk":{"k":6,"d":8,"a":1,"rating":0.81,"acs":153,"kast":58,"adr":98,"hs":31,"fk":3,"fd":1},"def":{"k":7,"d":5,"a":3,"rating":1.19,"acs":247,"kast":56,"adr":189,"hs":24,"fk":1,"fd":0}}'),
  ('nt:hals', 'fennel', 'KAY/O', 13, 16, 15, 0.85, 181, 81, 126, 29, 0, 1, '{"atk":{"k":7,"d":9,"a":11,"rating":0.85,"acs":174,"kast":75,"adr":115,"hs":32,"fk":0,"fd":1},"def":{"k":6,"d":7,"a":4,"rating":0.85,"acs":190,"kast":89,"adr":140,"hs":26,"fk":0,"fd":0}}'),
  ('nt:joxjo', 'fennel', 'Harbor', 12, 15, 13, 1.02, 172, 81, 113, 33, 3, 0, '{"atk":{"k":1,"d":9,"a":9,"rating":0.5,"acs":78,"kast":75,"adr":56,"hs":6,"fk":1,"fd":0},"def":{"k":11,"d":6,"a":4,"rating":1.71,"acs":300,"kast":89,"adr":189,"hs":55,"fk":2,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 10 and mm.map_order = 1 and mm.map_name = 'Summit'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"time"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=L9HYrOqtjsI&t=14605s', detail_note = null
 where match_id = 10 and map_order = 2 and map_name = 'Haven';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:jremy', 'reject', 'Yoru', 28, 15, 6, 1.71, 321, 83, 195, 24, 7, 2, '{"atk":{"k":13,"d":10,"a":2,"rating":1.43,"acs":300,"kast":75,"adr":178,"hs":35,"fk":3,"fd":1},"def":{"k":15,"d":5,"a":4,"rating":1.98,"acs":344,"kast":92,"adr":212,"hs":15,"fk":4,"fd":1}}'),
  ('nt:yoshiii', 'reject', 'Killjoy', 20, 14, 5, 1.28, 236, 71, 155, 38, 1, 0, '{"atk":{"k":8,"d":9,"a":3,"rating":1.12,"acs":211,"kast":67,"adr":133,"hs":35,"fk":0,"fd":0},"def":{"k":12,"d":5,"a":2,"rating":1.44,"acs":261,"kast":75,"adr":177,"hs":41,"fk":1,"fd":0}}'),
  ('nt:pkm', 'reject', 'Omen', 16, 16, 7, 0.87, 158, 79, 87, 28, 0, 2, '{"atk":{"k":5,"d":9,"a":2,"rating":0.61,"acs":97,"kast":67,"adr":55,"hs":14,"fk":0,"fd":2},"def":{"k":11,"d":7,"a":5,"rating":1.13,"acs":219,"kast":92,"adr":120,"hs":36,"fk":0,"fd":0}}'),
  ('nt:dep', 'reject', 'Neon', 16, 17, 10, 0.97, 192, 75, 138, 33, 3, 3, '{"atk":{"k":9,"d":9,"a":2,"rating":0.92,"acs":190,"kast":58,"adr":123,"hs":33,"fk":0,"fd":2},"def":{"k":7,"d":8,"a":8,"rating":1.02,"acs":194,"kast":92,"adr":153,"hs":32,"fk":3,"fd":1}}'),
  ('nt:brian', 'reject', 'Sova', 7, 20, 7, 0.33, 100, 58, 74, 14, 3, 3, '{"atk":{"k":4,"d":12,"a":5,"rating":0.23,"acs":126,"kast":67,"adr":82,"hs":12,"fk":2,"fd":2},"def":{"k":3,"d":8,"a":2,"rating":0.43,"acs":75,"kast":50,"adr":67,"hs":18,"fk":1,"fd":1}}'),
  ('nt:hals', 'fennel', 'Yoru', 22, 18, 4, 1.15, 247, 71, 169, 22, 1, 6, '{"atk":{"k":8,"d":11,"a":2,"rating":0.77,"acs":191,"kast":58,"adr":138,"hs":27,"fk":0,"fd":3},"def":{"k":14,"d":7,"a":2,"rating":1.54,"acs":303,"kast":83,"adr":199,"hs":17,"fk":1,"fd":3}}'),
  ('nt:muto', 'fennel', 'Sova', 19, 16, 6, 1.19, 231, 75, 162, 26, 0, 1, '{"atk":{"k":9,"d":9,"a":2,"rating":1.13,"acs":226,"kast":67,"adr":151,"hs":25,"fk":0,"fd":1},"def":{"k":10,"d":7,"a":4,"rating":1.25,"acs":237,"kast":83,"adr":173,"hs":26,"fk":0,"fd":0}}'),
  ('nt:magnyi', 'fennel', 'Neon', 15, 20, 7, 0.79, 180, 75, 120, 25, 5, 3, '{"atk":{"k":4,"d":11,"a":3,"rating":0.39,"acs":119,"kast":50,"adr":81,"hs":24,"fk":2,"fd":3},"def":{"k":11,"d":9,"a":4,"rating":1.2,"acs":242,"kast":100,"adr":160,"hs":26,"fk":3,"fd":0}}'),
  ('nt:joxjo', 'fennel', 'Omen', 14, 18, 15, 0.93, 177, 63, 111, 23, 2, 3, '{"atk":{"k":4,"d":10,"a":11,"rating":0.73,"acs":118,"kast":58,"adr":72,"hs":12,"fk":0,"fd":1},"def":{"k":10,"d":8,"a":4,"rating":1.13,"acs":237,"kast":67,"adr":150,"hs":31,"fk":2,"fd":2}}'),
  ('nt:yutaro', 'fennel', 'Cypher', 12, 15, 5, 0.88, 145, 58, 102, 29, 2, 1, '{"atk":{"k":8,"d":7,"a":1,"rating":1.23,"acs":170,"kast":58,"adr":127,"hs":42,"fk":1,"fd":1},"def":{"k":4,"d":8,"a":4,"rating":0.53,"acs":121,"kast":58,"adr":76,"hs":16,"fk":1,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 10 and mm.map_order = 2 and mm.map_name = 'Haven'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org・VLR.gg' where id = 10;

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

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:yamadatarono1', 'scarz', 'Chamber', 23, 15, 2, 1.46, 266, 79, 175, 30, 6, 1, '{"atk":{"k":9,"d":7,"a":0,"rating":1.09,"acs":191,"kast":75,"adr":129,"hs":46,"fk":3,"fd":1},"def":{"k":14,"d":8,"a":2,"rating":1.82,"acs":343,"kast":83,"adr":221,"hs":21,"fk":3,"fd":0}}'),
  ('nt:gray', 'scarz', 'Omen', 19, 16, 8, 1.05, 215, 79, 142, 32, 3, 2, '{"atk":{"k":9,"d":7,"a":6,"rating":1.18,"acs":216,"kast":92,"adr":152,"hs":28,"fk":1,"fd":0},"def":{"k":10,"d":9,"a":2,"rating":0.93,"acs":214,"kast":67,"adr":132,"hs":38,"fk":2,"fd":2}}'),
  ('nt:sacrifice', 'scarz', 'Neon', 18, 21, 8, 0.87, 211, 88, 151, 29, 5, 1, '{"atk":{"k":8,"d":12,"a":4,"rating":0.61,"acs":187,"kast":92,"adr":142,"hs":45,"fk":2,"fd":1},"def":{"k":10,"d":9,"a":4,"rating":1.12,"acs":236,"kast":83,"adr":160,"hs":21,"fk":3,"fd":0}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 16, 12, 10, 1.24, 194, 75, 145, 40, 1, 1, '{"atk":{"k":13,"d":5,"a":8,"rating":1.81,"acs":304,"kast":83,"adr":231,"hs":39,"fk":1,"fd":0},"def":{"k":3,"d":7,"a":2,"rating":0.67,"acs":85,"kast":67,"adr":59,"hs":44,"fk":0,"fd":1}}'),
  ('nt:thiefy', 'scarz', 'Fade', 15, 18, 12, 0.94, 182, 83, 127, 29, 2, 2, '{"atk":{"k":11,"d":9,"a":7,"rating":1.27,"acs":253,"kast":92,"adr":153,"hs":40,"fk":2,"fd":1},"def":{"k":4,"d":9,"a":5,"rating":0.61,"acs":112,"kast":75,"adr":100,"hs":17,"fk":0,"fd":1}}'),
  ('nt:brian', 'reject', 'Sova', 21, 17, 4, 1.19, 230, 79, 157, 36, 1, 3, '{"atk":{"k":9,"d":7,"a":1,"rating":1.16,"acs":190,"kast":75,"adr":125,"hs":39,"fk":1,"fd":2},"def":{"k":12,"d":10,"a":3,"rating":1.22,"acs":271,"kast":83,"adr":190,"hs":33,"fk":0,"fd":1}}'),
  ('nt:yoshiii', 'reject', 'Chamber', 18, 17, 1, 0.96, 210, 67, 128, 21, 3, 1, '{"atk":{"k":13,"d":7,"a":0,"rating":1.34,"acs":292,"kast":83,"adr":180,"hs":16,"fk":1,"fd":0},"def":{"k":5,"d":10,"a":1,"rating":0.58,"acs":128,"kast":50,"adr":76,"hs":30,"fk":2,"fd":1}}'),
  ('nt:jremy', 'reject', 'Sage', 16, 20, 7, 0.81, 195, 79, 124, 44, 0, 4, '{"atk":{"k":6,"d":10,"a":4,"rating":0.58,"acs":142,"kast":75,"adr":94,"hs":36,"fk":0,"fd":1},"def":{"k":10,"d":10,"a":3,"rating":1.05,"acs":250,"kast":83,"adr":153,"hs":48,"fk":0,"fd":3}}'),
  ('nt:dep', 'reject', 'Neon', 15, 20, 7, 0.76, 188, 75, 125, 36, 3, 6, '{"atk":{"k":9,"d":9,"a":7,"rating":0.96,"acs":217,"kast":75,"adr":137,"hs":36,"fk":2,"fd":4},"def":{"k":6,"d":11,"a":0,"rating":0.56,"acs":160,"kast":75,"adr":113,"hs":35,"fk":1,"fd":2}}'),
  ('nt:pkm', 'reject', 'Omen', 12, 17, 13, 0.85, 145, 63, 105, 26, 0, 3, '{"atk":{"k":5,"d":8,"a":5,"rating":0.74,"acs":117,"kast":58,"adr":102,"hs":12,"fk":0,"fd":1},"def":{"k":7,"d":9,"a":8,"rating":0.96,"acs":174,"kast":67,"adr":109,"hs":50,"fk":0,"fd":2}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 11 and mm.map_order = 1 and mm.map_name = 'Sunset'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":1,"side":"def","how":"time"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=L9HYrOqtjsI&t=25000s', detail_note = null
 where match_id = 11 and map_order = 2 and map_name = 'Haven';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:sacrifice', 'scarz', 'Neon', 19, 19, 8, 0.99, 237, 70, 149, 35, 6, 2, '{"atk":{"k":7,"d":10,"a":3,"rating":0.65,"acs":140,"kast":50,"adr":99,"hs":53,"fk":0,"fd":0},"def":{"k":12,"d":9,"a":5,"rating":1.37,"acs":345,"kast":91,"adr":204,"hs":26,"fk":6,"fd":2}}'),
  ('nt:thiefy', 'scarz', 'Sova', 18, 15, 6, 1.22, 214, 65, 159, 25, 2, 0, '{"atk":{"k":9,"d":8,"a":4,"rating":1.21,"acs":214,"kast":67,"adr":157,"hs":13,"fk":1,"fd":0},"def":{"k":9,"d":7,"a":2,"rating":1.23,"acs":216,"kast":64,"adr":162,"hs":40,"fk":1,"fd":0}}'),
  ('nt:gray', 'scarz', 'Omen', 16, 15, 7, 1.04, 198, 70, 134, 26, 1, 3, '{"atk":{"k":9,"d":8,"a":6,"rating":1.2,"acs":226,"kast":67,"adr":152,"hs":20,"fk":1,"fd":2},"def":{"k":7,"d":7,"a":1,"rating":0.87,"acs":168,"kast":73,"adr":114,"hs":38,"fk":0,"fd":1}}'),
  ('nt:yamadatarono1', 'scarz', 'Cypher', 14, 18, 4, 0.67, 172, 74, 111, 45, 5, 1, '{"atk":{"k":9,"d":11,"a":1,"rating":0.67,"acs":216,"kast":83,"adr":139,"hs":44,"fk":4,"fd":1},"def":{"k":5,"d":7,"a":3,"rating":0.67,"acs":125,"kast":64,"adr":80,"hs":45,"fk":1,"fd":0}}'),
  ('nt:yamahamu', 'scarz', 'Yoru', 13, 17, 4, 0.73, 159, 70, 112, 24, 2, 1, '{"atk":{"k":6,"d":10,"a":1,"rating":0.57,"acs":139,"kast":67,"adr":95,"hs":31,"fk":2,"fd":1},"def":{"k":7,"d":7,"a":3,"rating":0.91,"acs":182,"kast":73,"adr":130,"hs":21,"fk":0,"fd":0}}'),
  ('nt:brian', 'reject', 'Sova', 23, 15, 7, 1.55, 271, 78, 179, 24, 0, 0, '{"atk":{"k":15,"d":7,"a":3,"rating":1.94,"acs":372,"kast":82,"adr":220,"hs":20,"fk":0,"fd":0},"def":{"k":8,"d":8,"a":4,"rating":1.19,"acs":180,"kast":75,"adr":141,"hs":33,"fk":0,"fd":0}}'),
  ('nt:jremy', 'reject', 'Yoru', 18, 19, 4, 0.87, 210, 57, 127, 23, 5, 7, '{"atk":{"k":6,"d":9,"a":3,"rating":0.66,"acs":160,"kast":55,"adr":112,"hs":27,"fk":2,"fd":1},"def":{"k":12,"d":10,"a":1,"rating":1.06,"acs":257,"kast":58,"adr":141,"hs":21,"fk":3,"fd":6}}'),
  ('nt:yoshiii', 'reject', 'Killjoy', 16, 14, 5, 1.14, 188, 78, 146, 28, 1, 2, '{"atk":{"k":7,"d":6,"a":1,"rating":1.04,"acs":136,"kast":82,"adr":104,"hs":35,"fk":0,"fd":1},"def":{"k":9,"d":8,"a":4,"rating":1.22,"acs":236,"kast":75,"adr":185,"hs":25,"fk":1,"fd":1}}'),
  ('nt:dep', 'reject', 'Neon', 16, 17, 5, 0.91, 198, 70, 125, 24, 0, 6, '{"atk":{"k":4,"d":9,"a":2,"rating":0.44,"acs":112,"kast":55,"adr":70,"hs":21,"fk":0,"fd":5},"def":{"k":12,"d":8,"a":3,"rating":1.35,"acs":279,"kast":83,"adr":176,"hs":25,"fk":0,"fd":1}}'),
  ('nt:pkm', 'reject', 'Omen', 11, 15, 12, 0.88, 149, 83, 99, 31, 1, 1, '{"atk":{"k":5,"d":9,"a":4,"rating":0.71,"acs":153,"kast":73,"adr":103,"hs":35,"fk":1,"fd":1},"def":{"k":6,"d":6,"a":8,"rating":1.04,"acs":147,"kast":92,"adr":94,"hs":28,"fk":0,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 11 and mm.map_order = 2 and mm.map_name = 'Haven'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.match_maps set rounds = '[{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"elim"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"atk","how":"boom"},{"w":1,"side":"atk","how":"elim"},{"w":2,"side":"def","how":"defuse"},{"w":2,"side":"def","how":"defuse"},{"w":1,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"boom"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"defuse"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"},{"w":2,"side":"atk","how":"elim"},{"w":1,"side":"def","how":"elim"}]'::jsonb, vod_url = 'https://www.youtube.com/watch?v=L9HYrOqtjsI&t=28265s', detail_note = null
 where match_id = 11 and map_order = 3 and map_name = 'Summit';

insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,
  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)
select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,
  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb
from (values
  ('nt:sacrifice', 'scarz', 'Neon', 23, 16, 5, 1.19, 265, 83, 170, 44, 3, 4, '{"atk":{"k":13,"d":9,"a":3,"rating":1.17,"acs":276,"kast":83,"adr":172,"hs":38,"fk":3,"fd":3},"def":{"k":10,"d":7,"a":2,"rating":1.21,"acs":253,"kast":82,"adr":167,"hs":50,"fk":0,"fd":1}}'),
  ('nt:thiefy', 'scarz', 'Fade', 22, 19, 13, 1.2, 292, 83, 184, 26, 2, 1, '{"atk":{"k":9,"d":9,"a":8,"rating":0.9,"acs":237,"kast":83,"adr":151,"hs":33,"fk":0,"fd":0},"def":{"k":13,"d":10,"a":5,"rating":1.52,"acs":353,"kast":82,"adr":220,"hs":22,"fk":2,"fd":1}}'),
  ('nt:yamahamu', 'scarz', 'Sage', 19, 15, 2, 1.06, 211, 74, 128, 44, 2, 0, '{"atk":{"k":11,"d":7,"a":2,"rating":1.34,"acs":216,"kast":67,"adr":134,"hs":42,"fk":0,"fd":0},"def":{"k":8,"d":8,"a":0,"rating":0.75,"acs":207,"kast":82,"adr":121,"hs":47,"fk":2,"fd":0}}'),
  ('nt:gray', 'scarz', 'Harbor', 18, 15, 12, 1.25, 229, 78, 141, 42, 1, 0, '{"atk":{"k":11,"d":8,"a":4,"rating":1.46,"acs":274,"kast":75,"adr":170,"hs":58,"fk":0,"fd":0},"def":{"k":7,"d":7,"a":8,"rating":1.02,"acs":180,"kast":82,"adr":110,"hs":26,"fk":1,"fd":0}}'),
  ('nt:yamadatarono1', 'scarz', 'Chamber', 14, 13, 2, 0.88, 171, 78, 100, 25, 6, 4, '{"atk":{"k":8,"d":7,"a":1,"rating":0.95,"acs":184,"kast":75,"adr":104,"hs":22,"fk":3,"fd":3},"def":{"k":6,"d":6,"a":1,"rating":0.8,"acs":157,"kast":82,"adr":95,"hs":29,"fk":3,"fd":1}}'),
  ('nt:jremy', 'reject', 'Sage', 26, 16, 3, 1.45, 296, 74, 190, 48, 1, 1, '{"atk":{"k":19,"d":6,"a":2,"rating":2.28,"acs":430,"kast":82,"adr":272,"hs":59,"fk":0,"fd":0},"def":{"k":7,"d":10,"a":1,"rating":0.7,"acs":174,"kast":67,"adr":115,"hs":32,"fk":1,"fd":1}}'),
  ('nt:brian', 'reject', 'Fade', 16, 20, 14, 1.06, 211, 74, 146, 23, 2, 1, '{"atk":{"k":10,"d":9,"a":6,"rating":1.34,"acs":249,"kast":73,"adr":159,"hs":21,"fk":2,"fd":1},"def":{"k":6,"d":11,"a":8,"rating":0.8,"acs":177,"kast":75,"adr":135,"hs":25,"fk":0,"fd":0}}'),
  ('nt:dep', 'reject', 'Neon', 15, 20, 4, 0.76, 199, 57, 134, 19, 3, 5, '{"atk":{"k":1,"d":11,"a":3,"rating":0.02,"acs":53,"kast":45,"adr":42,"hs":0,"fk":0,"fd":4},"def":{"k":14,"d":9,"a":1,"rating":1.59,"acs":333,"kast":67,"adr":219,"hs":23,"fk":3,"fd":1}}'),
  ('nt:pkm', 'reject', 'Chamber', 13, 21, 2, 0.51, 151, 52, 97, 37, 3, 7, '{"atk":{"k":7,"d":10,"a":2,"rating":0.6,"acs":181,"kast":64,"adr":112,"hs":25,"fk":1,"fd":3},"def":{"k":6,"d":11,"a":0,"rating":0.43,"acs":125,"kast":42,"adr":83,"hs":57,"fk":2,"fd":4}}'),
  ('nt:yoshiii', 'reject', 'Harbor', 8, 19, 16, 0.6, 118, 74, 69, 48, 0, 0, '{"atk":{"k":1,"d":8,"a":6,"rating":0.42,"acs":54,"kast":73,"adr":32,"hs":50,"fk":0,"fd":0},"def":{"k":7,"d":11,"a":10,"rating":0.76,"acs":177,"kast":75,"adr":102,"hs":47,"fk":0,"fd":0}}')
) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)
join public.match_maps mm on mm.match_id = 11 and mm.map_order = 3 and mm.map_name = 'Summit'
join public.players p on p.source_id = v.src
on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,
  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,
  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,
  sides = excluded.sides;

update public.matches set stats_source = 'Negitaku.org・VLR.gg' where id = 11;

commit;
