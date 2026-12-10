-- =====================================================================
-- seed-redbull-home-ground-2026.sql — Red Bull Home Ground 2026(ロサンゼルス、日本時間 2026-12-11〜14)
-- Needs 0007_live.sql. Run in the SQL Editor. Safe to run more than once: existing rows are never overwritten,
-- so results entered later in /admin/live stay as they are.
--
-- 出典: VLR.gg の日程(中部時間 → 日本時間 +15時間)、ZETA DIVISION の4試合はネタ拓の日本時間と一致を確認。
-- グループ分けはネタ拓・VLR.gg(ZETA = Group Sage)。チーム紹介・未定事項は data/tournaments.json。
--   * グループ:5チーム×2組の総当たり、Bo3(ネタ拓)。
--   * プレーオフ:VLR.gg の枠(準々決勝2・準決勝2・決勝)をそのまま登録。進出チーム数・組み合わせ・Bo は未発表
--     → 対戦カードは空(未定)、best_of も空。勝者の行き先だけ 準々決勝1→準決勝1(下側)、準々決勝2→準決勝2(下側)、
--     準決勝→決勝。公式の表が出たら /admin/live で直してください(4チーム制なら準々決勝の2試合を削除)。
-- =====================================================================

begin;

insert into public.tournaments
  (slug, name, name_ja, short_name, region, tier, start_date, end_date, status, source, source_id,
   location, summary, stages, stream_urls, display_order, is_featured)
values
  ('red-bull-home-ground-2026', 'Red Bull Home Ground 2026', 'Red Bull Home Ground 2026', 'Home Ground', 'International', 'offseason', '2026-12-11', '2026-12-14', 'live', 'manual', 'red-bull-home-ground-2026', 'ロサンゼルス(アメリカ)', 'Red Bull主催の招待制オフシーズン大会。世界の10チームが参加し、日本からはZETA DIVISIONが出場します。',
   '[{"key":"group-sage","label":"Group Sage","format":"group"},{"key":"group-brimstone","label":"Group Brimstone","format":"group"},{"key":"playoffs","label":"プレーオフ","format":"single_elim"}]'::jsonb,
   '[{"name":"Red Bull Gaming JP (Twitch)","platform":"twitch","url":"https://www.twitch.tv/redbulljp"},{"name":"Red Bull Gaming JP (YouTube)","platform":"youtube","url":"https://www.youtube.com/@RedBullPlay283"}]'::jsonb,
   5, true)
on conflict (source, source_id) do nothing;

insert into public.matches (tournament_id, stage, round_label, bracket_side, bracket_round, bracket_slot, best_of, team1_slug, team1_name, team2_slug, team2_name, status, start_time, time_tbd, note, source, source_id)
select t.id, v.stage, v.round_label, v.bracket_side, v.bracket_round, v.bracket_slot, v.best_of, v.team1_slug, v.team1_name, v.team2_slug, v.team2_name, v.status, v.start_time::timestamptz, v.time_tbd, v.note, v.source, v.source_id
from public.tournaments t
cross join (values
  ('group-sage', '1日目', null, 1::smallint, 1::smallint, 3::smallint, null, 'LOUD', null, 'Sentinels', 'upcoming', '2026-12-10T18:00:00.000Z', false, null, 'manual', 'rbhg26-sage-1'),
  ('group-sage', '1日目', null, 1::smallint, 2::smallint, 3::smallint, null, 'Shopify Rebellion Black', null, '100 Thieves', 'upcoming', '2026-12-10T18:00:00.000Z', false, null, 'manual', 'rbhg26-sage-2'),
  ('group-sage', '1日目', null, 1::smallint, 3::smallint, 3::smallint, 'zeta-division', 'ZETA DIVISION', null, 'Sentinels', 'upcoming', '2026-12-10T21:00:00.000Z', false, null, 'manual', 'rbhg26-sage-3'),
  ('group-sage', '1日目', null, 1::smallint, 4::smallint, 3::smallint, null, 'LOUD', null, '100 Thieves', 'upcoming', '2026-12-11T00:00:00.000Z', false, null, 'manual', 'rbhg26-sage-4'),
  ('group-sage', '1日目', null, 1::smallint, 5::smallint, 3::smallint, null, 'Shopify Rebellion Black', 'zeta-division', 'ZETA DIVISION', 'upcoming', '2026-12-11T03:00:00.000Z', false, null, 'manual', 'rbhg26-sage-5'),
  ('group-sage', '2日目', null, 2::smallint, 1::smallint, 3::smallint, null, 'Shopify Rebellion Black', null, 'LOUD', 'upcoming', '2026-12-11T18:00:00.000Z', false, null, 'manual', 'rbhg26-sage-6'),
  ('group-sage', '2日目', null, 2::smallint, 2::smallint, 3::smallint, null, '100 Thieves', null, 'Sentinels', 'upcoming', '2026-12-11T21:00:00.000Z', false, null, 'manual', 'rbhg26-sage-7'),
  ('group-sage', '2日目', null, 2::smallint, 3::smallint, 3::smallint, 'zeta-division', 'ZETA DIVISION', null, 'LOUD', 'upcoming', '2026-12-12T00:00:00.000Z', false, null, 'manual', 'rbhg26-sage-8'),
  ('group-sage', '2日目', null, 2::smallint, 4::smallint, 3::smallint, null, 'Shopify Rebellion Black', null, 'Sentinels', 'upcoming', '2026-12-12T00:00:00.000Z', false, null, 'manual', 'rbhg26-sage-9'),
  ('group-sage', '2日目', null, 2::smallint, 5::smallint, 3::smallint, 'zeta-division', 'ZETA DIVISION', null, '100 Thieves', 'upcoming', '2026-12-12T03:00:00.000Z', false, null, 'manual', 'rbhg26-sage-10'),
  ('group-brimstone', '1日目', null, 1::smallint, 1::smallint, 3::smallint, null, 'YFP', null, 'G2 Esports', 'upcoming', '2026-12-10T18:00:00.000Z', false, null, 'manual', 'rbhg26-brim-1'),
  ('group-brimstone', '1日目', null, 1::smallint, 2::smallint, 3::smallint, null, 'ENVY', null, 'FNATIC', 'upcoming', '2026-12-10T21:00:00.000Z', false, null, 'manual', 'rbhg26-brim-2'),
  ('group-brimstone', '1日目', null, 1::smallint, 3::smallint, 3::smallint, 't1', 'T1', null, 'G2 Esports', 'upcoming', '2026-12-11T00:00:00.000Z', false, null, 'manual', 'rbhg26-brim-3'),
  ('group-brimstone', '1日目', null, 1::smallint, 4::smallint, 3::smallint, null, 'YFP', null, 'FNATIC', 'upcoming', '2026-12-11T00:00:00.000Z', false, null, 'manual', 'rbhg26-brim-4'),
  ('group-brimstone', '1日目', null, 1::smallint, 5::smallint, 3::smallint, null, 'ENVY', 't1', 'T1', 'upcoming', '2026-12-11T03:00:00.000Z', false, null, 'manual', 'rbhg26-brim-5'),
  ('group-brimstone', '2日目', null, 2::smallint, 1::smallint, 3::smallint, null, 'FNATIC', null, 'G2 Esports', 'upcoming', '2026-12-11T18:00:00.000Z', false, null, 'manual', 'rbhg26-brim-6'),
  ('group-brimstone', '2日目', null, 2::smallint, 2::smallint, 3::smallint, null, 'ENVY', null, 'YFP', 'upcoming', '2026-12-11T18:00:00.000Z', false, null, 'manual', 'rbhg26-brim-7'),
  ('group-brimstone', '2日目', null, 2::smallint, 3::smallint, 3::smallint, 't1', 'T1', null, 'FNATIC', 'upcoming', '2026-12-11T21:00:00.000Z', false, null, 'manual', 'rbhg26-brim-8'),
  ('group-brimstone', '2日目', null, 2::smallint, 4::smallint, 3::smallint, null, 'ENVY', null, 'G2 Esports', 'upcoming', '2026-12-12T00:00:00.000Z', false, null, 'manual', 'rbhg26-brim-9'),
  ('group-brimstone', '2日目', null, 2::smallint, 5::smallint, 3::smallint, 't1', 'T1', null, 'YFP', 'upcoming', '2026-12-12T03:00:00.000Z', false, null, 'manual', 'rbhg26-brim-10'),
  ('playoffs', '準々決勝', 'upper', 1::smallint, 1::smallint, null::smallint, null, null, null, null, 'upcoming', '2026-12-12T22:00:00.000Z', false, '対戦カード・形式は未定', 'manual', 'rbhg26-po-qf1'),
  ('playoffs', '準々決勝', 'upper', 1::smallint, 2::smallint, null::smallint, null, null, null, null, 'upcoming', '2026-12-12T23:00:00.000Z', false, '対戦カード・形式は未定', 'manual', 'rbhg26-po-qf2'),
  ('playoffs', '準決勝', 'upper', 2::smallint, 1::smallint, null::smallint, null, null, null, null, 'upcoming', '2026-12-13T00:00:00.000Z', false, '対戦カード・形式は未定', 'manual', 'rbhg26-po-sf1'),
  ('playoffs', '準決勝', 'upper', 2::smallint, 2::smallint, null::smallint, null, null, null, null, 'upcoming', '2026-12-13T03:00:00.000Z', false, '対戦カード・形式は未定', 'manual', 'rbhg26-po-sf2'),
  ('playoffs', '決勝', 'upper', 3::smallint, 1::smallint, null::smallint, null, null, null, null, 'upcoming', '2026-12-14T01:00:00.000Z', false, '対戦カード・形式は未定', 'manual', 'rbhg26-po-final')
) as v(stage, round_label, bracket_side, bracket_round, bracket_slot, best_of, team1_slug, team1_name, team2_slug, team2_name, status, start_time, time_tbd, note, source, source_id)
where t.source = 'manual' and t.source_id = 'red-bull-home-ground-2026'
on conflict (source, source_id) do nothing;

-- routing: winner → (next, slot). Only where not set yet.
with r(sid, win_sid, win_slot) as (values
  ('rbhg26-po-qf1', 'rbhg26-po-sf1', 2),
  ('rbhg26-po-qf2', 'rbhg26-po-sf2', 2),
  ('rbhg26-po-sf1', 'rbhg26-po-final', 1),
  ('rbhg26-po-sf2', 'rbhg26-po-final', 2)
)
update public.matches m
   set next_match_id = w.id, next_match_slot = r.win_slot
  from r
  join public.matches w on w.source = 'manual' and w.source_id = r.win_sid
 where m.source = 'manual' and m.source_id = r.sid
   and m.next_match_id is null;

commit;
