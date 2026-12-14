// Series / bracket logic: winners, auto-advance to the next match slots, bracket layout (all screen sizes),
// rounds, the match to bring into view, standings for group / swiss stages. Pure (unit-tested).
import type { BracketSide, Match, MatchMap, Tournament } from './types.ts';

type Side = 1 | 2;
type MatchLike = Pick<Match, 'status' | 'score1' | 'score2' | 'best_of'>;

/** Maps needed to win the series (BO3 → 2, BO5 → 3, BO1 → 1). */
export const winsNeeded = (bo: number | null | undefined) => Math.floor((bo && bo > 0 ? bo : 1) / 2) + 1;

/** Winner of a finished map (null while live / tied / missing scores). */
export function mapWinner(m: Pick<MatchMap, 'status' | 'score1' | 'score2'>): Side | null {
  if (m.status !== 'finished' || m.score1 == null || m.score2 == null || m.score1 === m.score2) return null;
  return m.score1 > m.score2 ? 1 : 2;
}

/** Series score from finished maps. */
export function seriesFromMaps(maps: Pick<MatchMap, 'status' | 'score1' | 'score2'>[]): { s1: number; s2: number } {
  let s1 = 0;
  let s2 = 0;
  for (const m of maps) {
    const w = mapWinner(m);
    if (w === 1) s1++;
    else if (w === 2) s2++;
  }
  return { s1, s2 };
}

/** One side has won enough maps. */
export function isDecided(s1: number | null, s2: number | null, bo: number | null | undefined): boolean {
  const n = winsNeeded(bo);
  return (s1 ?? 0) >= n || (s2 ?? 0) >= n;
}

/** Winner of a finished series (by series score). */
export function seriesWinner(m: MatchLike): Side | null {
  if (m.status !== 'finished' || m.score1 == null || m.score2 == null || m.score1 === m.score2) return null;
  return m.score1 > m.score2 ? 1 : 2;
}

export interface SlotUpdate {
  matchId: number;
  slot: Side;
  slug: string | null;
  name: string | null;
}

type Routable = Pick<Match, 'team1_slug' | 'team1_name' | 'team2_slug' | 'team2_name' | 'next_match_id' | 'next_match_slot' | 'loser_next_match_id' | 'loser_next_match_slot'>;

const teamOf = (m: Routable, s: Side) => (s === 1 ? { slug: m.team1_slug, name: m.team1_name } : { slug: m.team2_slug, name: m.team2_name });
const okSlot = (s: number | null | undefined): s is Side => s === 1 || s === 2;

/** Where the winner and the loser go (empty when the match has no routing). */
export function advancePlan(m: Routable, winner: Side): SlotUpdate[] {
  const out: SlotUpdate[] = [];
  const loser: Side = winner === 1 ? 2 : 1;
  if (m.next_match_id && okSlot(m.next_match_slot)) out.push({ matchId: m.next_match_id, slot: m.next_match_slot, ...teamOf(m, winner) });
  if (m.loser_next_match_id && okSlot(m.loser_next_match_slot)) out.push({ matchId: m.loser_next_match_id, slot: m.loser_next_match_slot, ...teamOf(m, loser) });
  return out;
}

const sameTeam = (a: { slug: string | null; name: string | null }, b: { slug: string | null; name: string | null }) =>
  (!!a.slug && a.slug === b.slug) || (!a.slug && !b.slug && !!a.name && a.name === b.name);

/**
 * Undo an advance (a finished match is re-opened): clears the routed slots that still hold one of this match's
 * teams, but only in next matches that have not started.
 */
export function retractPlan(m: Routable, targets: Pick<Match, 'id' | 'status' | 'team1_slug' | 'team1_name' | 'team2_slug' | 'team2_name'>[]): SlotUpdate[] {
  const out: SlotUpdate[] = [];
  const mine = [teamOf(m, 1), teamOf(m, 2)];
  const check = (id: number | null, slot: number | null) => {
    if (!id || !okSlot(slot)) return;
    const t = targets.find((x) => x.id === id);
    if (!t || t.status !== 'upcoming') return;
    const cur = slot === 1 ? { slug: t.team1_slug, name: t.team1_name } : { slug: t.team2_slug, name: t.team2_name };
    if (mine.some((x) => sameTeam(x, cur))) out.push({ matchId: id, slot, slug: null, name: null });
  };
  check(m.next_match_id, m.next_match_slot);
  check(m.loser_next_match_id, m.loser_next_match_slot);
  return out;
}

/** Column patch for a slot update. */
export const slotPatch = (u: SlotUpdate) =>
  u.slot === 1 ? { team1_slug: u.slug, team1_name: u.name } : { team2_slug: u.slug, team2_name: u.name };

// ------------------------------------------------------------------ rounds

export interface Round {
  key: string;
  side: BracketSide;
  round: number;
  label: string;
  matches: Match[];
  live: boolean;
  done: boolean;
}

const SIDE_ORDER: BracketSide[] = ['upper', 'middle', 'lower', 'final'];
const sideOf = (m: Match): BracketSide => m.bracket_side || 'upper';
const bySlot = (a: Match, b: Match) =>
  (a.bracket_slot ?? 999) - (b.bracket_slot ?? 999) || (a.start_time || '').localeCompare(b.start_time || '') || a.id - b.id;

/** Matches grouped into rounds: upper rounds, middle rounds (triple elimination), lower rounds, final. A match without bracket_round counts as round 1. */
export function roundsOf(matches: Match[]): Round[] {
  const map = new Map<string, Round>();
  for (const m of matches) {
    const side = sideOf(m);
    const round = m.bracket_round ?? 1;
    const key = `${side}-${round}`;
    let r = map.get(key);
    if (!r) {
      r = { key, side, round, label: '', matches: [], live: false, done: true };
      map.set(key, r);
    }
    r.matches.push(m);
  }
  const rounds = [...map.values()].sort((a, b) => SIDE_ORDER.indexOf(a.side) - SIDE_ORDER.indexOf(b.side) || a.round - b.round);
  for (const r of rounds) {
    r.matches.sort(bySlot);
    r.label = r.matches.find((m) => m.round_label)?.round_label || (r.side === 'final' ? 'グランドファイナル' : `${r.round}回戦`);
    r.live = r.matches.some((m) => m.status === 'live');
    r.done = r.matches.every((m) => m.status === 'finished');
  }
  return rounds;
}

/** Round to show first (live round, else next upcoming): a live round, else the round of the next upcoming match, else the last round. */
export function defaultRoundIndex(rounds: Round[]): number {
  const live = rounds.findIndex((r) => r.live);
  if (live >= 0) return live;
  let best = -1;
  let bestT = '';
  rounds.forEach((r, i) => {
    for (const m of r.matches) {
      if (m.status !== 'upcoming') continue;
      const t = m.start_time || '9999';
      if (best < 0 || t < bestT) {
        best = i;
        bestT = t;
      }
    }
  });
  return best >= 0 ? best : Math.max(0, rounds.length - 1);
}

/** Match to bring into view first: a live one, else the next upcoming one (earliest start), else the last one. */
export function focusMatchId(matches: Pick<Match, 'id' | 'status' | 'start_time'>[]): number | null {
  if (!matches.length) return null;
  const live = matches.find((m) => m.status === 'live');
  if (live) return live.id;
  const up = matches
    .filter((m) => m.status === 'upcoming')
    .sort((a, b) => (a.start_time || '9999').localeCompare(b.start_time || '9999') || a.id - b.id)[0];
  if (up) return up.id;
  return [...matches].sort((a, b) => (a.start_time || '').localeCompare(b.start_time || '') || a.id - b.id).at(-1)!.id;
}

/** The elimination stage to show as "the" bracket of a tournament: the one with the live / next match, else the first.
 *  Without elimination stages, matches that carry bracket positions; null when there is nothing to draw. */
export function bracketStage(t: Pick<Tournament, 'stages'>, matches: Match[]): { key: string; label: string; matches: Match[] } | null {
  const groups = (t.stages || [])
    .filter((s) => s.format === 'triple_elim' || s.format === 'double_elim' || s.format === 'single_elim')
    .map((s) => ({ key: s.key, label: s.label, matches: matches.filter((m) => m.stage === s.key) }))
    .filter((g) => g.matches.length);
  if (!groups.length) {
    if ((t.stages || []).length) return null;
    const b = matches.filter((m) => m.bracket_side || m.bracket_round);
    return b.length ? { key: 'other', label: '', matches: b } : null;
  }
  const f = focusMatchId(matches);
  return groups.find((g) => g.matches.some((m) => m.id === f)) || groups[0];
}

/** 「アッパー準決勝」→「準決勝」 for chips grouped under their side. */
export const shortRoundLabel = (label: string) => label.replace(/^(アッパー|ミドル|ローワー|Upper|Middle|Lower)\s*/i, '') || label;

// ------------------------------------------------------------------ layout (bracket, every screen size)

export interface LayoutOpts {
  w: number;
  h: number;
  colGap: number;
  rowGap: number;
  sectionGap: number;
  headerH: number;
  /** row for the side label (アッパー / ローワー) above each side's round headers */
  sideH: number;
}
export const DEFAULT_LAYOUT: LayoutOpts = { w: 204, h: 88, colGap: 36, rowGap: 16, sectionGap: 40, headerH: 34, sideH: 30 };

export interface LayoutBox { id: number; x: number; y: number; side: BracketSide; round: number }
export interface LayoutLine { from: number; to: number; d: string; state: 'done' | 'live' | 'todo' }
export interface LayoutHeader { x: number; y: number; label: string; side: BracketSide; first: boolean }
export interface LayoutSection { side: BracketSide; y: number; h: number }
export interface BracketLayout {
  sections: LayoutSection[];
  width: number;
  height: number;
  opts: LayoutOpts;
  boxes: LayoutBox[];
  lines: LayoutLine[];
  headers: LayoutHeader[];
}

export function layoutBracket(matches: Match[], o: LayoutOpts = DEFAULT_LAYOUT): BracketLayout {
  const rounds = roundsOf(matches);
  const pos = new Map<number, LayoutBox>();
  const headers: LayoutHeader[] = [];
  const sections: LayoutSection[] = [];
  const step = o.h + o.rowGap;
  const colsOf = (side: BracketSide) => rounds.filter((r) => r.side === side).length;
  const sideCols = Math.max(colsOf('upper'), colsOf('middle'), colsOf('lower'));
  const feedersOf = (id: number) => matches.filter((m) => m.next_match_id === id && pos.has(m.id));
  // side labels only when there is more than one side (a single elimination bracket has none)
  const sideH = new Set(rounds.filter((r) => r.side !== 'final').map((r) => r.side)).size > 1 ? o.sideH : 0;
  let top = 0;
  for (const side of SIDE_ORDER) {
    const rs = rounds.filter((r) => r.side === side);
    if (!rs.length) continue;
    if (side === 'final') continue; // placed after the others (its feeders come from both sides)
    const secTop = top;
    top += sideH;
    const y0 = top + o.headerH;
    let bottom = y0;
    rs.forEach((r, ci) => {
      const x = ci * (o.w + o.colGap);
      headers.push({ x, y: top, label: r.label, side, first: ci === 0 });
      let prevY = -Infinity;
      const prevN = ci > 0 ? rs[ci - 1].matches.length : r.matches.length;
      const ratio = Math.max(1, prevN / r.matches.length);
      r.matches.forEach((m, i) => {
        const f = feedersOf(m.id).filter((x) => pos.get(x.id)!.side === side);
        let y = f.length ? f.reduce((s, x) => s + pos.get(x.id)!.y, 0) / f.length : ci === 0 ? y0 + i * step : y0 + i * step * ratio + ((ratio - 1) * step) / 2;
        y = Math.max(y, prevY + step);
        prevY = y;
        pos.set(m.id, { id: m.id, x, y, side, round: r.round });
        bottom = Math.max(bottom, y + o.h);
      });
    });
    sections.push({ side, y: secTop, h: bottom - secTop });
    top = bottom + o.sectionGap;
  }
  const finals = rounds.filter((r) => r.side === 'final');
  const firstSideTop = headers.length ? headers[0].y : 0;
  finals.forEach((r, ci) => {
    const x = (sideCols + ci) * (o.w + o.colGap);
    let prevY = -Infinity;
    let minY = Infinity;
    r.matches.forEach((m, i) => {
      const f = feedersOf(m.id);
      let y = f.length ? f.reduce((s, x) => s + pos.get(x.id)!.y, 0) / f.length : firstSideTop + o.headerH + i * step;
      y = Math.max(y, prevY + step);
      prevY = y;
      minY = Math.min(minY, y);
      pos.set(m.id, { id: m.id, x, y, side: 'final', round: r.round });
    });
    headers.push({ x, y: Math.max(0, minY - o.headerH), label: r.label, side: 'final', first: ci === 0 });
  });
  const boxes = [...pos.values()];
  const lines: LayoutLine[] = [];
  for (const m of matches) {
    const a = pos.get(m.id);
    const b = m.next_match_id ? pos.get(m.next_match_id) : undefined;
    if (!a || !b || b.x <= a.x) continue;
    const x1 = a.x + o.w;
    const y1 = a.y + o.h / 2;
    const x2 = b.x;
    const y2 = b.y + o.h / 2;
    const xm = x2 - o.colGap / 2;
    const d = y1 === y2 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}H${xm}V${y2}H${x2}`;
    lines.push({ from: m.id, to: b.id, d, state: m.status === 'finished' ? 'done' : m.status === 'live' ? 'live' : 'todo' });
  }
  const width = boxes.length ? Math.max(...boxes.map((b) => b.x)) + o.w : 0;
  const height = boxes.length ? Math.max(...boxes.map((b) => b.y)) + o.h : 0;
  return { width, height, opts: o, boxes, lines, headers, sections };
}

// ------------------------------------------------------------------ standings (group / swiss / round robin)

export interface Standing {
  key: string;
  slug: string | null;
  name: string;
  w: number;
  l: number;
  mapW: number;
  mapL: number;
  rd: number;
}

export function standings(matches: Match[]): Standing[] {
  const map = new Map<string, Standing>();
  const get = (slug: string | null, name: string | null) => {
    const key = slug || (name || '').trim();
    if (!key) return null;
    let s = map.get(key);
    if (!s) map.set(key, (s = { key, slug, name: name || slug || key, w: 0, l: 0, mapW: 0, mapL: 0, rd: 0 }));
    return s;
  };
  for (const m of matches) {
    const a = get(m.team1_slug, m.team1_name);
    const b = get(m.team2_slug, m.team2_name);
    if (!a || !b || m.status !== 'finished') continue;
    const w = seriesWinner(m);
    if (w === 1) (a.w++, b.l++);
    else if (w === 2) (b.w++, a.l++);
    a.mapW += m.score1 ?? 0;
    a.mapL += m.score2 ?? 0;
    b.mapW += m.score2 ?? 0;
    b.mapL += m.score1 ?? 0;
    for (const mp of m.maps || []) {
      if (mp.status !== 'finished' || mp.score1 == null || mp.score2 == null) continue;
      a.rd += mp.score1 - mp.score2;
      b.rd += mp.score2 - mp.score1;
    }
  }
  return [...map.values()].sort((x, y) => y.w - x.w || x.l - y.l || y.mapW - y.mapL - (x.mapW - x.mapL) || y.rd - x.rd || x.name.localeCompare(y.name));
}
