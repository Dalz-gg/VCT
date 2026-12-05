-- 日本予選プレーオフ 12/4〜12/5 の結果・12/6 の組み合わせ・配信URLを反映します。
-- SQL Editor に全部貼って Run。何度実行しても同じ結果になります。
-- 出典: MURASH GAMING 公式X(12/5 上位準決勝)、valorantnews.jp / negitaku / fistbump-news / The Spike(スコア・ピック)、
--       @valesports_jp のトーナメント表と配信案内、vctjp-open.com
begin;

-- 1) 12/4〜12/5 の4試合:シリーズスコアと終了
update public.matches set score1 = 1, score2 = 2, status = 'finished' where id = 5 and team1_name = '雨のち晴れ' and team2_name = 'DetonatioN FocusMe';
update public.matches set score1 = 1, score2 = 2, status = 'finished' where id = 6 and team1_name = 'LFT' and team2_name = 'FENNEL';
update public.matches set score1 = 0, score2 = 2, status = 'finished' where id = 7 and team1_name = 'REJECT' and team2_name = 'MURASH GAMING';
update public.matches set score1 = 2, score2 = 1, status = 'finished' where id = 8 and team1_name = 'QT DIG∞' and team2_name = 'SCARZ';

-- 2) マップごとのスコア(作り直し)
delete from public.match_maps where match_id in (5, 6, 7, 8);
insert into public.match_maps (match_id, map_order, map_name, score1, score2, picked_by, status) values
  (5, 1, 'Sunset', 3, 13, 'detonation-focusme', 'finished'),
  (5, 2, 'Lotus', 13, 5, 'amenochihare', 'finished'),
  (5, 3, 'Haven', 4, 13, 'decider', 'finished'),
  (6, 1, 'Sunset', 13, 8, 'fennel', 'finished'),
  (6, 2, 'Corrode', 7, 13, 'lft', 'finished'),
  (6, 3, 'Lotus', 3, 13, 'decider', 'finished'),
  (7, 1, 'Sunset', 6, 13, 'murash-gaming', 'finished'),
  (7, 2, 'Summit', 2, 13, 'reject', 'finished'),
  (8, 1, 'Summit', 9, 13, 'qt-dig', 'finished'),
  (8, 2, 'Abyss', 13, 9, 'scarz', 'finished'),
  (8, 3, 'Corrode', 13, 10, 'decider', 'finished');

-- 3) 勝ち上がり(公式トーナメント表と同じ組み合わせ)
update public.matches set team1_slug = 'scarz', team1_name = 'SCARZ', team2_slug = 'detonation-focusme', team2_name = 'DetonatioN FocusMe' where id = 9;
update public.matches set team1_slug = 'reject', team1_name = 'REJECT', team2_slug = 'fennel', team2_name = 'FENNEL' where id = 10;
update public.matches set team1_slug = 'murash-gaming', team1_name = 'MURASH GAMING', team2_slug = 'qt-dig', team2_name = 'QT DIG∞' where id = 12;

-- 4) 配信とアーカイブ
update public.matches set stream_urls = '[{"name":"YouTube(Day 5)","platform":"youtube","url":"https://www.youtube.com/watch?v=L9HYrOqtjsI"},{"name":"Twitch","platform":"twitch","url":"https://www.twitch.tv/valorant_jpn"}]'::jsonb
  where id in (9, 10, 11);
update public.matches set stream_urls = '[{"name":"Twitch","platform":"twitch","url":"https://www.twitch.tv/valorant_jpn"},{"name":"YouTube","platform":"youtube","url":"https://www.youtube.com/@VALORANTjp"}]'::jsonb
  where id in (12, 13, 14);
update public.matches set vod_urls = '[{"name":"YouTube(Day 3)","platform":"youtube","url":"https://www.youtube.com/watch?v=k1BHRwoNn_A"}]'::jsonb where id in (5, 6);
update public.matches set vod_urls = '[{"name":"YouTube(Day 4)","platform":"youtube","url":"https://www.youtube.com/watch?v=zqI-Oubc4aM"}]'::jsonb where id in (7, 8);

commit;

-- 確認用
select id, status, team1_name, score1, score2, team2_name from public.matches where id between 5 and 12 order by id;
