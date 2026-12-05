-- =====================================================================
-- seed-live.sql — 2027 VCT Pacific Kickoff Japan Qualifier: Playoffs + Finals bracket.
-- Needs 0007_live.sql. Run in the SQL Editor (or psql). Safe to run more than once:
-- existing rows are never overwritten (on conflict do nothing / routing only where empty),
-- so results you enter later in /admin/live stay as they are.
--
-- Facts come ONLY from our own data (data/japan.json, data/news/2026-11-30-japan-playoffs-bracket,
-- 2026-12-02-japan-playoffs-day1, 2026-12-03-japan-playoffs-day2): team names, series scores,
-- map names and map scores, dates and JST start times. Nothing from VLR.gg. No player stats.
--   * 12/2–12/3 start times were not published in our data → time_tbd (date only).
--   * Results from 12/4 on are not in our data → those matches stay 'upcoming' (fill them in /admin/live).
--   * Map picks are not in our data → picked_by stays empty.
--   * Lower round 2 pairing (which upper-semifinal loser meets which lower round 1 winner) was not in our
--     data: the routing below uses the usual cross-over (loser of upper SF 1 → lower R2 match 2).
--     Check it against the official bracket before finishing the 12/5 matches, and change it in
--     /admin/live (試合の編集 → 敗者の行き先) if it differs.
-- =====================================================================

begin;

insert into public.tournaments
  (slug, name, name_ja, short_name, region, tier, start_date, end_date, status, source, source_id,
   location, summary, stages, stream_urls, display_order, is_featured)
values
  ('kickoff-2027-japan-qualifier',
   '2027 VCT Pacific Kickoff Japan Qualifier',
   'Pacific Kickoff 日本予選',
   '日本予選',
   'Japan', 'qualifier', '2026-11-22', '2026-12-12', 'live', 'manual', 'kickoff-2027-japan-qualifier',
   'Playoffs：オンライン / Finals：シアターGロッソ(東京)',
   '優勝した1チームだけが、1月のPacific Kickoff(バンコク)に出場できます。',
   '[{"key":"playoffs","label":"Playoffs・Finals","format":"double_elim"}]'::jsonb,
   '[{"name":"VALORANT JAPAN (Twitch)","platform":"twitch","url":"https://www.twitch.tv/valorant_jpn"},
     {"name":"VALORANT JAPAN (YouTube)","platform":"youtube","url":"https://www.youtube.com/@VALORANTjp"}]'::jsonb,
   10, true)
on conflict (source, source_id) do nothing;

-- matches: (source_id, round_label, side, round, slot, number, best_of, t1 slug, t1 name, t2 slug, t2 name,
--           score1, score2, status, start_time, time_tbd, note)
insert into public.matches
  (tournament_id, stage, round_label, bracket_side, bracket_round, bracket_slot, match_number, best_of,
   team1_slug, team1_name, team2_slug, team2_name, score1, score2, status, start_time, time_tbd, note,
   source, source_id)
select t.id, 'playoffs', v.round_label, v.side, v.rnd, v.slot, v.num, v.bo,
       v.t1s, v.t1n, v.t2s, v.t2n, v.s1, v.s2, v.status, v.start_time::timestamptz, v.tbd, v.note,
       'manual', v.sid
from public.tournaments t
cross join (values
  -- upper round 1 (12/2, 12/3) — finished
  ('jpq27-ub1-1', 'アッパー1回戦',   'upper', 1, 1, null::int, 3, 'amenochihare',       '雨のち晴れ',         'reject',        'REJECT',        0, 2, 'finished', '2026-12-02 00:00+09', true,  null),
  ('jpq27-ub1-2', 'アッパー1回戦',   'upper', 1, 2, null,      3, 'detonation-focusme', 'DetonatioN FocusMe', 'murash-gaming', 'MURASH GAMING', 1, 2, 'finished', '2026-12-02 00:00+09', true,  null),
  ('jpq27-ub1-3', 'アッパー1回戦',   'upper', 1, 3, null,      3, 'qt-dig',             'QT DIG∞',            'lft',           'LFT',           2, 1, 'finished', '2026-12-03 00:00+09', true,  null),
  ('jpq27-ub1-4', 'アッパー1回戦',   'upper', 1, 4, null,      3, 'fennel',             'FENNEL',             'scarz',         'SCARZ',         1, 2, 'finished', '2026-12-03 00:00+09', true,  null),
  -- lower round 1 (12/4) — result not in our data yet
  ('jpq27-lb1-1', 'ローワー1回戦',   'lower', 1, 1, null,      3, 'amenochihare',       '雨のち晴れ',         'detonation-focusme', 'DetonatioN FocusMe', null, null, 'upcoming', '2026-12-04 16:00+09', false, '負けたチームは敗退'),
  ('jpq27-lb1-2', 'ローワー1回戦',   'lower', 1, 2, null,      3, 'lft',                'LFT',                'fennel',        'FENNEL',        null, null, 'upcoming', '2026-12-04 19:00+09', false, '負けたチームは敗退'),
  -- upper semifinals (12/5)
  ('jpq27-ub2-1', 'アッパー準決勝',  'upper', 2, 1, null,      3, 'reject',             'REJECT',             'murash-gaming', 'MURASH GAMING', null, null, 'upcoming', '2026-12-05 16:00+09', false, '勝ったチームはFinals進出'),
  ('jpq27-ub2-2', 'アッパー準決勝',  'upper', 2, 2, null,      3, 'qt-dig',             'QT DIG∞',            'scarz',         'SCARZ',         null, null, 'upcoming', '2026-12-05 19:00+09', false, '勝ったチームはFinals進出'),
  -- lower rounds 2–3 (12/6)
  ('jpq27-lb2-1', 'ローワー2回戦',   'lower', 2, 1, null,      3, null, null, null, null, null, null, 'upcoming', '2026-12-06 13:00+09', false, null),
  ('jpq27-lb2-2', 'ローワー2回戦',   'lower', 2, 2, null,      3, null, null, null, null, null, null, 'upcoming', '2026-12-06 16:00+09', false, null),
  ('jpq27-lb3-1', 'ローワー3回戦',   'lower', 3, 1, 11,        3, null, null, null, null, null, null, 'upcoming', '2026-12-06 19:00+09', false, '勝ったチームはFinals進出'),
  -- Finals at Theatre G-Rosso (12/11–12)
  ('jpq27-ub3-1', 'アッパー決勝',    'upper', 3, 1, null,      3, null, null, null, null, null, null, 'upcoming', '2026-12-11 13:00+09', false, 'Finals・シアターGロッソ'),
  ('jpq27-lb4-1', 'ローワー決勝',    'lower', 4, 1, null,      3, null, null, null, null, null, null, 'upcoming', '2026-12-11 17:00+09', false, 'Finals・シアターGロッソ'),
  ('jpq27-gf-1',  'グランドファイナル', 'final', 1, 1, null,   5, null, null, null, null, null, null, 'upcoming', '2026-12-12 14:00+09', false, 'Finals・シアターGロッソ。優勝チームがPacific Kickoffへ')
) as v(sid, round_label, side, rnd, slot, num, bo, t1s, t1n, t2s, t2n, s1, s2, status, start_time, tbd, note)
where t.source = 'manual' and t.source_id = 'kickoff-2027-japan-qualifier'
on conflict (source, source_id) do nothing;

-- maps of the finished matches (score1 = team1 of the match)
insert into public.match_maps (match_id, map_order, map_name, score1, score2, status)
select m.id, v.ord, v.map_name, v.s1, v.s2, 'finished'
from (values
  ('jpq27-ub1-1', 1, 'Sunset',  7, 13),
  ('jpq27-ub1-1', 2, 'Lotus',  11, 13),
  ('jpq27-ub1-2', 1, 'Sunset', 13, 15),
  ('jpq27-ub1-2', 2, 'Abyss',  13, 11),
  ('jpq27-ub1-2', 3, 'Lotus',   5, 13),
  ('jpq27-ub1-3', 1, 'Haven',  10, 13),
  ('jpq27-ub1-3', 2, 'Lotus',  13, 11),
  ('jpq27-ub1-3', 3, 'Corrode', 13, 2),
  ('jpq27-ub1-4', 1, 'Summit', 13, 10),
  ('jpq27-ub1-4', 2, 'Abyss',   9, 13),
  ('jpq27-ub1-4', 3, 'Sunset',  9, 13)
) as v(sid, ord, map_name, s1, s2)
join public.matches m on m.source = 'manual' and m.source_id = v.sid
on conflict (match_id, map_order) do nothing;

-- routing: winner → (next, slot), loser → (next, slot). Only where not set yet.
with r(sid, win_sid, win_slot, lose_sid, lose_slot) as (values
  ('jpq27-ub1-1', 'jpq27-ub2-1', 1, 'jpq27-lb1-1', 1),
  ('jpq27-ub1-2', 'jpq27-ub2-1', 2, 'jpq27-lb1-1', 2),
  ('jpq27-ub1-3', 'jpq27-ub2-2', 1, 'jpq27-lb1-2', 1),
  ('jpq27-ub1-4', 'jpq27-ub2-2', 2, 'jpq27-lb1-2', 2),
  ('jpq27-lb1-1', 'jpq27-lb2-1', 2, null, null),
  ('jpq27-lb1-2', 'jpq27-lb2-2', 2, null, null),
  ('jpq27-ub2-1', 'jpq27-ub3-1', 1, 'jpq27-lb2-2', 1),   -- cross-over (see header)
  ('jpq27-ub2-2', 'jpq27-ub3-1', 2, 'jpq27-lb2-1', 1),
  ('jpq27-lb2-1', 'jpq27-lb3-1', 1, null, null),
  ('jpq27-lb2-2', 'jpq27-lb3-1', 2, null, null),
  ('jpq27-lb3-1', 'jpq27-lb4-1', 1, null, null),         -- Match 11 winner vs upper final loser
  ('jpq27-ub3-1', 'jpq27-gf-1',  1, 'jpq27-lb4-1', 2),
  ('jpq27-lb4-1', 'jpq27-gf-1',  2, null, null)
)
update public.matches m
   set next_match_id = w.id, next_match_slot = r.win_slot,
       loser_next_match_id = l.id, loser_next_match_slot = case when l.id is null then null else r.lose_slot end
  from r
  join public.matches w on w.source = 'manual' and w.source_id = r.win_sid
  left join public.matches l on l.source = 'manual' and l.source_id = r.lose_sid
 where m.source = 'manual' and m.source_id = r.sid
   and m.next_match_id is null and m.loser_next_match_id is null;

commit;
