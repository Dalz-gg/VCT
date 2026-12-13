// /sitemap.xml — every public page for search engines: the fixed pages, team pages, news articles,
// tournaments and their matches. Rebuilt hourly (news and matches are added from /admin).
import type { MetadataRoute } from 'next';
import { getNews, getTeams } from '@/lib/data';
import { getTournamentList, getTournamentPage } from '@/lib/live/data';
import { SITE_URL } from '@/lib/site';

export const revalidate = 3600;

type Entry = MetadataRoute.Sitemap[number];
const u = (path: string, extra: Omit<Entry, 'url'> = {}): Entry => ({ url: `${SITE_URL}${path}`, ...extra });
const day = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? new Date(s.slice(0, 10)) : undefined);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [teams, news, list] = await Promise.all([getTeams(), getNews(), getTournamentList()]);
  const out: MetadataRoute.Sitemap = [
    u('/', { changeFrequency: 'daily', priority: 1 }),
    u('/live', { changeFrequency: 'hourly', priority: 0.9 }),
    u('/live/schedule', { changeFrequency: 'hourly', priority: 0.8 }),
    u('/live/results', { changeFrequency: 'hourly', priority: 0.8 }),
    u('/live/tournaments', { changeFrequency: 'daily', priority: 0.8 }),
    u('/news', { changeFrequency: 'daily', priority: 0.8 }),
    u('/format', { changeFrequency: 'weekly', priority: 0.8 }),
    u('/japan', { changeFrequency: 'weekly', priority: 0.8 }),
    u('/japan/history', { changeFrequency: 'monthly', priority: 0.6 }),
    u('/teams', { changeFrequency: 'weekly', priority: 0.8 }),
    u('/teams/pacific', { changeFrequency: 'weekly', priority: 0.7 }),
    u('/teams/japan', { changeFrequency: 'weekly', priority: 0.7 }),
    u('/champions', { changeFrequency: 'monthly', priority: 0.6 }),
    u('/community', { changeFrequency: 'hourly', priority: 0.5 }),
    u('/recruit', { changeFrequency: 'always', priority: 0.4 }),
    u('/terms', { changeFrequency: 'yearly', priority: 0.2 }),
    u('/privacy', { changeFrequency: 'yearly', priority: 0.2 }),
  ];
  for (const t of teams) if (!t.inactive) out.push(u(`/teams/${t.slug}`, { lastModified: day(t.researched_at), changeFrequency: 'weekly', priority: 0.7 }));
  for (const n of news) out.push(u(`/news/${n.id}`, { lastModified: day(n.date), changeFrequency: 'monthly', priority: 0.6 }));
  const pages = await Promise.all(list.tournaments.map((t) => getTournamentPage(t.slug)));
  for (const [i, t] of list.tournaments.entries()) {
    out.push(u(`/live/${t.slug}`, { changeFrequency: t.status === 'finished' ? 'monthly' : 'hourly', priority: 0.8 }));
    for (const m of pages[i].matches) {
      out.push(u(`/matches/${m.id}`, { changeFrequency: m.status === 'finished' ? 'monthly' : 'hourly', priority: 0.5 }));
    }
  }
  return out;
}
