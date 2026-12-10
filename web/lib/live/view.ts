// Server → client view models for the LIVE components (plain JSON: team names, colours, logos, links).
import type { SiteData } from '../data/site';
import { creditFor } from '../derive';
import { assetPath, assetSrc, shortOf, teamColors } from '../site';
import type { ImageCredit } from '../types';
import { seriesWinner } from './bracket';
import { matchStreams, streamList, type StreamInfo } from './streams';
import type { Match, MatchMap, Tournament } from './types';

export interface TeamView {
  key: string;
  slug: string | null;
  name: string;
  short: string;
  /** team colour (--tc) and its readable accent on dark (--tca) */
  tc: string;
  tca: string;
  logo: string | null;
  /** /teams/<slug> when we have a page for it */
  href: string | null;
  tbd: boolean;
  /** team hero image (owner-provided / credited), used as the stage-card background */
  hero: string | null;
}

export interface MatchView {
  id: number;
  href: string;
  t1: TeamView;
  t2: TeamView;
  s1: number | null;
  s2: number | null;
  winner: 1 | 2 | null;
  status: Match['status'];
  start: string | null;
  tbd: boolean;
  bo: number | null;
  round: string;
  /** stage label from the tournament's stages (「Playoffs・Finals」), '' when unknown */
  stage: string;
  number: number | null;
  note: string | null;
  tournament: { slug: string; name: string } | null;
  maps: MatchMap[];
  streams: StreamInfo[];
  vods: StreamInfo[];
}

export function teamView(site: SiteData, slug: string | null, name: string | null): TeamView {
  const t = slug ? site.bySlug.get(slug) : undefined;
  if (!t && !slug && !name) {
    return { key: 'tbd', slug: null, name: 'TBD', short: 'TBD', tc: '#8B978F', tca: '#8B978F', logo: null, href: null, tbd: true, hero: null };
  }
  const nm = t?.name || name || slug || 'TBD';
  const { tc, tca } = teamColors(t?.team_color ?? '');
  const logo = t ? assetPath(t.images?.logo) || assetPath(`assets/img/teams/${t.slug}/logo.png`) || assetPath(`assets/img/teams/${t.slug}/logo.svg`) : null;
  return {
    key: slug || nm,
    slug: slug || null,
    name: nm,
    short: t ? shortOf(t) : shortOf({ name: nm }),
    tc: t?.team_color ? tc : '#8B978F',
    tca: t?.team_color ? tca : '#A3ADA6',
    logo: logo ? assetSrc(logo) : null,
    href: t && !t.inactive ? `/teams/${t.slug}` : null,
    tbd: false,
    hero: teamHero(site, slug)?.src ?? null,
  };
}

export const tournamentName = (t: Pick<Tournament, 'name' | 'name_ja'> | null | undefined) => (t ? t.name_ja || t.name : '');

export function matchView(site: SiteData, m: Match, tournaments: Tournament[] | Map<number, Tournament>): MatchView {
  const t = m.tournament_id == null ? undefined : tournaments instanceof Map ? tournaments.get(m.tournament_id) : tournaments.find((x) => x.id === m.tournament_id);
  return {
    id: m.id,
    href: `/matches/${m.id}`,
    t1: teamView(site, m.team1_slug, m.team1_name),
    t2: teamView(site, m.team2_slug, m.team2_name),
    s1: m.score1,
    s2: m.score2,
    winner: seriesWinner(m),
    status: m.status,
    start: m.start_time,
    tbd: !!m.time_tbd,
    bo: m.best_of,
    round: m.round_label || '',
    stage: (m.stage && t?.stages?.find((s) => s.key === m.stage)?.label) || '',
    number: m.match_number,
    note: m.note,
    tournament: t ? { slug: t.slug, name: t.short_name || tournamentName(t) } : null,
    maps: m.maps || [],
    streams: matchStreams(m.stream_urls, t?.stream_urls),
    vods: streamList(m.vod_urls),
  };
}

/** The map being played (live), else the last map with a score. */
export function currentMap(maps: MatchMap[]): MatchMap | null {
  return maps.find((x) => x.status === 'live') || [...maps].reverse().find((x) => x.score1 != null || x.score2 != null) || null;
}

/** Which match this is: 「日本予選 Playoffs・Finals」 (tournament + stage) and the round 「アッパー準決勝」. */
export function matchWhere(m: Pick<MatchView, 'tournament' | 'stage' | 'round'>): { event: string; round: string } {
  return { event: [m.tournament?.name, m.stage].filter(Boolean).join(' '), round: m.round };
}

/** Team hero image (only with a credit) and its credit, for backgrounds. */
export function teamHero(site: SiteData, slug: string | null): { src: string; credit: ImageCredit } | null {
  const t = slug ? site.bySlug.get(slug) : undefined;
  const p = t ? assetPath(t.images?.hero) : null;
  const c = t && p ? creditFor(t, p) : null;
  const src = p ? assetSrc(p) : null;
  return t && c && src ? { src, credit: { ...c, title: c.title || `${t.name} の画像` } } : null;
}
