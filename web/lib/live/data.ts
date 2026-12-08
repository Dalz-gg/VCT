import 'server-only';
// LIVE data layer (public reads with the publishable key; RLS: match tables are public).
// Without Supabase every function returns { configured: false } and the pages show 「準備中」.
// DEV_LIVE_FIXTURE=1 (next dev only) serves lib/live/fixture.ts instead.
// Errors: during the build / in dev → treated as "not configured" (warn); in production at runtime → thrown,
// so ISR keeps serving the last good page.
import { cache } from 'react';
import { createPublicSupabase } from '../supabase/server';
import { bracketStage } from './bracket';
import { liveFixture, liveFixtureOn, type LiveStore } from './fixture';
import {
  MAP_COLS, MAP_DETAIL_COLS, MATCH_COLS, PLAYER_COLS, STAT_COLS, STAT_SIDE_COLS, TOURNAMENT_COLS,
  type MapDetail, type Match, type MatchMap, type Player, type PlayerTeam, type StatRow, type StatSides, type Tournament,
} from './types';

const fallbackOk = () => process.env.NEXT_PHASE === 'phase-production-build' || process.env.NODE_ENV !== 'production';
let downUntil = 0;

type Sb = NonNullable<ReturnType<typeof createPublicSupabase>>;

async function run<T>(what: string, fn: (sb: Sb) => Promise<T>): Promise<T | null> {
  const sb = createPublicSupabase();
  if (!sb || (fallbackOk() && Date.now() < downUntil)) return null;
  try {
    return await fn(sb);
  } catch (e) {
    if (!fallbackOk()) throw new Error(`Supabase から${what}を読めませんでした: ${(e as Error).message}`);
    if (Date.now() >= downUntil) console.warn(`! Supabase から${what}を読めませんでした: ${(e as Error).message}`);
    downUntil = Date.now() + 60_000;
    return null;
  }
}

function must<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? ([] as unknown)) as T;
}

const arr = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
export function normTournament(t: Tournament): Tournament {
  return { ...t, stages: arr(t.stages), stream_urls: arr(t.stream_urls) };
}
export function normMatch(m: Match): Match {
  return { ...m, stream_urls: arr(m.stream_urls), vod_urls: arr(m.vod_urls), time_tbd: !!m.time_tbd };
}
const byStart = (a: Match, b: Match) => (a.start_time || '9999').localeCompare(b.start_time || '9999') || a.id - b.id;
const withMaps = (ms: Match[], maps: MatchMap[]) =>
  ms.map((m) => ({ ...m, maps: maps.filter((x) => x.match_id === m.id).sort((a, b) => a.map_order - b.map_order) }));

async function mapsFor(sb: Sb, ids: number[]): Promise<MatchMap[]> {
  if (!ids.length) return [];
  return must<MatchMap[]>(await sb.from('match_maps').select(MAP_COLS).in('match_id', ids).order('map_order').limit(2000));
}
async function tournamentsFor(sb: Sb, ids: (number | null)[]): Promise<Tournament[]> {
  const u = [...new Set(ids.filter((x): x is number => x != null))];
  if (!u.length) return [];
  return must<Tournament[]>(await sb.from('tournaments').select(TOURNAMENT_COLS).in('id', u)).map(normTournament);
}

// ------------------------------------------------------------------ /live

export interface LiveOverview {
  configured: boolean;
  fixture: boolean;
  live: Match[];
  upcoming: Match[];
  recent: Match[];
  tournaments: Tournament[];
  /** featured (or live) tournaments, display order */
  featured: Tournament[];
}

const EMPTY: LiveOverview = { configured: false, fixture: false, live: [], upcoming: [], recent: [], tournaments: [], featured: [] };
const featuredOf = (ts: Tournament[]) =>
  ts.filter((t) => t.is_featured || t.status === 'live').sort((a, b) => a.display_order - b.display_order || (a.start_date || '').localeCompare(b.start_date || ''));

/** Upcoming = not started, or started less than 6 hours ago but not updated yet. */
const UPCOMING_GRACE = 6 * 3600e3;

function overviewFrom(s: LiveStore, now: number): LiveOverview {
  const ms = withMaps(s.matches, s.maps);
  return {
    configured: true,
    fixture: true,
    live: ms.filter((m) => m.status === 'live').sort(byStart),
    upcoming: ms.filter((m) => m.status === 'upcoming' && (!m.start_time || Date.parse(m.start_time) > now - UPCOMING_GRACE)).sort(byStart).slice(0, 12),
    recent: ms.filter((m) => m.status === 'finished').sort((a, b) => byStart(b, a)).slice(0, 8),
    tournaments: s.tournaments,
    featured: featuredOf(s.tournaments),
  };
}

export const getLiveOverview = cache(async (): Promise<LiveOverview> => {
  const now = Date.now();
  if (liveFixtureOn()) return overviewFrom(liveFixture(), now);
  const r = await run('LIVE', async (sb) => {
    const [live, upcoming, recent, featured] = await Promise.all([
      sb.from('matches').select(MATCH_COLS).eq('status', 'live').order('start_time').limit(10),
      sb.from('matches').select(MATCH_COLS).eq('status', 'upcoming').gte('start_time', new Date(now - UPCOMING_GRACE).toISOString()).order('start_time').limit(12),
      sb.from('matches').select(MATCH_COLS).eq('status', 'finished').order('start_time', { ascending: false }).limit(8),
      sb.from('tournaments').select(TOURNAMENT_COLS).or('is_featured.eq.true,status.eq.live').order('display_order').limit(12),
    ]);
    const l = must<Match[]>(live).map(normMatch);
    const u = must<Match[]>(upcoming).map(normMatch);
    const f = must<Match[]>(recent).map(normMatch);
    const ft = must<Tournament[]>(featured).map(normTournament);
    const maps = await mapsFor(sb, l.map((m) => m.id));
    const more = await tournamentsFor(sb, [...l, ...u, ...f].map((m) => m.tournament_id).filter((id) => !ft.some((t) => t.id === id)));
    return {
      configured: true,
      fixture: false,
      live: withMaps(l, maps),
      upcoming: u,
      recent: f,
      tournaments: [...ft, ...more],
      featured: featuredOf(ft),
    } satisfies LiveOverview;
  });
  return r ?? EMPTY;
});

/** Number of live matches (nav red dot). */
export async function getLiveCount(): Promise<{ configured: boolean; live: number }> {
  if (liveFixtureOn()) return { configured: true, live: liveFixture().matches.filter((m) => m.status === 'live').length };
  const r = await run('LIVE の件数', async (sb) => {
    const { count, error } = await sb.from('matches').select('id', { count: 'exact', head: true }).eq('status', 'live');
    if (error) throw new Error(error.message);
    return count ?? 0;
  });
  return { configured: r !== null, live: r ?? 0 };
}

// ------------------------------------------------------------------ /live/schedule, /live/results, /live/tournaments

export interface MatchList {
  configured: boolean;
  fixture: boolean;
  matches: Match[];
  tournaments: Tournament[];
}
const EMPTY_LIST: MatchList = { configured: false, fixture: false, matches: [], tournaments: [] };

/** Live + upcoming matches (started less than 6 h ago or later, plus undated ones), soonest first. Live ones carry maps. */
export const getSchedule = cache(async (): Promise<MatchList> => {
  const now = Date.now();
  if (liveFixtureOn()) {
    const s = liveFixture();
    const ms = withMaps(
      s.matches.filter((m) => m.status === 'live' || (m.status === 'upcoming' && (!m.start_time || Date.parse(m.start_time) > now - UPCOMING_GRACE))),
      s.maps,
    ).sort(byStart);
    return { configured: true, fixture: true, matches: ms, tournaments: s.tournaments };
  }
  const r = await run('日程', async (sb) => {
    const [live, up, tbd] = await Promise.all([
      sb.from('matches').select(MATCH_COLS).eq('status', 'live').order('start_time').limit(20),
      sb.from('matches').select(MATCH_COLS).eq('status', 'upcoming').gte('start_time', new Date(now - UPCOMING_GRACE).toISOString()).order('start_time').limit(200),
      sb.from('matches').select(MATCH_COLS).eq('status', 'upcoming').is('start_time', null).limit(50),
    ]);
    const l = must<Match[]>(live).map(normMatch);
    const ms = [...l, ...must<Match[]>(up).map(normMatch), ...must<Match[]>(tbd).map(normMatch)];
    const maps = await mapsFor(sb, l.map((m) => m.id));
    return { configured: true, fixture: false, matches: withMaps(ms, maps).sort(byStart), tournaments: await tournamentsFor(sb, ms.map((m) => m.tournament_id)) };
  });
  return r ?? EMPTY_LIST;
});

/** Finished matches, newest first, with their maps (score pills). */
export const getResults = cache(async (limit = 150): Promise<MatchList> => {
  if (liveFixtureOn()) {
    const s = liveFixture();
    const ms = withMaps(s.matches.filter((m) => m.status === 'finished'), s.maps).sort((a, b) => byStart(b, a)).slice(0, limit);
    return { configured: true, fixture: true, matches: ms, tournaments: s.tournaments };
  }
  const r = await run('結果', async (sb) => {
    const ms = must<Match[]>(await sb.from('matches').select(MATCH_COLS).eq('status', 'finished').order('start_time', { ascending: false }).limit(limit)).map(normMatch);
    const maps = await mapsFor(sb, ms.map((m) => m.id));
    return { configured: true, fixture: false, matches: withMaps(ms, maps), tournaments: await tournamentsFor(sb, ms.map((m) => m.tournament_id)) };
  });
  return r ?? EMPTY_LIST;
});

/** Every tournament (newest first) for /live/tournaments. */
export const getTournamentList = cache(async (): Promise<{ configured: boolean; tournaments: Tournament[] }> => {
  const sort = (ts: Tournament[]) =>
    [...ts].sort((a, b) => a.display_order - b.display_order || (b.start_date || '').localeCompare(a.start_date || ''));
  if (liveFixtureOn()) return { configured: true, tournaments: sort(liveFixture().tournaments) };
  const r = await run('大会の一覧', async (sb) =>
    sort(must<Tournament[]>(await sb.from('tournaments').select(TOURNAMENT_COLS).order('start_date', { ascending: false }).limit(60)).map(normTournament)),
  );
  return { configured: r !== null, tournaments: r ?? [] };
});

// ------------------------------------------------------------------ /live/[tournament]

export interface TournamentPage {
  configured: boolean;
  tournament: Tournament | null;
  matches: Match[];
}

export const getTournamentPage = cache(async (slug: string): Promise<TournamentPage> => {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) return { configured: true, tournament: null, matches: [] };
  if (liveFixtureOn()) {
    const s = liveFixture();
    const t = s.tournaments.find((x) => x.slug === slug) || null;
    return { configured: true, tournament: t, matches: t ? withMaps(s.matches.filter((m) => m.tournament_id === t.id), s.maps).sort(byStart) : [] };
  }
  const r = await run('大会', async (sb) => {
    const t = must<Tournament[]>(await sb.from('tournaments').select(TOURNAMENT_COLS).eq('slug', slug).limit(1))[0];
    if (!t) return { configured: true, tournament: null, matches: [] };
    const ms = must<Match[]>(await sb.from('matches').select(MATCH_COLS).eq('tournament_id', t.id).order('start_time').limit(500)).map(normMatch);
    const maps = await mapsFor(sb, ms.map((m) => m.id));
    return { configured: true, tournament: normTournament(t), matches: withMaps(ms, maps).sort(byStart) };
  });
  return r ?? { configured: false, tournament: null, matches: [] };
});

/** Slugs for generateStaticParams (featured / live ones are prebuilt; the rest render on first request). */
export async function getTournamentSlugs(): Promise<string[]> {
  if (liveFixtureOn()) return liveFixture().tournaments.map((t) => t.slug);
  const r = await run('大会の一覧', async (sb) =>
    must<{ slug: string }[]>(await sb.from('tournaments').select('slug').or('is_featured.eq.true,status.eq.live').limit(50)).map((x) => x.slug),
  );
  return r ?? [];
}

/**
 * Tournament whose bracket leads /live (and the home preview): the tournament of a live match, else a featured
 * live one, else the featured upcoming one starting soonest, else the first featured — the first of those that has
 * a bracket to draw.
 */
export async function getFeaturedBracket(ov: LiveOverview): Promise<{ tournament: Tournament; stage: { key: string; label: string; matches: Match[] } } | null> {
  if (!ov.configured) return null;
  const seen = new Set<number>();
  const order: Tournament[] = [];
  const add = (t: Tournament | undefined) => {
    if (t && !seen.has(t.id)) (seen.add(t.id), order.push(t));
  };
  for (const m of ov.live) add(ov.tournaments.find((t) => t.id === m.tournament_id));
  ov.featured.filter((t) => t.status === 'live').forEach(add);
  [...ov.featured].filter((t) => t.status === 'upcoming').sort((a, b) => (a.start_date || '9999').localeCompare(b.start_date || '9999')).forEach(add);
  ov.featured.forEach(add);
  for (const t of order.slice(0, 3)) {
    const p = await getTournamentPage(t.slug);
    if (!p.tournament) continue;
    const stage = bracketStage(p.tournament, p.matches);
    if (stage) return { tournament: p.tournament, stage };
  }
  return null;
}

/** Slug of the Japan qualifier tournament (the home 「日本予選 Finals」 card links to its bracket). */
export function japanQualifierSlug(ts: Tournament[]): string | null {
  const jp = ts.filter((t) => t.region === 'Japan' && (t.tier === 'qualifier' || /qualifier/i.test(t.slug)));
  const pick = jp.find((t) => t.status === 'live') || jp.sort((a, b) => (b.start_date || '').localeCompare(a.start_date || ''))[0];
  return pick?.slug ?? null;
}

// ------------------------------------------------------------------ /matches/[id]

export interface MatchPage {
  configured: boolean;
  match: Match | null;
  tournament: Tournament | null;
  stats: StatRow[];
  players: Player[];
  /** next matches (winner / loser routes) for 「勝者は…へ」 */
  next: Match[];
  /** round history / per-map VOD (0008; empty until applied) */
  details: MapDetail[];
  /** per-side K/D/A by player_map_stats.id (0008) */
  sides: { id: number; sides: StatSides | null }[];
  statsSource: string | null;
}

let detailsMissing = false;
/** 0008 columns: read separately so the page still works before setup-0008.sql is applied */
async function optional<T>(q: PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<T[]> {
  if (detailsMissing) return [];
  const r = await q;
  if (r.error) {
    if (r.error.code === '42703' || /column .* does not exist/i.test(r.error.message)) {
      detailsMissing = true;
      console.warn('! 0008 (ラウンド経緯・攻守別スタッツ) の列がまだありません。supabase/setup-0008.sql を適用してください。');
      return [];
    }
    throw new Error(r.error.message);
  }
  return (r.data as T[]) ?? [];
}

export const getMatchPage = cache(async (id: number): Promise<MatchPage> => {
  const none = (configured: boolean): MatchPage => ({
    configured, match: null, tournament: null, stats: [], players: [], next: [], details: [], sides: [], statsSource: null,
  });
  if (!Number.isSafeInteger(id) || id <= 0) return none(true);
  if (liveFixtureOn()) {
    const s = liveFixture();
    const m = s.matches.find((x) => x.id === id);
    if (!m) return none(true);
    const [match] = withMaps([m], s.maps);
    const mapIds = new Set(match.maps!.map((x) => x.id));
    const stats = s.stats.filter((x) => mapIds.has(x.match_map_id));
    const pids = new Set(stats.map((x) => x.player_id));
    return {
      configured: true, match, tournament: s.tournaments.find((t) => t.id === m.tournament_id) || null, stats,
      players: s.players.filter((p) => pids.has(p.id)),
      next: s.matches.filter((x) => x.id === m.next_match_id || x.id === m.loser_next_match_id),
      details: s.details.filter((d) => mapIds.has(d.id)),
      sides: s.sides.filter((x) => stats.some((st) => st.id === x.id)),
      statsSource: stats.length ? 'サンプル' : null,
    };
  }
  const r = await run('試合', async (sb) => {
    const m = must<Match[]>(await sb.from('matches').select(MATCH_COLS).eq('id', id).limit(1))[0];
    if (!m) return none(true);
    const maps = await mapsFor(sb, [id]);
    const mapIds = maps.map((x) => x.id);
    const nextIds = [m.next_match_id, m.loser_next_match_id].filter((x): x is number => !!x);
    const finished = m.status === 'finished' && mapIds.length > 0;
    const [stats, ts, next, details, sides, src] = await Promise.all([
      mapIds.length ? sb.from('player_map_stats').select(STAT_COLS).in('match_map_id', mapIds).limit(200) : Promise.resolve({ data: [], error: null }),
      tournamentsFor(sb, [m.tournament_id]),
      nextIds.length ? sb.from('matches').select(MATCH_COLS).in('id', nextIds) : Promise.resolve({ data: [], error: null }),
      finished ? optional<MapDetail>(sb.from('match_maps').select(MAP_DETAIL_COLS).in('id', mapIds)) : [],
      finished ? optional<{ id: number; sides: StatSides | null }>(sb.from('player_map_stats').select(STAT_SIDE_COLS).in('match_map_id', mapIds).limit(200)) : [],
      finished ? optional<{ stats_source: string | null }>(sb.from('matches').select('stats_source').eq('id', id)) : [],
    ]);
    const st = must<StatRow[]>(stats);
    const pids = [...new Set(st.map((x) => x.player_id))];
    const players = pids.length ? must<Player[]>(await sb.from('players').select(PLAYER_COLS).in('id', pids)) : [];
    return {
      configured: true,
      match: withMaps([normMatch(m)], maps)[0],
      tournament: ts[0] || null,
      stats: st,
      players,
      next: must<Match[]>(next).map(normMatch),
      details,
      sides,
      statsSource: src[0]?.stats_source || null,
    } satisfies MatchPage;
  });
  return r ?? none(false);
});

// ------------------------------------------------------------------ /players/[id]

export interface PlayerStatCtx extends StatRow {
  map_name: string | null;
  map_order: number;
  match: Match;
  tournament: Tournament | null;
}

export interface PlayerPage {
  configured: boolean;
  player: Player | null;
  history: PlayerTeam[];
  rows: PlayerStatCtx[];
  /** recent matches of the player's current team (when there are no stats yet) */
  teamMatches: Match[];
}

export const getPlayerPage = cache(async (id: number): Promise<PlayerPage> => {
  const none = (configured: boolean): PlayerPage => ({ configured, player: null, history: [], rows: [], teamMatches: [] });
  if (!Number.isSafeInteger(id) || id <= 0) return none(true);
  const assemble = (player: Player, history: PlayerTeam[], stats: StatRow[], maps: MatchMap[], matches: Match[], ts: Tournament[], teamMatches: Match[]): PlayerPage => {
    const mapBy = new Map(maps.map((m) => [m.id, m]));
    const matchBy = new Map(matches.map((m) => [m.id, { ...m, maps: maps.filter((x) => x.match_id === m.id) }]));
    const tBy = new Map(ts.map((t) => [t.id, t]));
    const rows: PlayerStatCtx[] = [];
    for (const s of stats) {
      const mp = mapBy.get(s.match_map_id);
      const m = mp ? matchBy.get(mp.match_id) : undefined;
      if (!mp || !m) continue;
      rows.push({ ...s, map_name: mp.map_name, map_order: mp.map_order, match: m, tournament: (m.tournament_id && tBy.get(m.tournament_id)) || null });
    }
    rows.sort((a, b) => (b.match.start_time || '').localeCompare(a.match.start_time || '') || b.match.id - a.match.id || a.map_order - b.map_order);
    return { configured: true, player, history: [...history].sort((a, b) => (b.joined_on || '').localeCompare(a.joined_on || '')), rows, teamMatches };
  };
  if (liveFixtureOn()) {
    const s = liveFixture();
    const p = s.players.find((x) => x.id === id);
    if (!p) return none(true);
    const st = s.stats.filter((x) => x.player_id === id);
    const tm = p.team_slug ? s.matches.filter((m) => m.team1_slug === p.team_slug || m.team2_slug === p.team_slug) : [];
    return assemble(p, s.playerTeams.filter((h) => h.player_id === id), st, s.maps, s.matches, s.tournaments, tm.sort((a, b) => byStart(b, a)).slice(0, 6));
  }
  const r = await run('選手', async (sb) => {
    const p = must<Player[]>(await sb.from('players').select(PLAYER_COLS).eq('id', id).limit(1))[0];
    if (!p) return none(true);
    const [hist, stats] = await Promise.all([
      sb.from('player_teams').select('id, player_id, team_slug, team_name, joined_on, left_on, role, note').eq('player_id', id).limit(50),
      sb.from('player_map_stats').select(STAT_COLS).eq('player_id', id).limit(1000),
    ]);
    const st = must<StatRow[]>(stats);
    const maps = st.length ? must<MatchMap[]>(await sb.from('match_maps').select(MAP_COLS).in('id', [...new Set(st.map((x) => x.match_map_id))])) : [];
    const ms = maps.length ? must<Match[]>(await sb.from('matches').select(MATCH_COLS).in('id', [...new Set(maps.map((x) => x.match_id))])).map(normMatch) : [];
    const ts = await tournamentsFor(sb, ms.map((m) => m.tournament_id));
    const tm = p.team_slug ? (await getTeamMatches(p.team_slug)).matches.slice(0, 6) : [];
    // player_teams may be missing on a project without 0007: treat as empty
    return assemble(p, hist.error ? [] : (hist.data as PlayerTeam[]), st, maps, ms, ts, tm);
  });
  return r ?? none(false);
});

// ------------------------------------------------------------------ team pages

export interface TeamMatches {
  configured: boolean;
  matches: Match[];
  tournaments: Tournament[];
}

export const getTeamMatches = cache(async (slug: string): Promise<TeamMatches> => {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) return { configured: true, matches: [], tournaments: [] };
  if (liveFixtureOn()) {
    const s = liveFixture();
    const ms = s.matches.filter((m) => m.team1_slug === slug || m.team2_slug === slug).sort((a, b) => byStart(b, a));
    return { configured: true, matches: ms, tournaments: s.tournaments };
  }
  const r = await run('チームの試合', async (sb) => {
    const ms = must<Match[]>(
      await sb.from('matches').select(MATCH_COLS).or(`team1_slug.eq.${slug},team2_slug.eq.${slug}`).order('start_time', { ascending: false }).limit(30),
    ).map(normMatch);
    return { configured: true, matches: ms, tournaments: await tournamentsFor(sb, ms.map((m) => m.tournament_id)) };
  });
  return r ?? { configured: false, matches: [], tournaments: [] };
});
