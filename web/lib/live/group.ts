// Grouping / summary helpers for the LIVE hub, schedule, results and tournament pages. Pure (unit-tested).
import { seriesWinner } from './bracket.ts';
import { jstDay } from './time.ts';
import type { Match } from './types.ts';

const DOW = ['日', '月', '火', '水', '木', '金', '土'];

export interface DayGroup<T> {
  /** "2026-12-07" (JST) or "tbd" */
  key: string;
  items: T[];
}

/** Groups items by JST day, keeping the input order (undated ones → "tbd", always last). */
export function groupByDay<T>(items: T[], startOf: (x: T) => string | null | undefined): DayGroup<T>[] {
  const out: DayGroup<T>[] = [];
  const tbd: T[] = [];
  for (const x of items) {
    const s = startOf(x);
    const k = s ? jstDay(s) : '';
    if (!k) {
      tbd.push(x);
      continue;
    }
    const g = out.find((d) => d.key === k);
    if (g) g.items.push(x);
    else out.push({ key: k, items: [x] });
  }
  if (tbd.length) out.push({ key: 'tbd', items: tbd });
  return out;
}

const ymdUtc = (k: string) => Date.parse(`${k}T00:00:00Z`);

/** Day tab label: 「今日」「明日」「昨日」 + 「12/9」「水」 parts. */
export function dayTab(key: string, todayKey: string): { rel: string; date: string; dow: string } {
  if (key === 'tbd') return { rel: '日程未定', date: '', dow: '' };
  const d = new Date(ymdUtc(key));
  const diff = Math.round((ymdUtc(key) - ymdUtc(todayKey)) / 86400e3);
  const rel = diff === 0 ? '今日' : diff === 1 ? '明日' : diff === -1 ? '昨日' : '';
  return { rel, date: `${d.getUTCMonth() + 1}/${d.getUTCDate()}`, dow: DOW[d.getUTCDay()] };
}

export interface TournamentSummary {
  total: number;
  finished: number;
  live: number;
  upcoming: number;
  /** next match not started yet (soonest) */
  next: Match | null;
  /** latest finished match */
  last: Match | null;
  /** winner of the last match of a finished bracket (grand final) */
  champion: { slug: string | null; name: string | null } | null;
}

export function summarize(matches: Match[], now: number): TournamentSummary {
  const by = (a: Match, b: Match) => (a.start_time || '9999').localeCompare(b.start_time || '9999') || a.id - b.id;
  const fin = matches.filter((m) => m.status === 'finished').sort(by);
  const up = matches.filter((m) => m.status === 'upcoming').sort(by);
  const final = matches.find((m) => m.bracket_side === 'final' && !m.next_match_id);
  const w = final ? seriesWinner(final) : null;
  return {
    total: matches.length,
    finished: fin.length,
    live: matches.filter((m) => m.status === 'live').length,
    upcoming: up.length,
    next: up.find((m) => !m.start_time || Date.parse(m.start_time) > now - 3600e3) || null,
    last: fin.at(-1) || null,
    champion: final && w ? (w === 1 ? { slug: final.team1_slug, name: final.team1_name } : { slug: final.team2_slug, name: final.team2_name }) : null,
  };
}

/** Matches starting within the next `days` days (live ones included). */
export function countWithin(matches: Pick<Match, 'status' | 'start_time'>[], now: number, days = 7): number {
  return matches.filter((m) => m.status === 'live' || (m.status === 'upcoming' && !!m.start_time && Date.parse(m.start_time) < now + days * 86400e3)).length;
}
