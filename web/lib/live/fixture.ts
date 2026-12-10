// Dev-only SAMPLE data for the LIVE pages (screenshots / UI work without Supabase).
// Enabled only when NODE_ENV !== 'production' AND DEV_LIVE_FIXTURE=1 — never in a build / on Vercel.
// The bracket follows supabase/seed/seed-live.sql; everything after 12/3 (results, the live match, all player
// stats) is made up for the UI and must never be published.
import type { MapDetail, Match, MatchMap, Player, PlayerTeam, Round, StatRow, StatSides, Tournament } from './types.ts';

// DEV_LIVE_FIXTURE=1 → one live match; =nolive → nothing live (the hub shows the next match); =multi → two live matches.
// Dates are shifted by whole days so that the live match is always "today" (JST) — screenshots stay meaningful.
const MODES = ['1', 'nolive', 'multi'] as const;
type Mode = (typeof MODES)[number];
export const liveFixtureOn = () => process.env.NODE_ENV !== 'production' && (MODES as readonly string[]).includes(process.env.DEV_LIVE_FIXTURE || '');
const fixtureMode = (): Mode => (process.env.DEV_LIVE_FIXTURE as Mode) || '1';
const DAY = 86400e3;
/** whole days from the fixture's "today" (2026-12-05 JST) to today (JST) */
const dayShift = () => Math.round((Math.floor((Date.now() + 9 * 3600e3) / DAY) * DAY - Date.parse('2026-12-05T00:00:00Z')) / DAY);
const shiftIso = (iso: string, d: number) => new Date(Date.parse(iso) + d * DAY).toISOString();
const shiftDate = (ymd: string | null, d: number) => (ymd ? new Date(Date.parse(`${ymd}T00:00:00Z`) + d * DAY).toISOString().slice(0, 10) : ymd);

export interface LiveStore {
  tournaments: Tournament[];
  matches: Match[];
  maps: MatchMap[];
  players: Player[];
  stats: StatRow[];
  playerTeams: PlayerTeam[];
  details: MapDetail[];
  sides: { id: number; sides: StatSides | null }[];
}

const STREAMS = [
  { name: 'VALORANT JAPAN (Twitch)', platform: 'twitch', url: 'https://www.twitch.tv/valorant_jpn' },
  { name: 'VALORANT JAPAN (YouTube)', platform: 'youtube', url: 'https://www.youtube.com/@VALORANTjp' },
];

const T = (p: Partial<Tournament> & Pick<Tournament, 'id' | 'slug' | 'name'>): Tournament => ({
  name_ja: null, short_name: null, region: 'Japan', tier: null, start_date: null, end_date: null, status: 'upcoming', location: null,
  summary: null, stages: [], stream_urls: [], display_order: 0, is_featured: false, source: 'manual', source_id: p.slug, ...p,
});

type Row = [id: number, label: string, side: Match['bracket_side'], round: number, slot: number, bo: number,
  t1: string | null, n1: string | null, t2: string | null, n2: string | null, s1: number | null, s2: number | null,
  status: Match['status'], start: string, tbd: boolean, next: number | null, nslot: number | null, lnext: number | null, lslot: number | null, num?: number];

const ROWS: Row[] = [
  [101, 'アッパー1回戦', 'upper', 1, 1, 3, 'amenochihare', '雨のち晴れ', 'reject', 'REJECT', 0, 2, 'finished', '2026-12-02T00:00:00+09:00', true, 107, 1, 105, 1],
  [102, 'アッパー1回戦', 'upper', 1, 2, 3, 'detonation-focusme', 'DetonatioN FocusMe', 'murash-gaming', 'MURASH GAMING', 1, 2, 'finished', '2026-12-02T00:00:00+09:00', true, 107, 2, 105, 2],
  [103, 'アッパー1回戦', 'upper', 1, 3, 3, 'qt-dig', 'QT DIG∞', 'lft', 'LFT', 2, 1, 'finished', '2026-12-03T00:00:00+09:00', true, 108, 1, 106, 1],
  [104, 'アッパー1回戦', 'upper', 1, 4, 3, 'fennel', 'FENNEL', 'scarz', 'SCARZ', 1, 2, 'finished', '2026-12-03T00:00:00+09:00', true, 108, 2, 106, 2],
  [105, 'ローワー1回戦', 'lower', 1, 1, 3, 'amenochihare', '雨のち晴れ', 'detonation-focusme', 'DetonatioN FocusMe', 1, 2, 'finished', '2026-12-04T16:00:00+09:00', false, 109, 2, null, null],
  [106, 'ローワー1回戦', 'lower', 1, 2, 3, 'lft', 'LFT', 'fennel', 'FENNEL', 2, 0, 'finished', '2026-12-04T19:00:00+09:00', false, 110, 2, null, null],
  [107, 'アッパー準決勝', 'upper', 2, 1, 3, 'reject', 'REJECT', 'murash-gaming', 'MURASH GAMING', 2, 1, 'finished', '2026-12-05T16:00:00+09:00', false, 112, 1, 110, 1],
  [108, 'アッパー準決勝', 'upper', 2, 2, 3, 'qt-dig', 'QT DIG∞', 'scarz', 'SCARZ', 1, 0, 'live', '2026-12-05T19:00:00+09:00', false, 112, 2, 109, 1],
  [109, 'ローワー2回戦', 'lower', 2, 1, 3, null, null, 'detonation-focusme', 'DetonatioN FocusMe', null, null, 'upcoming', '2026-12-06T13:00:00+09:00', false, 111, 1, null, null],
  [110, 'ローワー2回戦', 'lower', 2, 2, 3, 'murash-gaming', 'MURASH GAMING', 'lft', 'LFT', null, null, 'upcoming', '2026-12-06T16:00:00+09:00', false, 111, 2, null, null],
  [111, 'ローワー3回戦', 'lower', 3, 1, 3, null, null, null, null, null, null, 'upcoming', '2026-12-06T19:00:00+09:00', false, 113, 1, null, null, 11],
  [112, 'アッパー決勝', 'upper', 3, 1, 3, 'reject', 'REJECT', null, null, null, null, 'upcoming', '2026-12-11T13:00:00+09:00', false, 114, 1, 113, 2],
  [113, 'ローワー決勝', 'lower', 4, 1, 3, null, null, null, null, null, null, 'upcoming', '2026-12-11T17:00:00+09:00', false, 114, 2, null, null],
  [114, 'グランドファイナル', 'final', 1, 1, 5, null, null, null, null, null, null, 'upcoming', '2026-12-12T14:00:00+09:00', false, null, null, null, null],
];

/** Kickoff (tournament 2): two sample group matches (not real). */
const KICKOFF: [id: number, t1: string, t2: string, start: string][] = [
  [201, 'zeta-division', 'paper-rex', '2027-01-11T17:00:00+09:00'],
  [202, 'gen-g', 't1', '2027-01-11T20:00:00+09:00'],
];

const MAPS: [match: number, order: number, name: string | null, s1: number | null, s2: number | null, status: MatchMap['status'], pick?: string][] = [
  [101, 1, 'Sunset', 7, 13, 'finished'], [101, 2, 'Lotus', 11, 13, 'finished'],
  [102, 1, 'Sunset', 13, 15, 'finished'], [102, 2, 'Abyss', 13, 11, 'finished'], [102, 3, 'Lotus', 5, 13, 'finished'],
  [103, 1, 'Haven', 10, 13, 'finished'], [103, 2, 'Lotus', 13, 11, 'finished'], [103, 3, 'Corrode', 13, 2, 'finished'],
  [104, 1, 'Summit', 13, 10, 'finished'], [104, 2, 'Abyss', 9, 13, 'finished'], [104, 3, 'Sunset', 9, 13, 'finished'],
  // sample results (not real)
  [105, 1, 'Bind', 13, 9, 'finished'], [105, 2, 'Haven', 8, 13, 'finished'], [105, 3, 'Ascent', 10, 13, 'finished'],
  [106, 1, 'Lotus', 13, 6, 'finished'], [106, 2, 'Sunset', 13, 11, 'finished'],
  [107, 1, 'Ascent', 13, 9, 'finished', 'reject'], [107, 2, 'Corrode', 10, 13, 'finished', 'murash-gaming'], [107, 3, 'Haven', 13, 11, 'finished', 'decider'],
  [108, 1, 'Lotus', 13, 8, 'finished', 'qt-dig'], [108, 2, 'Abyss', 7, 9, 'live', 'scarz'], [108, 3, null, null, null, 'upcoming'],
];

const ROSTERS: Record<string, [string, string][]> = {
  reject: [['Dep', 'Jett'], ['Yoshiii', 'Sova'], ['Jremy', 'Omen'], ['BRIAN', 'Killjoy'], ['Pkm', 'Fade']],
  amenochihare: [['Sayu', 'Raze'], ['kellsea', 'Skye'], ['yurimu', 'Viper'], ['ayuta', 'Cypher'], ['yuki', 'Astra']],
  'murash-gaming': [['HoneyBunny', 'Jett'], ['MrTenzouEz', 'Gekko'], ['Caedye', 'Omen'], ['Seoldam', 'Vyse'], ['Xdll', 'Tejo']],
};

// [stage, round, slot, label, team1, team2, JST]
const RBHG: [string, number, number, string, string | null, string | null, string][] = [
  ['group-sage', 1, 1, '1日目', 'LOUD', 'Sentinels', '2026-12-11T03:00'],
  ['group-sage', 1, 2, '1日目', 'Shopify Rebellion Black', '100 Thieves', '2026-12-11T03:00'],
  ['group-sage', 1, 3, '1日目', 'ZETA DIVISION', 'Sentinels', '2026-12-11T06:00'],
  ['group-sage', 1, 4, '1日目', 'LOUD', '100 Thieves', '2026-12-11T09:00'],
  ['group-sage', 1, 5, '1日目', 'Shopify Rebellion Black', 'ZETA DIVISION', '2026-12-11T12:00'],
  ['group-sage', 2, 1, '2日目', 'Shopify Rebellion Black', 'LOUD', '2026-12-12T03:00'],
  ['group-sage', 2, 2, '2日目', '100 Thieves', 'Sentinels', '2026-12-12T06:00'],
  ['group-sage', 2, 3, '2日目', 'ZETA DIVISION', 'LOUD', '2026-12-12T09:00'],
  ['group-sage', 2, 4, '2日目', 'Shopify Rebellion Black', 'Sentinels', '2026-12-12T09:00'],
  ['group-sage', 2, 5, '2日目', 'ZETA DIVISION', '100 Thieves', '2026-12-12T12:00'],
  ['group-brimstone', 1, 1, '1日目', 'YFP', 'G2 Esports', '2026-12-11T03:00'],
  ['group-brimstone', 1, 2, '1日目', 'ENVY', 'FNATIC', '2026-12-11T06:00'],
  ['group-brimstone', 1, 3, '1日目', 'T1', 'G2 Esports', '2026-12-11T09:00'],
  ['group-brimstone', 1, 4, '1日目', 'YFP', 'FNATIC', '2026-12-11T09:00'],
  ['group-brimstone', 1, 5, '1日目', 'ENVY', 'T1', '2026-12-11T12:00'],
  ['group-brimstone', 2, 1, '2日目', 'FNATIC', 'G2 Esports', '2026-12-12T03:00'],
  ['group-brimstone', 2, 2, '2日目', 'ENVY', 'YFP', '2026-12-12T03:00'],
  ['group-brimstone', 2, 3, '2日目', 'T1', 'FNATIC', '2026-12-12T06:00'],
  ['group-brimstone', 2, 4, '2日目', 'ENVY', 'G2 Esports', '2026-12-12T09:00'],
  ['group-brimstone', 2, 5, '2日目', 'T1', 'YFP', '2026-12-12T12:00'],
  ['playoffs', 1, 1, '準々決勝', null, null, '2026-12-13T07:00'],
  ['playoffs', 1, 2, '準々決勝', null, null, '2026-12-13T08:00'],
  ['playoffs', 2, 1, '準決勝', null, null, '2026-12-13T09:00'],
  ['playoffs', 2, 2, '準決勝', null, null, '2026-12-13T12:00'],
  ['playoffs', 3, 1, '決勝', null, null, '2026-12-14T10:00'],
];

const RBHG_SLUG: Record<string, string> = {
  'ZETA DIVISION': 'zeta-division', T1: 't1', Sentinels: 'sentinels', '100 Thieves': '100-thieves', LOUD: 'loud',
  'Shopify Rebellion Black': 'shopify-rebellion-black', 'G2 Esports': 'g2-esports', FNATIC: 'fnatic', YFP: 'yfp', ENVY: 'envy',
};

function build(): LiveStore {
  const tournaments = [
    T({
      id: 1, slug: 'kickoff-2027-japan-qualifier', name: '2027 VCT Pacific Kickoff Japan Qualifier', name_ja: 'Pacific Kickoff 日本予選', short_name: '日本予選',
      tier: 'qualifier', start_date: '2026-11-22', end_date: '2026-12-12', status: 'live', location: 'Playoffs：オンライン / Finals：シアターGロッソ(東京)',
      summary: '優勝した1チームだけが、1月のPacific Kickoff(バンコク)に出場できます。',
      stages: [{ key: 'playoffs', label: 'Playoffs・Finals', format: 'double_elim' }], stream_urls: STREAMS, display_order: 10, is_featured: true,
    }),
    T({
      id: 3, slug: 'red-bull-home-ground-2026', name: 'Red Bull Home Ground 2026', name_ja: 'Red Bull Home Ground 2026', short_name: 'Home Ground',
      region: 'International', tier: 'offseason', start_date: '2026-12-11', end_date: '2026-12-14', status: 'live', location: 'ロサンゼルス(アメリカ)',
      summary: 'Red Bull主催の招待制オフシーズン大会。世界の10チームが参加し、日本からはZETA DIVISIONが出場します。',
      stages: [
        { key: 'group-sage', label: 'Group Sage', format: 'group' },
        { key: 'group-brimstone', label: 'Group Brimstone', format: 'group' },
        { key: 'playoffs', label: 'プレーオフ', format: 'single_elim' },
      ],
      stream_urls: [
        { name: 'Red Bull Gaming JP (Twitch)', platform: 'twitch', url: 'https://www.twitch.tv/redbulljp' },
        { name: 'Red Bull Gaming JP (YouTube)', platform: 'youtube', url: 'https://www.youtube.com/@RedBullPlay283' },
      ],
      display_order: 5, is_featured: true,
    }),
    T({
      id: 2, slug: 'vct-2027-pacific-kickoff', name: 'VCT 2027: Pacific Kickoff', name_ja: 'Pacific Kickoff', short_name: 'Kickoff', region: 'Pacific', tier: 'vct',
      start_date: '2027-01-11', end_date: '2027-01-31', location: 'バンコク(タイ)', summary: 'パートナー8チームと予選通過4チーム、計12チームが Masters Seoul の3枠を争います。',
      stages: [], display_order: 20, is_featured: true,
    }),
  ];
  const matches: Match[] = ROWS.map(([id, label, side, round, slot, bo, t1, n1, t2, n2, s1, s2, status, start, tbd, next, nslot, lnext, lslot, num]) => ({
    id, tournament_id: 1, stage: 'playoffs', round_label: label, bracket_side: side, bracket_round: round, bracket_slot: slot, match_number: num ?? null,
    best_of: bo, team1_slug: t1, team2_slug: t2, team1_name: n1, team2_name: n2, score1: s1, score2: s2, status, start_time: new Date(start).toISOString(),
    time_tbd: tbd, stream_urls: [], vod_urls: status === 'finished' && id < 105 ? [{ name: 'VALORANT JAPAN (YouTube)', platform: 'youtube', url: 'https://www.youtube.com/@VALORANTjp/videos' }] : [],
    next_match_id: next, next_match_slot: nslot, loser_next_match_id: lnext, loser_next_match_slot: lslot,
    note: id >= 112 ? 'Finals・シアターGロッソ' : null, source: 'manual', source_id: `fixture-${id}`, updated_at: null,
  }));
  for (const [id, t1, t2, start] of KICKOFF) {
    matches.push({
      id, tournament_id: 2, stage: null, round_label: 'グループ 1回戦', bracket_side: null, bracket_round: null, bracket_slot: null, match_number: null,
      best_of: 3, team1_slug: t1, team2_slug: t2, team1_name: null, team2_name: null, score1: null, score2: null, status: 'upcoming',
      start_time: new Date(start).toISOString(), time_tbd: false, stream_urls: [], vod_urls: [], next_match_id: null, next_match_slot: null,
      loser_next_match_id: null, loser_next_match_slot: null, note: 'サンプル', source: 'manual', source_id: `fixture-${id}`, updated_at: null,
    });
  }
  // Red Bull Home Ground 2026 — same rows as supabase/seed/seed-redbull-home-ground-2026.sql (schedule only, no results)
  for (const [i, [stage, rnd, slot, label, t1, t2, jst]] of RBHG.entries()) {
    const slug = (n: string | null) => (n ? RBHG_SLUG[n] ?? null : null);
    const po = stage === 'playoffs';
    const nx = po ? ({ 0: [323, 2], 1: [324, 2], 2: [325, 1], 3: [325, 2] } as Record<number, [number, number]>)[i - 20] : undefined;
    matches.push({
      id: 301 + i, tournament_id: 3, stage, round_label: label, bracket_side: po ? 'upper' : null, bracket_round: rnd, bracket_slot: slot, match_number: null,
      best_of: po ? null : 3, team1_slug: slug(t1), team2_slug: slug(t2), team1_name: t1, team2_name: t2, score1: null, score2: null, status: 'upcoming',
      start_time: new Date(`${jst}:00+09:00`).toISOString(), time_tbd: false, stream_urls: [], vod_urls: [], next_match_id: nx ? nx[0] : null,
      next_match_slot: nx ? nx[1] : null, loser_next_match_id: null, loser_next_match_slot: null, note: po ? '対戦カード・形式は未定' : null,
      source: 'manual', source_id: `fixture-rbhg-${i}`, updated_at: null,
    });
  }
  const mapRows = MAPS.map((r) => [...r] as (typeof MAPS)[number]);
  const mode = fixtureMode();
  const byId = (id: number) => matches.find((m) => m.id === id)!;
  if (mode === 'nolive') {
    // 108 finished 2-0 and routed on: QT DIG∞ → upper final, SCARZ → lower round 2
    Object.assign(byId(108), { status: 'finished', score1: 2, score2: 0 });
    mapRows.splice(mapRows.findIndex((r) => r[0] === 108 && r[1] === 2), 2, [108, 2, 'Abyss', 13, 9, 'finished', 'scarz']);
    Object.assign(byId(112), { team2_slug: 'qt-dig', team2_name: 'QT DIG∞' });
    Object.assign(byId(109), { team1_slug: 'scarz', team1_name: 'SCARZ' });
  } else if (mode === 'multi') {
    Object.assign(byId(110), { status: 'live', score1: 0, score2: 0, start_time: byId(108).start_time });
    mapRows.push([110, 1, 'Bind', 5, 4, 'live', 'murash-gaming'], [110, 2, null, null, null, 'upcoming'], [110, 3, null, null, null, 'upcoming']);
  }
  const shift = dayShift();
  for (const m of matches) if (m.start_time && m.tournament_id === 1) m.start_time = shiftIso(m.start_time, shift);
  for (const t of tournaments) Object.assign(t, { start_date: shiftDate(t.start_date, t.id === 1 ? shift : 0), end_date: shiftDate(t.end_date, t.id === 1 ? shift : 0) });
  const maps: MatchMap[] = mapRows.map(([match_id, map_order, map_name, score1, score2, status, pick], i) => ({
    id: 1000 + i, match_id, map_order, map_name, score1, score2, status, picked_by: pick ?? null,
  }));
  const players: Player[] = [];
  const pid = new Map<string, number>();
  for (const [team, list] of Object.entries(ROSTERS)) {
    for (const [ign] of list) {
      const id = players.length + 1;
      pid.set(ign, id);
      players.push({ id, ign, name: null, country: team === 'murash-gaming' ? null : 'JP', team_slug: team, role: null, photo_path: null, source_id: null });
    }
  }
  players.find((p) => p.ign === 'Dep')!.role = 'Duelist';
  // deterministic made-up stats for three maps
  let seed = 7;
  const rnd = (a: number, b: number) => {
    seed = (seed * 9301 + 49297) % 233280;
    return a + (seed / 233280) * (b - a);
  };
  const stats: StatRow[] = [];
  const statMaps: [mapId: number, t1: string, t2: string, r1: number, r2: number][] = [
    [1000, 'amenochihare', 'reject', 7, 13], [1001, 'amenochihare', 'reject', 11, 13], [1016, 'reject', 'murash-gaming', 13, 9],
  ];
  for (const [mapId, t1, t2, r1, r2] of statMaps) {
    for (const [team, won] of [[t1, r1 > r2], [t2, r2 > r1]] as [string, boolean][]) {
      for (const [ign, agent] of ROSTERS[team]) {
        const rounds = r1 + r2;
        const k = Math.round(rnd(0.45, 1.05) * rounds * (won ? 1.05 : 0.85));
        const d = Math.round(rnd(0.5, 0.85) * rounds * (won ? 0.85 : 1.05));
        const fk = Math.round(rnd(0, 6));
        stats.push({
          id: stats.length + 1, match_map_id: mapId, player_id: pid.get(ign)!, team_slug: team, agent,
          rating: Math.round(rnd(0.7, 1.45) * (won ? 1.08 : 0.92) * 100) / 100, acs: Math.round((k / rounds) * 150 + rnd(40, 110)),
          kills: k, deaths: d, assists: Math.round(rnd(1, 10)), kd_diff: k - d, kast: Math.round(rnd(58, 86)), adr: Math.round(rnd(95, 185) * 10) / 10,
          hs_pct: Math.round(rnd(18, 36)), first_kills: fk, first_deaths: Math.round(rnd(0, 5)),
        });
      }
    }
  }
  // made-up round history (team1 starts on attack) and per-side splits for the same maps
  const details: MapDetail[] = [];
  for (const [mapId, , , r1, r2] of statMaps) {
    const w = r1 > r2 ? 1 : 2;
    const seq: (1 | 2)[] = [...Array(r1).fill(1), ...Array(r2).fill(2)];
    seq.splice(seq.lastIndexOf(w), 1);
    for (let i = seq.length - 1; i > 0; i--) {
      const j = Math.floor(rnd(0, i + 1));
      [seq[i], seq[j]] = [seq[j], seq[i]];
    }
    seq.push(w);
    const rounds: Round[] = seq.map((t, i) => {
      const t1Atk = i < 12 ? true : i < 24 ? false : (i - 24) % 2 === 0;
      const side = (t === 1) === t1Atk ? 'atk' : 'def';
      const x = rnd(0, 1);
      const how = x < 0.6 ? 'elim' : side === 'atk' ? 'boom' : x < 0.9 ? 'defuse' : 'time';
      return { w: t, side, how };
    });
    details.push({ id: mapId, rounds, vod_url: details.length === 0 ? 'https://www.youtube.com/@VALORANTjp/videos' : null, detail_note: mapId === 1016 ? 'サンプルのデータです。' : null });
  }
  const sides = stats.map((r) => {
    const h = (x: number | null) => Math.round((x ?? 0) * rnd(0.35, 0.65));
    const atk = { k: h(r.kills), d: h(r.deaths), a: h(r.assists) };
    return { id: r.id!, sides: { atk, def: { k: (r.kills ?? 0) - atk.k, d: (r.deaths ?? 0) - atk.d, a: (r.assists ?? 0) - atk.a } } };
  });
  const playerTeams: PlayerTeam[] = [
    { id: 1, player_id: pid.get('Dep')!, team_slug: 'reject', team_name: null, joined_on: '2026-11-01', left_on: null, role: 'Duelist', note: 'サンプル' },
    { id: 2, player_id: pid.get('Dep')!, team_slug: 'zeta-division', team_name: null, joined_on: '2021-01-01', left_on: '2024-11-30', role: 'Duelist', note: 'サンプル' },
  ];
  return { tournaments, matches, maps, players, stats, playerTeams, details, sides };
}

let store: LiveStore | null = null;
export const liveFixture = (): LiveStore => (store ??= build());
