import 'server-only';
// Admin LIVE reads (service role, after requireAdmin()). Without the secret key the admin is read-only:
// it shows the dev fixture (DEV_LIVE_FIXTURE=1, next dev only) or nothing.
import { normMatch, normTournament } from '../live/data';
import { liveFixture, liveFixtureOn } from '../live/fixture';
import { MAP_COLS, MATCH_COLS, PLAYER_COLS, STAT_COLS, TOURNAMENT_COLS, type Match, type MatchMap, type Player, type StatRow, type Tournament } from '../live/types';
import { createAdminSupabase } from '../supabase/admin';

const must = <T,>(r: { data: unknown; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? []) as T;
};
const byStart = (a: Match, b: Match) => (a.start_time || '9999').localeCompare(b.start_time || '9999') || a.id - b.id;

export interface LiveCounts { live: number; today: number; late: number; tournaments: number }

export async function adminLiveCounts(): Promise<LiveCounts> {
  const sb = createAdminSupabase();
  const now = Date.now();
  const jstToday = new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
  const dayStart = new Date(`${jstToday}T00:00:00+09:00`).toISOString();
  const dayEnd = new Date(Date.parse(dayStart) + 86400e3).toISOString();
  const lateCut = new Date(now - 3600e3).toISOString();
  if (!sb) {
    if (!liveFixtureOn()) return { live: 0, today: 0, late: 0, tournaments: 0 };
    const s = liveFixture();
    return {
      live: s.matches.filter((m) => m.status === 'live').length,
      today: s.matches.filter((m) => m.start_time && m.start_time >= dayStart && m.start_time < dayEnd).length,
      late: s.matches.filter((m) => m.status === 'upcoming' && !m.time_tbd && m.start_time && m.start_time < lateCut).length,
      tournaments: s.tournaments.length,
    };
  }
  const c = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const m = () => sb.from('matches').select('id', { count: 'exact', head: true });
  const [live, today, late, tournaments] = await Promise.all([
    c(m().eq('status', 'live')),
    c(m().gte('start_time', dayStart).lt('start_time', dayEnd)),
    c(m().eq('status', 'upcoming').eq('time_tbd', false).lt('start_time', lateCut)),
    c(sb.from('tournaments').select('id', { count: 'exact', head: true })),
  ]);
  return { live, today, late, tournaments };
}

export interface AdminLiveHome {
  tournaments: Tournament[];
  /** live, late (needs a result) and the next upcoming matches */
  active: Match[];
}

export async function adminLiveHome(): Promise<AdminLiveHome> {
  const sb = createAdminSupabase();
  const lateCut = Date.now() - 14 * 86400e3;
  if (!sb) {
    if (!liveFixtureOn()) return { tournaments: [], active: [] };
    const s = liveFixture();
    return { tournaments: s.tournaments, active: s.matches.filter((m) => m.status !== 'finished').sort(byStart).slice(0, 12) };
  }
  const [ts, ms] = await Promise.all([
    sb.from('tournaments').select(TOURNAMENT_COLS).order('display_order').order('start_date', { ascending: false }).limit(200),
    sb.from('matches').select(MATCH_COLS).neq('status', 'finished').gte('start_time', new Date(lateCut).toISOString()).order('start_time').limit(20),
  ]);
  return { tournaments: must<Tournament[]>(ts).map(normTournament), active: must<Match[]>(ms).map(normMatch) };
}

export async function adminTournament(id: number): Promise<{ tournament: Tournament; matches: Match[] } | null> {
  const sb = createAdminSupabase();
  if (!sb) {
    if (!liveFixtureOn()) return null;
    const s = liveFixture();
    const t = s.tournaments.find((x) => x.id === id);
    return t ? { tournament: t, matches: s.matches.filter((m) => m.tournament_id === id).sort(byStart) } : null;
  }
  const t = must<Tournament[]>(await sb.from('tournaments').select(TOURNAMENT_COLS).eq('id', id).limit(1))[0];
  if (!t) return null;
  const ms = must<Match[]>(await sb.from('matches').select(MATCH_COLS).eq('tournament_id', id).order('start_time').limit(500)).map(normMatch);
  return { tournament: normTournament(t), matches: ms };
}

export interface AdminMatch {
  match: Match;
  maps: MatchMap[];
  tournament: Tournament | null;
  /** matches of the same tournament (routing selects) */
  siblings: Match[];
  stats: StatRow[];
  /** players of both teams + players that appear in the stats */
  players: Player[];
}

export async function adminMatch(id: number): Promise<AdminMatch | null> {
  const sb = createAdminSupabase();
  if (!sb) {
    if (!liveFixtureOn()) return null;
    const s = liveFixture();
    const m = s.matches.find((x) => x.id === id);
    if (!m) return null;
    const maps = s.maps.filter((x) => x.match_id === id).sort((a, b) => a.map_order - b.map_order);
    const mapIds = new Set(maps.map((x) => x.id));
    const stats = s.stats.filter((x) => mapIds.has(x.match_map_id));
    return {
      match: m, maps, tournament: s.tournaments.find((t) => t.id === m.tournament_id) || null,
      siblings: s.matches.filter((x) => x.tournament_id === m.tournament_id).sort(byStart), stats,
      players: s.players.filter((p) => (p.team_slug && [m.team1_slug, m.team2_slug].includes(p.team_slug)) || stats.some((x) => x.player_id === p.id)),
    };
  }
  const m = must<Match[]>(await sb.from('matches').select(MATCH_COLS).eq('id', id).limit(1))[0];
  if (!m) return null;
  const [maps, ts, sib] = await Promise.all([
    sb.from('match_maps').select(MAP_COLS).eq('match_id', id).order('map_order'),
    m.tournament_id ? sb.from('tournaments').select(TOURNAMENT_COLS).eq('id', m.tournament_id).limit(1) : Promise.resolve({ data: [], error: null }),
    m.tournament_id ? sb.from('matches').select(MATCH_COLS).eq('tournament_id', m.tournament_id).order('start_time').limit(500) : Promise.resolve({ data: [], error: null }),
  ]);
  const mp = must<MatchMap[]>(maps);
  const stats = mp.length ? must<StatRow[]>(await sb.from('player_map_stats').select(STAT_COLS).in('match_map_id', mp.map((x) => x.id))) : [];
  const teams = [m.team1_slug, m.team2_slug].filter((x): x is string => !!x);
  const [byTeam, byStat] = await Promise.all([
    teams.length ? sb.from('players').select(PLAYER_COLS).in('team_slug', teams).limit(100) : Promise.resolve({ data: [], error: null }),
    stats.length ? sb.from('players').select(PLAYER_COLS).in('id', [...new Set(stats.map((x) => x.player_id))]) : Promise.resolve({ data: [], error: null }),
  ]);
  const players = new Map<number, Player>();
  for (const p of [...must<Player[]>(byTeam), ...must<Player[]>(byStat)]) players.set(p.id, p);
  return {
    match: normMatch(m), maps: mp, tournament: must<Tournament[]>(ts).map(normTournament)[0] || null,
    siblings: must<Match[]>(sib).map(normMatch), stats, players: [...players.values()],
  };
}
