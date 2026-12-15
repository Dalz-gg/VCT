// LIVE unit tests (node:test): bracket layout / advancement, stats parsing + aggregation, streams, forms, ingest.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { draftToMatch, draftToTournament, emptyMatch, emptyTournament, matchToDraft } from '../lib/admin/live-form.ts';
import {
  advancePlan, bracketStage, defaultRoundIndex, focusMatchId, isDecided, layoutBracket, mapWinner, retractPlan, roundsOf, seriesFromMaps, seriesWinner, shortRoundLabel, slotPatch, standings, winsNeeded,
} from '../lib/live/bracket.ts';
import { validateBundle } from '../lib/live/ingest.ts';
import { aggregate, defaultSide, normAgent, parseNum, parseStatsTable, splitRows } from '../lib/live/stats.ts';
import { embedSrc, matchStreams, parseStreamUrl, streamList, streamsFromText, streamsToText } from '../lib/live/streams.ts';
import { countdown, dateRange, dayLabel, hm, isoToJstInput, jstInputToIso, shortWhen } from '../lib/live/time.ts';
import type { Match } from '../lib/live/types.ts';

// The Japan qualifier bracket (same structure as supabase/seed/seed-live.sql).
function M(id: number, side: Match['bracket_side'], round: number, slot: number, p: Partial<Match> = {}): Match {
  return {
    id, tournament_id: 1, stage: 'playoffs', round_label: null, bracket_side: side, bracket_round: round, bracket_slot: slot, match_number: null, best_of: 3,
    team1_slug: null, team2_slug: null, team1_name: null, team2_name: null, score1: null, score2: null, status: 'upcoming',
    start_time: null, time_tbd: false, stream_urls: [], vod_urls: [], next_match_id: null, next_match_slot: null,
    loser_next_match_id: null, loser_next_match_slot: null, note: null, source: 'manual', source_id: null, ...p,
  };
}
const route = (n: number | null, ns: number | null, l: number | null = null, ls: number | null = null) => ({ next_match_id: n, next_match_slot: ns, loser_next_match_id: l, loser_next_match_slot: ls });
const JP: Match[] = [
  M(1, 'upper', 1, 1, { round_label: 'アッパー1回戦', team1_slug: 'amenochihare', team1_name: '雨のち晴れ', team2_slug: 'reject', team2_name: 'REJECT', score1: 0, score2: 2, status: 'finished', ...route(7, 1, 5, 1) }),
  M(2, 'upper', 1, 2, { round_label: 'アッパー1回戦', team1_slug: 'detonation-focusme', team1_name: 'DFM', team2_slug: 'murash-gaming', team2_name: 'MRG', score1: 1, score2: 2, status: 'finished', ...route(7, 2, 5, 2) }),
  M(3, 'upper', 1, 3, { round_label: 'アッパー1回戦', ...route(8, 1, 6, 1) }),
  M(4, 'upper', 1, 4, { round_label: 'アッパー1回戦', ...route(8, 2, 6, 2) }),
  M(5, 'lower', 1, 1, { round_label: 'ローワー1回戦', ...route(9, 2) }),
  M(6, 'lower', 1, 2, { round_label: 'ローワー1回戦', ...route(10, 2) }),
  M(7, 'upper', 2, 1, { round_label: 'アッパー準決勝', status: 'live', start_time: '2026-12-05T07:00:00Z', ...route(12, 1, 10, 1) }),
  M(8, 'upper', 2, 2, { round_label: 'アッパー準決勝', start_time: '2026-12-05T10:00:00Z', ...route(12, 2, 9, 1) }),
  M(9, 'lower', 2, 1, { round_label: 'ローワー2回戦', start_time: '2026-12-06T04:00:00Z', ...route(11, 1) }),
  M(10, 'lower', 2, 2, { round_label: 'ローワー2回戦', start_time: '2026-12-06T07:00:00Z', ...route(11, 2) }),
  M(11, 'lower', 3, 1, { round_label: 'ローワー3回戦', match_number: 11, ...route(13, 1) }),
  M(12, 'upper', 3, 1, { round_label: 'アッパー決勝', ...route(14, 1, 13, 2) }),
  M(13, 'lower', 4, 1, { round_label: 'ローワー決勝', ...route(14, 2) }),
  M(14, 'final', 1, 1, { round_label: 'グランドファイナル', best_of: 5 }),
];

describe('series logic', () => {
  it('wins needed per best-of', () => {
    assert.equal(winsNeeded(1), 1);
    assert.equal(winsNeeded(3), 2);
    assert.equal(winsNeeded(5), 3);
    assert.equal(winsNeeded(null), 1);
  });
  it('map winners and series score from finished maps only', () => {
    const maps = [
      { status: 'finished' as const, score1: 13, score2: 15 },
      { status: 'finished' as const, score1: 13, score2: 11 },
      { status: 'live' as const, score1: 5, score2: 3 },
      { status: 'finished' as const, score1: 12, score2: 12 },
    ];
    assert.equal(mapWinner(maps[0]), 2);
    assert.equal(mapWinner(maps[2]), null);
    assert.equal(mapWinner(maps[3]), null);
    assert.deepEqual(seriesFromMaps(maps), { s1: 1, s2: 1 });
  });
  it('decided / winner', () => {
    assert.equal(isDecided(2, 1, 3), true);
    assert.equal(isDecided(2, 1, 5), false);
    assert.equal(isDecided(3, 0, 5), true);
    assert.equal(seriesWinner(JP[0]), 2);
    assert.equal(seriesWinner(JP[6]), null, 'live match has no winner');
    assert.equal(seriesWinner({ status: 'finished', score1: 1, score2: 1, best_of: 3 }), null);
  });
});

describe('advancement', () => {
  it('winner and loser go to their next slots (double elimination)', () => {
    const plan = advancePlan(JP[0], 2);
    assert.deepEqual(plan, [
      { matchId: 7, slot: 1, slug: 'reject', name: 'REJECT' },
      { matchId: 5, slot: 1, slug: 'amenochihare', name: '雨のち晴れ' },
    ]);
    assert.deepEqual(slotPatch(plan[0]), { team1_slug: 'reject', team1_name: 'REJECT' });
    assert.deepEqual(slotPatch(plan[1]), { team1_slug: 'amenochihare', team1_name: '雨のち晴れ' });
  });
  it('lower bracket: loser is eliminated (no route), grand final has no routes', () => {
    assert.equal(advancePlan({ ...JP[4], team1_name: 'A', team2_name: 'B' }, 1).length, 1);
    assert.deepEqual(advancePlan(JP[13], 1), []);
  });
  it('ignores routes without a valid slot', () => {
    assert.deepEqual(advancePlan({ ...JP[0], next_match_slot: 3 as unknown as 1, loser_next_match_slot: null }, 1), []);
  });
  it('retract clears only slots still holding this match’s teams in matches that have not started', () => {
    const targets = [
      { ...JP[6], status: 'upcoming' as const, team1_slug: 'reject', team1_name: 'REJECT' },
      { ...JP[4], status: 'upcoming' as const, team1_slug: 'amenochihare', team1_name: '雨のち晴れ' },
    ];
    assert.deepEqual(retractPlan(JP[0], targets), [
      { matchId: 7, slot: 1, slug: null, name: null },
      { matchId: 5, slot: 1, slug: null, name: null },
    ]);
    // next match already live → untouched; slot holding another team → untouched
    assert.deepEqual(retractPlan(JP[0], [{ ...targets[0], status: 'live' }, { ...targets[1], team1_slug: 'lft', team1_name: 'LFT' }]), []);
  });
});

describe('rounds and layout', () => {
  const rounds = roundsOf(JP);
  it('groups upper → lower → final, sorted by round and slot', () => {
    assert.deepEqual(rounds.map((r) => r.key), ['upper-1', 'upper-2', 'upper-3', 'lower-1', 'lower-2', 'lower-3', 'lower-4', 'final-1']);
    assert.deepEqual(rounds[0].matches.map((m) => m.id), [1, 2, 3, 4]);
    assert.equal(rounds[1].live, true);
    assert.equal(rounds[0].done, false);
    assert.equal(rounds[7].label, 'グランドファイナル');
    assert.equal(shortRoundLabel('アッパー準決勝'), '準決勝');
    assert.equal(shortRoundLabel('グランドファイナル'), 'グランドファイナル');
  });
  it('mobile starts on the live round, else the next upcoming one', () => {
    assert.equal(defaultRoundIndex(rounds), 1);
    const noLive = roundsOf(JP.map((m) => (m.id === 7 ? { ...m, status: 'finished' as const } : m)));
    assert.equal(noLive[defaultRoundIndex(noLive)].key, 'upper-2', 'match 8 (12/5 19:00) is the next one');
  });
  it('desktop layout: columns per round, children centred between feeders, no overlaps, lines to next matches', () => {
    const L = layoutBracket(JP);
    const box = new Map(L.boxes.map((b) => [b.id, b]));
    assert.equal(L.boxes.length, 14);
    const step = L.opts.w + L.opts.colGap;
    assert.equal(box.get(1)!.x, 0);
    assert.equal(box.get(7)!.x, step);
    assert.equal(box.get(12)!.x, 2 * step);
    assert.equal(box.get(13)!.x, 3 * step);
    assert.equal(box.get(14)!.x, 4 * step, 'grand final after the widest side');
    assert.equal(box.get(7)!.y, (box.get(1)!.y + box.get(2)!.y) / 2, 'semi-final between its two feeders');
    assert.equal(box.get(12)!.y, (box.get(7)!.y + box.get(8)!.y) / 2);
    assert.equal(box.get(14)!.y, (box.get(12)!.y + box.get(13)!.y) / 2, 'GF between upper final and lower final');
    assert.ok(box.get(5)!.y > box.get(4)!.y + L.opts.h, 'lower bracket below the upper bracket');
    for (const a of L.boxes) for (const b of L.boxes) {
      if (a.id < b.id && a.x === b.x) assert.ok(Math.abs(a.y - b.y) >= L.opts.h, `boxes ${a.id} and ${b.id} overlap`);
    }
    assert.equal(L.lines.length, 13, 'every winner route is drawn');
    assert.equal(L.lines.find((l) => l.from === 1)!.state, 'done');
    assert.equal(L.lines.find((l) => l.from === 7)!.state, 'live');
    assert.ok(L.width === 4 * step + L.opts.w && L.height > 0);
  });
  it('side label rows: upper and lower sections, none for a single elimination bracket', () => {
    const L = layoutBracket(JP);
    assert.deepEqual(L.sections.map((x) => x.side), ['upper', 'lower']);
    assert.equal(L.sections[0].y, 0);
    assert.ok(L.headers.find((h) => h.side === 'upper')!.y >= L.opts.sideH, 'round headers below the side label');
    const S = layoutBracket([M(1, null, 1, 1, route(3, 1)), M(2, null, 1, 2, route(3, 2)), M(3, null, 2, 1)]);
    assert.equal(S.headers[0].y, 0, 'no side label row for one side');
  });
  it('focus match: live, else the next upcoming, else the last one', () => {
    assert.equal(focusMatchId(JP), JP.find((m) => m.status === 'live')!.id);
    const noLive = JP.map((m) => (m.status === 'live' ? { ...m, status: 'finished' as const } : m));
    assert.equal(focusMatchId(noLive), 8, 'match 8 (12/5 19:00) is the next one; matches without a time come last');
    assert.equal(focusMatchId(JP.map((m) => ({ ...m, status: 'finished' as const }))), [...JP].sort((a, b) => (a.start_time || '').localeCompare(b.start_time || '') || a.id - b.id).at(-1)!.id);
    assert.equal(focusMatchId([]), null);
  });
  it('bracket stage: the elimination stage with the focus match', () => {
    const t = { stages: [{ key: 'groups', label: 'Groups', format: 'group' as const }, { key: 'playoffs', label: 'Playoffs', format: 'double_elim' as const }] };
    const ms = JP.map((m) => ({ ...m, stage: 'playoffs' }));
    assert.equal(bracketStage(t, ms)!.label, 'Playoffs');
    assert.equal(bracketStage(t, ms)!.matches.length, JP.length);
    assert.equal(bracketStage({ stages: [{ key: 'g', label: 'G', format: 'group' }] }, ms), null);
    assert.equal(bracketStage({ stages: [] }, JP)!.matches.length, JP.filter((m) => m.bracket_side || m.bracket_round).length);
  });
  it('single elimination without sides / rounds still lays out', () => {
    const L = layoutBracket([M(1, null, 1, 1, route(3, 1)), M(2, null, 1, 2, route(3, 2)), M(3, null, 2, 1)]);
    assert.equal(L.boxes.length, 3);
    assert.equal(L.lines.length, 2);
  });
  it('triple elimination: upper, middle, lower sections in order, final after them', () => {
    const ms = [
      M(1, 'upper', 1, 1, route(4, 1, 2, 1)), M(4, 'final', 1, 1),
      M(2, 'middle', 1, 1, route(4, 2, 3, 1)), M(3, 'lower', 1, 1),
    ];
    const L = layoutBracket(ms);
    assert.deepEqual(L.sections.map((s) => s.side), ['upper', 'middle', 'lower']);
    const y = (id: number) => L.boxes.find((b) => b.id === id)!.y;
    assert.ok(y(1) < y(2) && y(2) < y(3));
    assert.equal(roundsOf(ms).map((r) => r.side).join(','), 'upper,middle,lower,final');
    assert.equal(shortRoundLabel('ミドル決勝'), '決勝');
    assert.equal(bracketStage({ stages: [{ key: 'playoffs', label: 'P', format: 'triple_elim' }] }, ms)!.matches.length, 4);
  });
  it('standings for group stages', () => {
    const ms = [
      M(1, null, 1, 1, { team1_slug: 'a', team1_name: 'A', team2_slug: 'b', team2_name: 'B', score1: 2, score2: 0, status: 'finished', maps: [{ id: 1, match_id: 1, map_order: 1, map_name: 'X', score1: 13, score2: 5, picked_by: null, status: 'finished' }] }),
      M(2, null, 1, 2, { team1_slug: 'b', team1_name: 'B', team2_slug: 'c', team2_name: 'C', score1: 2, score2: 1, status: 'finished' }),
      M(3, null, 1, 3, { team1_slug: 'a', team1_name: 'A', team2_slug: 'c', team2_name: 'C', status: 'upcoming' }),
    ];
    const s = standings(ms);
    assert.deepEqual(s.map((x) => [x.key, x.w, x.l]), [['a', 1, 0], ['b', 1, 1], ['c', 0, 1]]);
    assert.equal(s[0].rd, 8);
  });
});

describe('stats paste', () => {
  it('splits TSV, CSV (quoted) and whitespace', () => {
    assert.deepEqual(splitRows('a\tb\n\nc\td'), [['a', 'b'], ['c', 'd']]);
    assert.deepEqual(splitRows('"x, y",2\n'), [['x, y', '2']]);
    assert.deepEqual(splitRows('Dep Jett 1.2'), [['Dep', 'Jett', '1.2']]);
  });
  it('parses numbers, percents and VLR-style multi-value cells', () => {
    assert.equal(parseNum('72%'), 72);
    assert.equal(parseNum(' 1.25\n1.30 '), 1.25);
    assert.equal(parseNum(''), null);
    assert.equal(parseNum('-'), null);
    assert.ok(Number.isNaN(parseNum('abc')));
    assert.equal(normAgent('kayo'), 'KAY/O');
    assert.equal(normAgent('JETT'), 'Jett');
    assert.equal(normAgent('NewAgent'), 'NewAgent');
  });
  it('header row in any order (EN / JP aliases), extra columns ignored', () => {
    const r = parseStatsTable('選手\tチーム\tエージェント\tACS\tK\tD\tA\t+/-\tKAST\tADR\tHS%\tFK\tFD\tR\nDep\tREJECT\tjett\t265\t22\t14\t3\t+8\t76%\t168.2\t28%\t5\t2\t1.32');
    assert.equal(r.header, true);
    assert.deepEqual(r.errors, []);
    const d = r.rows[0];
    assert.equal(d.ign, 'Dep');
    assert.equal(d.team, 'REJECT');
    assert.equal(d.agent, 'Jett');
    assert.equal(d.rating, 1.32);
    assert.equal(d.acs, 265);
    assert.equal(d.kast, 76);
    assert.equal(d.adr, 168.2);
    assert.equal(d.first_deaths, 2);
  });
  it('no header: default order; one extra leading column = team', () => {
    const r = parseStatsTable('Dep\tJett\t1.32\t265\t22\t14\t3\t76\t168\t28\t5\t2');
    assert.equal(r.header, false);
    assert.equal(r.rows[0].kills, 22);
    const t = parseStatsTable('RC\tDep\tJett\t1.32\t265\t22\t14\t3\t76\t168\t28\t5\t2');
    assert.equal(t.rows[0].team, 'RC');
    assert.equal(t.rows[0].ign, 'Dep');
  });
  it('validation: ranges, non-numbers, missing IGN, duplicates, row count warning', () => {
    const r = parseStatsTable('IGN,K,D,ACS,Rating\nDep,22,14,265,1.3\n,1,2,3,1\ndep,5,x,100,9');
    assert.ok(r.errors.some((e) => e.startsWith('3行目') && e.includes('IGN')));
    assert.ok(r.errors.some((e) => e.includes('D が数字ではありません')));
    assert.ok(r.errors.some((e) => e.includes('Rating が範囲外')));
    assert.ok(r.errors.some((e) => e.includes('重複')));
    assert.ok(r.warnings.some((w) => w.includes('3人分')));
    assert.deepEqual(parseStatsTable('').errors, ['表が空です。']);
    assert.ok(parseStatsTable('a\tb').errors.length > 0, 'too few columns');
  });
  it('default team side by position', () => {
    assert.deepEqual([0, 4, 5, 9].map((i) => defaultSide(i, 10)), [1, 1, 2, 2]);
  });
  it('aggregates per key (means for rates, sums for counts)', () => {
    const rows = [
      { agent: 'Jett', rating: 1.2, acs: 250, kills: 20, deaths: 10, assists: 3, kast: 80, adr: 160, hs_pct: 30, first_kills: 4, first_deaths: 2 },
      { agent: 'Jett', rating: 0.8, acs: 150, kills: 10, deaths: 15, assists: 5, kast: 60, adr: 120, hs_pct: null, first_kills: 1, first_deaths: 3 },
      { agent: 'Raze', rating: 1.0, acs: 200, kills: 15, deaths: 15, assists: 1, kast: 70, adr: 140, hs_pct: 20, first_kills: 2, first_deaths: 2 },
    ];
    const a = aggregate(rows, (r) => [r.agent!, r.agent!]);
    assert.equal(a[0].key, 'Jett');
    assert.equal(a[0].maps, 2);
    assert.equal(a[0].rating, 1);
    assert.equal(a[0].kills, 30);
    assert.equal(a[0].kd, 1.2);
    assert.equal(a[0].hs_pct, 30, 'null values are skipped in means');
    assert.equal(aggregate(rows, () => null).length, 0);
  });
});

describe('streams', () => {
  it('twitch channel / vod, youtube video / channel id / handle', () => {
    const t = parseStreamUrl('https://www.twitch.tv/valorant_jpn')!;
    assert.equal(t.platform, 'twitch');
    assert.equal(t.embed, 'https://player.twitch.tv/?channel=valorant_jpn');
    assert.equal(embedSrc(t, 'vct-fan.vercel.app:443'), 'https://player.twitch.tv/?channel=valorant_jpn&parent=vct-fan.vercel.app&autoplay=false&muted=true');
    assert.equal(parseStreamUrl('https://www.twitch.tv/videos/123456')!.embed, 'https://player.twitch.tv/?video=v123456');
    assert.equal(parseStreamUrl('https://www.youtube.com/watch?v=abcDEF12345')!.embed, 'https://www.youtube.com/embed/abcDEF12345');
    assert.equal(parseStreamUrl('https://youtu.be/abcDEF12345')!.embed, 'https://www.youtube.com/embed/abcDEF12345');
    assert.equal(parseStreamUrl('https://www.youtube.com/live/abcDEF12345')!.embed, 'https://www.youtube.com/embed/abcDEF12345');
    assert.equal(parseStreamUrl('https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv')!.embed, 'https://www.youtube.com/embed/live_stream?channel=UCabcdefghijklmnopqrstuv');
    const h = parseStreamUrl('https://www.youtube.com/@VALORANTjp')!;
    assert.equal(h.embed, null);
    assert.equal(h.label, 'YouTube @VALORANTjp');
    assert.equal(parseStreamUrl('javascript:alert(1)'), null);
    assert.equal(parseStreamUrl('not a url'), null);
    assert.equal(parseStreamUrl('https://example.com/x')!.platform, 'other');
  });
  it('lists: dedupe, invalid dropped, match streams fall back to the tournament', () => {
    assert.equal(streamList([{ url: 'https://twitch.tv/abcd' }, 'https://www.twitch.tv/abcd', { url: 'bad' }]).length, 1);
    assert.equal(matchStreams([], [{ name: 'T', platform: 'twitch', url: 'https://twitch.tv/x' }])[0].label, 'T');
    assert.equal(matchStreams([{ url: 'https://youtu.be/abcDEF12345' }], [{ url: 'https://twitch.tv/x' }])[0].platform, 'youtube');
  });
  it('admin textarea ⇄ json', () => {
    const r = streamsFromText('VALORANT JAPAN | https://www.twitch.tv/valorant_jpn\nhttps://www.youtube.com/@VALORANTjp\n');
    assert.ok(r.ok);
    if (r.ok) {
      assert.deepEqual(r.list[0], { name: 'VALORANT JAPAN', platform: 'twitch', url: 'https://www.twitch.tv/valorant_jpn' });
      assert.equal(r.list[1].platform, 'youtube');
      assert.equal(streamsToText(r.list).split('\n').length, 2);
    }
    assert.equal(streamsFromText('foo bar').ok, false);
  });
});

describe('time (JST)', () => {
  const iso = '2026-12-05T07:00:00Z'; // 16:00 JST, Saturday
  it('formats', () => {
    assert.equal(hm(iso), '16:00');
    assert.equal(dayLabel(iso), '12月5日(土)');
    assert.equal(shortWhen(iso), '12/5 16:00');
    assert.equal(shortWhen('2026-12-01T15:00:00Z', true), '12/2 時間未定');
    assert.equal(dateRange('2026-11-22', '2026-12-12'), '2026年11月22日〜12月12日');
    assert.equal(dateRange('2026-12-20', '2027-01-05'), '2026年12月20日〜2027年1月5日');
  });
  it('countdown', () => {
    const t = Date.parse(iso);
    assert.equal(countdown(iso, t - 90 * 60e3), 'あと1時間30分');
    assert.equal(countdown(iso, t - 5 * 60e3), 'あと5分');
    assert.equal(countdown(iso, t - 3 * 86400e3), 'あと3日');
    assert.equal(countdown(iso, t + 1), 'まもなく');
  });
  it('datetime-local (JST) round trip', () => {
    assert.equal(isoToJstInput(iso), '2026-12-05T16:00');
    assert.equal(jstInputToIso('2026-12-05T16:00'), '2026-12-05T07:00:00.000Z');
    assert.equal(jstInputToIso('2026-12-05'), '2026-12-04T15:00:00.000Z');
    assert.equal(jstInputToIso('x'), null);
  });
});

describe('admin forms', () => {
  const teams = new Map([['reject', 'REJECT'], ['murash-gaming', 'MURASH GAMING']]);
  it('tournament: validates slug / dates / stages / streams', () => {
    const d = { ...emptyTournament(), slug: 'kickoff-2027-japan-qualifier', name: 'Japan Qualifier', start_date: '2026-11-22', end_date: '2026-12-12', streams: 'https://www.twitch.tv/valorant_jpn' };
    const r = draftToTournament(d);
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.row.stages[0].key, 'main');
      assert.equal(r.row.stream_urls[0].platform, 'twitch');
    }
    assert.equal(draftToTournament({ ...d, slug: 'Bad Slug' }).ok, false);
    assert.equal(draftToTournament({ ...d, end_date: '2026-11-01' }).ok, false);
    assert.equal(draftToTournament({ ...d, stages: [{ key: 'a', label: 'A', format: 'group' }, { key: 'a', label: 'B', format: 'group' }] }).ok, false);
  });
  it('match: team from our list fills the name, free text allowed, JST start, routing checks', () => {
    const d = { ...emptyMatch(1, 'playoffs'), team1_slug: 'reject', team2_name: 'Some Team', start: '2026-12-11T13:00', next_match_id: '14', next_match_slot: '1' as const };
    const r = draftToMatch(d, teams);
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.row.team1_name, 'REJECT');
      assert.equal(r.row.team2_slug, null);
      assert.equal(r.row.team2_name, 'Some Team');
      assert.equal(r.row.start_time, '2026-12-11T04:00:00.000Z');
      assert.equal(r.row.next_match_slot, 1);
      assert.equal(r.row.best_of, 3);
    }
    assert.equal(draftToMatch({ ...d, next_match_slot: '' }, teams).ok, false, 'route needs a slot');
    assert.equal(draftToMatch({ ...d, team1_slug: 'nope' }, teams).ok, false, 'unknown slug');
    assert.equal(draftToMatch({ ...d, status: 'finished', score1: '1', score2: '1' }, teams).ok, false, 'finished needs a winner');
    assert.equal(draftToMatch({ ...d, id: 14 }, teams).ok, false, 'cannot route to itself');
    assert.equal(draftToMatch({ ...d, tournament_id: null }, teams).ok, false);
    const back = matchToDraft({ ...JP[0], start_time: '2026-12-04T07:00:00Z' });
    assert.equal(back.start, '2026-12-04T16:00');
    assert.equal(back.next_match_id, '7');
  });
});

describe('ingest bundle validation', () => {
  const bundle = {
    source: 'vlr',
    generated_at: '2026-12-04T00:00:00Z',
    tournaments: [{ slug: 'vlr-event-1', name: 'E', region: 'Japan', tier: 'vct', start_date: '2026-12-02', end_date: null, status: 'live', source: 'vlr', source_id: '1', bracket: { stages: [] } }],
    matches: [{ _tournament_source_id: '1', round_label: 'Upper Semifinals', bracket_side: 'upper', best_of: 3, team1_slug: 'reject', team2_slug: null, team1_name: 'REJECT', team2_name: 'X', score1: 1, score2: 0, status: 'live', start_time: '2026-12-05T07:00:00Z', stream_urls: [], source: 'vlr', source_id: '99', next_match_id: 5 }],
    match_maps: [{ _match_source_id: '99', map_order: 1, map_name: 'Bind', score1: 13, score2: 5, picked_by: 'reject', status: 'finished' }],
    players: [{ ign: 'Dep', name: null, country: 'JP', team_slug: 'reject', source_id: 'p1' }],
    player_map_stats: [{ _match_source_id: '99', _map_order: 1, _player_source_id: 'p1', team_slug: 'reject', agent: 'Jett', rating: 1.2, acs: 250, kills: 20, deaths: 10, assists: 2, kd_diff: 10, kast: 80, adr: 150, hs_pct: 30, first_kills: 3, first_deaths: 1 }],
    unmatched_teams: ['X'],
  };
  it('accepts a normalized bundle and drops columns ingest may not write', () => {
    const r = validateBundle(bundle);
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.bundle.matches[0].next_match_id, undefined, 'routing is admin-only');
      assert.equal(r.bundle.matches[0].source, undefined, 'source comes from the bundle');
      assert.equal(r.bundle.players[0].name, undefined, 'name is never written by ingest');
      assert.equal(r.bundle.player_map_stats.length, 1);
    }
  });
  it('rejects bad sources, shapes and values', () => {
    assert.equal(validateBundle({ ...bundle, source: 'manual' }).ok, false);
    assert.equal(validateBundle({ ...bundle, matches: 'x' }).ok, false);
    assert.equal(validateBundle({ ...bundle, matches: [{ ...bundle.matches[0], status: 'done' }] }).ok, false);
    assert.equal(validateBundle({ ...bundle, match_maps: [{ ...bundle.match_maps[0], map_order: 9 }] }).ok, false);
    assert.equal(validateBundle({ ...bundle, matches: [{ ...bundle.matches[0], stream_urls: [{ url: 'javascript:x' }] }] }).ok, false);
    assert.equal(validateBundle({ ...bundle, player_map_stats: [{ ...bundle.player_map_stats[0], rating: 99 }] }).ok, false);
    assert.equal(validateBundle(null).ok, false);
  });
});

describe('group (hub / schedule / results)', async () => {
  const { groupByDay, dayTab, summarize, countWithin } = await import('../lib/live/group.ts');
  const mk = (id: number, start: string | null, status: Match['status'] = 'upcoming', extra: Partial<Match> = {}) =>
    ({ id, start_time: start, status, score1: null, score2: null, best_of: 3, bracket_side: null, next_match_id: null, team1_slug: 'a', team2_slug: 'b', team1_name: 'A', team2_name: 'B', ...extra }) as Match;
  it('groups by JST day, undated last', () => {
    const g = groupByDay([mk(1, '2026-12-07T14:59:00Z'), mk(2, null), mk(3, '2026-12-07T15:00:00Z'), mk(4, '2026-12-07T16:00:00Z')], (m) => m.start_time);
    assert.deepEqual(g.map((d) => [d.key, d.items.map((m) => m.id)]), [['2026-12-07', [1]], ['2026-12-08', [3, 4]], ['tbd', [2]]]);
  });
  it('day tab labels', () => {
    assert.deepEqual(dayTab('2026-12-07', '2026-12-07'), { rel: '今日', date: '12/7', dow: '月' });
    assert.equal(dayTab('2026-12-08', '2026-12-07').rel, '明日');
    assert.equal(dayTab('2026-12-10', '2026-12-07').rel, '');
    assert.equal(dayTab('tbd', '2026-12-07').rel, '日程未定');
  });
  it('summarizes a tournament', () => {
    const now = Date.parse('2026-12-07T00:00:00Z');
    const final = mk(9, '2026-12-06T00:00:00Z', 'finished', { bracket_side: 'final', score1: 1, score2: 3 });
    const s = summarize([mk(1, '2026-12-05T00:00:00Z', 'finished', { score1: 2, score2: 0 }), final, mk(3, '2026-12-08T00:00:00Z'), mk(4, null, 'live')], now);
    assert.equal(s.total, 4);
    assert.equal(s.finished, 2);
    assert.equal(s.live, 1);
    assert.equal(s.next?.id, 3);
    assert.equal(s.last?.id, 9);
    assert.deepEqual(s.champion, { slug: 'b', name: 'B' });
    assert.equal(countWithin([mk(1, '2026-12-08T00:00:00Z'), mk(2, '2026-12-20T00:00:00Z'), mk(3, null, 'live')], now), 2);
  });
});
