// GET /api/v1/matches — public, read-only match feed for the community Discord bot (and anything else).
// { live, upcoming, results, tournaments } with Japanese names, JST-agnostic ISO times and absolute links back to
// this site. Same data as /live (Supabase); cached by the CDN for 30 s, so polling once a minute is cheap.
// Query: tournament=<slug> (only that event), region=<Pacific|Americas|…> (tournament region, case-insensitive),
// upcoming=<n> (default 10, max 50), results=<n> (default 10, max 50).
import { getSiteData } from '@/lib/data';
import { getResults, getSchedule, getTournamentList } from '@/lib/live/data';
import { matchView, tournamentName, type MatchView, type TeamView } from '@/lib/live/view';
import type { Match, Tournament } from '@/lib/live/types';
import { SITE_URL } from '@/lib/site';

export const dynamic = 'force-dynamic';

const abs = (p: string | null) => (p ? (/^https?:\/\//.test(p) ? p : `${SITE_URL}${p}`) : null);
const num = (v: string | null, d: number) => Math.min(50, Math.max(0, Number.parseInt(v || '', 10) || d));

function team(t: TeamView, score: number | null) {
  return { name: t.name, short: t.short, slug: t.slug, url: abs(t.href), logo: abs(t.logo), score, tbd: t.tbd };
}

function event(t: Tournament) {
  return { slug: t.slug, name: tournamentName(t), short: t.short_name || null, region: t.region, status: t.status, start_date: t.start_date, end_date: t.end_date, url: `${SITE_URL}/live/${t.slug}` };
}

function match(v: MatchView, tById: Map<number, Tournament>, raw: Match) {
  const t = raw.tournament_id == null ? undefined : tById.get(raw.tournament_id);
  return {
    id: v.id,
    url: `${SITE_URL}${v.href}`,
    status: v.status,
    start: v.start,
    time_tbd: v.tbd,
    best_of: v.bo,
    round: v.round,
    stage: v.stage,
    tournament: t ? event(t) : null,
    team1: team(v.t1, v.s1),
    team2: team(v.t2, v.s2),
    winner: v.winner,
    maps: v.maps
      .filter((m) => m.map_name || m.score1 != null || m.score2 != null)
      .map((m) => ({ order: m.map_order, name: m.map_name, score1: m.score1, score2: m.score2, status: m.status })),
    streams: v.streams.map((s) => ({ platform: s.platform, label: s.label, url: s.url })),
  };
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const slug = (q.get('tournament') || '').trim();
  const region = (q.get('region') || '').trim().toLowerCase();
  const nUp = num(q.get('upcoming'), 10);
  const nRes = num(q.get('results'), 10);
  try {
    const [site, sched, res, list] = await Promise.all([getSiteData(), getSchedule(), getResults(60), getTournamentList()]);
    const all = [...sched.tournaments, ...res.tournaments, ...list.tournaments];
    const tById = new Map(all.map((t) => [t.id, t]));
    const keep = (m: Match) => {
      const t = m.tournament_id == null ? undefined : tById.get(m.tournament_id);
      if (slug && t?.slug !== slug) return false;
      if (region && (t?.region || '').toLowerCase() !== region) return false;
      return true;
    };
    const out = (ms: Match[]) => ms.filter(keep).map((m) => match(matchView(site, m, tById), tById, m));
    const now = Date.now();
    const body = {
      configured: sched.configured || res.configured,
      generated_at: new Date(now).toISOString(),
      site: SITE_URL,
      live: out(sched.matches.filter((m) => m.status === 'live')),
      upcoming: out(sched.matches.filter((m) => m.status === 'upcoming')).slice(0, nUp),
      results: out(res.matches).slice(0, nRes),
      tournaments: list.tournaments
        .filter((t) => t.status !== 'finished' && (!slug || t.slug === slug) && (!region || (t.region || '').toLowerCase() === region))
        .map(event),
    };
    return Response.json(body, {
      headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=30', 'Access-Control-Allow-Origin': '*' },
    });
  } catch {
    return Response.json({ configured: false, error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
