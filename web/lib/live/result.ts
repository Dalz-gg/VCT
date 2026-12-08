// Match result view model: per-map panels (round history, half scores, pistols) + player tables (all / attack / defence),
// and a 全マップ panel with totals. Pure (unit-tested); the page passes the result to <MatchResult>.
import type { MapDetail, MatchMap, Player, Round, SideLine, StatRow, StatSides } from './types.ts';

export type Side = 'all' | 'atk' | 'def';

export interface StatLine {
  k: number | null;
  d: number | null;
  a: number | null;
  rating: number | null;
  acs: number | null;
  kast: number | null;
  adr: number | null;
  hs: number | null;
  fk: number | null;
  fd: number | null;
}
export interface PRow {
  player_id: number;
  ign: string;
  country: string | null;
  agents: string[];
  all: StatLine;
  atk: SideLine | null;
  def: SideLine | null;
  /** rounds played (all / on attack / on defence) — weights for the 全マップ averages */
  w: { all: number; atk: number; def: number };
}
export interface TeamSum {
  /** rounds won (this map / all maps) */
  won: number;
  atkWon: number;
  atkPlayed: number;
  defWon: number;
  defPlayed: number;
  pistolWon: number;
  pistolPlayed: number;
}
export interface Half {
  label: string;
  s1: number;
  s2: number;
}
export interface MapPanel {
  key: string;
  order: number | null;
  name: string;
  s1: number | null;
  s2: number | null;
  winner: 1 | 2 | null;
  pick: string | null;
  vod: string | null;
  note: string | null;
  rounds: Round[];
  halves: Half[];
  /** [team1, team2] */
  rows: [PRow[], PRow[]];
  sums: [TeamSum, TeamSum] | null;
  hasSides: boolean;
  /** columns beyond K/D/A that have data */
  extra: (keyof StatLine)[];
}

const EXTRA: (keyof StatLine)[] = ['rating', 'acs', 'kast', 'adr', 'hs', 'fk', 'fd'];
const arr = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);

/** keep only well-formed rounds (data comes from jsonb) */
export function cleanRounds(x: unknown): Round[] {
  const out: Round[] = [];
  for (const r of arr<Record<string, unknown>>(x)) {
    if (!r || (r.w !== 1 && r.w !== 2)) return out;
    const side = r.side === 'atk' || r.side === 'def' ? r.side : null;
    const how = r.how === 'elim' || r.how === 'boom' || r.how === 'defuse' || r.how === 'time' ? r.how : null;
    out.push({ w: r.w, side, how, ...(r.est ? { est: true } : {}) });
  }
  return out;
}

/** 前半 (1–12) / 後半 (13–24) / OT (25–) round scores */
export function halves(rounds: Round[]): Half[] {
  const parts: [string, number, number][] = [['前半', 0, 12], ['後半', 12, 24], ['OT', 24, Infinity]];
  return parts
    .map(([label, a, b]) => {
      const rs = rounds.slice(a, b);
      return { label, s1: rs.filter((r) => r.w === 1).length, s2: rs.filter((r) => r.w === 2).length, n: rs.length };
    })
    .filter((h) => h.n > 0)
    .map(({ label, s1, s2 }) => ({ label, s1, s2 }));
}

/** the side team `t` played in round i (0-based), from any round whose winner side is known */
export function sideOf(rounds: Round[], t: 1 | 2, i: number): 'atk' | 'def' | null {
  const ref = rounds.findIndex((r) => r.side);
  if (ref < 0) return null;
  const r = rounds[ref];
  const tRef: 'atk' | 'def' = r.w === t ? r.side! : r.side === 'atk' ? 'def' : 'atk';
  // the team's starting side, worked back from the reference round
  const flips = (n: number) => (n < 12 ? 0 : n < 24 ? 1 : n - 22); // 0-based: swaps before round n (OT starts on the first-half sides)
  const start = (flips(ref) % 2 === 0) === (tRef === 'atk') ? 'atk' : 'def';
  return flips(i) % 2 === 0 ? start : start === 'atk' ? 'def' : 'atk';
}

export function teamSums(rounds: Round[]): [TeamSum, TeamSum] {
  const z = (): TeamSum => ({ won: 0, atkWon: 0, atkPlayed: 0, defWon: 0, defPlayed: 0, pistolWon: 0, pistolPlayed: 0 });
  const out: [TeamSum, TeamSum] = [z(), z()];
  rounds.forEach((r, i) => {
    for (const t of [1, 2] as const) {
      const s = out[t - 1];
      const won = r.w === t;
      if (won) s.won++;
      const side = sideOf(rounds, t, i);
      if (side === 'atk') {
        s.atkPlayed++;
        if (won) s.atkWon++;
      } else if (side === 'def') {
        s.defPlayed++;
        if (won) s.defWon++;
      }
      if (i === 0 || i === 12) {
        s.pistolPlayed++;
        if (won) s.pistolWon++;
      }
    }
  });
  return out;
}
export function addSums(a: TeamSum, b: TeamSum): TeamSum {
  return {
    won: a.won + b.won, atkWon: a.atkWon + b.atkWon, atkPlayed: a.atkPlayed + b.atkPlayed, defWon: a.defWon + b.defWon,
    defPlayed: a.defPlayed + b.defPlayed, pistolWon: a.pistolWon + b.pistolWon, pistolPlayed: a.pistolPlayed + b.pistolPlayed,
  };
}

const RATE = ['rating', 'acs', 'kast', 'adr', 'hs'] as const;
const DP: Record<(typeof RATE)[number], number> = { rating: 2, acs: 0, kast: 0, adr: 1, hs: 0 };

function okLine(x: unknown): SideLine | null {
  const o = x as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return null;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const k = n(o.k);
  const d = n(o.d);
  const a = n(o.a);
  if (k == null || d == null || a == null) return null;
  return { k, d, a, rating: n(o.rating), acs: n(o.acs), kast: n(o.kast), adr: n(o.adr), hs: n(o.hs), fk: n(o.fk), fd: n(o.fd) };
}

function line(s: StatRow): StatLine {
  return {
    k: s.kills, d: s.deaths, a: s.assists, rating: s.rating, acs: s.acs, kast: s.kast, adr: s.adr, hs: s.hs_pct, fk: s.first_kills, fd: s.first_deaths,
  };
}

/** K/D/A/FK/FD summed; Rating/ACS/KAST/ADR/HS% averaged, weighted by rounds played */
function combine(parts: { l: Partial<StatLine>; w: number }[]): StatLine {
  const tot = (k: 'k' | 'd' | 'a' | 'fk' | 'fd') => {
    const v = parts.map((p) => p.l[k]).filter((x): x is number => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) : null;
  };
  const out: StatLine = { k: tot('k'), d: tot('d'), a: tot('a'), fk: tot('fk'), fd: tot('fd'), rating: null, acs: null, kast: null, adr: null, hs: null };
  for (const k of RATE) {
    const v = parts.filter((p) => p.l[k] != null);
    const w = v.reduce((a, p) => a + (p.w || 1), 0);
    if (v.length) out[k] = Math.round((v.reduce((a, p) => a + p.l[k]! * (p.w || 1), 0) / w) * 10 ** DP[k]) / 10 ** DP[k];
  }
  return out;
}

function sumRows(rows: PRow[]): PRow {
  const f = rows[0];
  const side = (s: 'atk' | 'def'): SideLine | null => {
    if (rows.some((r) => !r[s])) return null;
    const c = combine(rows.map((r) => ({ l: r[s]!, w: r.w[s] })));
    return { ...c, k: c.k ?? 0, d: c.d ?? 0, a: c.a ?? 0 };
  };
  return {
    player_id: f.player_id, ign: f.ign, country: f.country,
    agents: [...new Set(rows.flatMap((r) => r.agents))],
    all: combine(rows.map((r) => ({ l: r.all, w: r.w.all }))),
    atk: side('atk'), def: side('def'),
    w: rows.reduce((a, r) => ({ all: a.all + r.w.all, atk: a.atk + r.w.atk, def: a.def + r.w.def }), { all: 0, atk: 0, def: 0 }),
  };
}

const extraOf = (rows: PRow[]) => EXTRA.filter((k) => rows.some((r) => r.all[k] != null || r.atk?.[k] != null || r.def?.[k] != null));
const byK = (a: PRow, b: PRow) => (b.all.k ?? -1) - (a.all.k ?? -1) || a.ign.localeCompare(b.ign);

export interface ResultInput {
  team1: { slug: string | null; name: string };
  team2: { slug: string | null; name: string };
  maps: MatchMap[];
  details: MapDetail[];
  stats: StatRow[];
  sides: { id: number; sides: StatSides | null }[];
  players: Player[];
  pickLabel: (p: string | null) => string;
  winnerOf: (m: MatchMap) => 1 | 2 | null;
}

export function buildResult(x: ResultInput): MapPanel[] {
  const pBy = new Map(x.players.map((p) => [p.id, p]));
  const sideBy = new Map(x.sides.map((s) => [s.id, s.sides]));
  const detBy = new Map(x.details.map((d) => [d.id, d]));
  const teamIdx = (s: StatRow): 0 | 1 | null => {
    const slug = s.team_slug || pBy.get(s.player_id)?.team_slug || null;
    if (slug && slug === x.team1.slug) return 0;
    if (slug && slug === x.team2.slug) return 1;
    return null;
  };
  const panels: MapPanel[] = [];
  const all: [Map<number, PRow[]>, Map<number, PRow[]>] = [new Map(), new Map()];
  let sumAll: [TeamSum, TeamSum] | null = null;
  let anySides = false;
  for (const mp of x.maps) {
    if (mp.status !== 'finished') continue;
    const det = detBy.get(mp.id);
    const rounds = cleanRounds(det?.rounds);
    const rows: [PRow[], PRow[]] = [[], []];
    let sidesHere = false;
    for (const s of x.stats.filter((r) => r.match_map_id === mp.id)) {
      const t = teamIdx(s);
      if (t == null) continue;
      const p = pBy.get(s.player_id);
      const sd = s.id != null ? sideBy.get(s.id) : null;
      const row: PRow = {
        player_id: s.player_id, ign: p?.ign || `#${s.player_id}`, country: p?.country || null, agents: s.agent ? [s.agent] : [],
        all: line(s), atk: okLine(sd?.atk), def: okLine(sd?.def), w: { all: 0, atk: 0, def: 0 },
      };
      if (row.atk && row.def) sidesHere = true;
      rows[t].push(row);
      const list = all[t].get(s.player_id) || [];
      list.push(row);
      all[t].set(s.player_id, list);
    }
    if (!rounds.length && !rows[0].length && !rows[1].length) continue;
    rows[0].sort(byK);
    rows[1].sort(byK);
    anySides ||= sidesHere;
    const sums = rounds.length ? teamSums(rounds) : null;
    const total = rounds.length || (mp.score1 ?? 0) + (mp.score2 ?? 0);
    rows.forEach((list, t) => {
      const sm = sums?.[t];
      for (const r of list) r.w = { all: total, atk: sm ? sm.atkPlayed : total / 2, def: sm ? sm.defPlayed : total / 2 };
    });
    if (sums) sumAll = sumAll ? [addSums(sumAll[0], sums[0]), addSums(sumAll[1], sums[1])] : sums;
    panels.push({
      key: `m${mp.map_order}`, order: mp.map_order, name: mp.map_name || `マップ${mp.map_order}`, s1: mp.score1, s2: mp.score2, winner: x.winnerOf(mp),
      pick: mp.picked_by ? x.pickLabel(mp.picked_by) : null, vod: det?.vod_url || null, note: det?.detail_note || null,
      rounds, halves: halves(rounds), rows, sums, hasSides: sidesHere, extra: extraOf([...rows[0], ...rows[1]]),
    });
  }
  if (panels.length > 1) {
    const agg = (m: Map<number, PRow[]>) => [...m.values()].map(sumRows).sort(byK);
    const rows: [PRow[], PRow[]] = [agg(all[0]), agg(all[1])];
    const w1 = panels.filter((p) => p.winner === 1).length;
    const w2 = panels.filter((p) => p.winner === 2).length;
    panels.unshift({
      key: 'all', order: null, name: '全マップ', s1: w1, s2: w2, winner: w1 > w2 ? 1 : w2 > w1 ? 2 : null, pick: null, vod: null, note: null,
      rounds: [], halves: [], rows, sums: sumAll, hasSides: anySides && rows.every((t) => t.every((r) => r.atk && r.def)), extra: extraOf([...rows[0], ...rows[1]]),
    });
  }
  return panels;
}
