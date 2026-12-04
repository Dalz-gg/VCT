import type { Credits, Japan, NewsItem, PacificPartners, Team, XPostCache } from '../types';
import { getCredits } from './format';
import { getJapan } from './japan';
import { getNews, getXPostCache } from './news';
import { getPacificPartners, getTeams } from './teams';

/** The data every page needs for shared pieces (team names in news cards, logos, credits). */
export interface SiteData {
  teams: Team[];
  bySlug: Map<string, Team>;
  partners: PacificPartners | null;
  partnerSlugs: Set<string>;
  news: NewsItem[];
  japan: Japan | null;
  credits: Credits;
  xCache: Record<string, XPostCache>;
}

export async function getSiteData(): Promise<SiteData> {
  const [teams, partners, news, japan, credits, xCache] = await Promise.all([
    getTeams(),
    getPacificPartners(),
    getNews(),
    getJapan(),
    getCredits(),
    getXPostCache(),
  ]);
  return {
    teams,
    bySlug: new Map(teams.map((t) => [t.slug, t])),
    partners,
    partnerSlugs: new Set((partners?.teams || []).map((p) => String(p.slug || '').toLowerCase()).filter(Boolean)),
    news,
    japan,
    credits,
    xCache,
  };
}
