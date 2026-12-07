// Derived lists and lookups shared by several pages (ported from scripts/build.mjs).
import type { SiteData } from './data/site';
import { arr, assetPath, safeUrl, str, validDate } from './site';
import type { ImageCredit, JapanTeamEntry, NewsItem, Player, Team, TeamLike } from './types';

export const isRegion = (t: Team, key: string) => String(t.region || '').toLowerCase() === key.toLowerCase();

/** A team has its own page (data/teams/<slug>.json exists and the team is active). */
export const hasTeamPage = (site: SiteData, slug: string | null | undefined) => {
  const t = slug ? site.bySlug.get(slug) : undefined;
  return !!t && !t.inactive;
};

export function teamName(site: SiteData, slug: string): string {
  const t = site.bySlug.get(slug);
  if (t) return t.name;
  const jt = arr<JapanTeamEntry>(site.japan?.teams)
    .concat(arr<JapanTeamEntry>(site.japan?.invited_teams))
    .find((x) => x && String(x.slug || '').toLowerCase() === slug);
  if (jt?.name) return jt.name;
  return arr<{ slug: string; name: string }>(site.partners?.teams).find((x) => x.slug === slug)?.name || slug;
}

/** A team, or a placeholder for one without data/teams/<slug>.json. */
export function teamOrStub(site: SiteData, slug: string): TeamLike {
  return site.bySlug.get(slug) || { slug, name: teamName(site, slug), team_color: '#394656' };
}

/** Pacific partners in the official order, then any other Pacific team. */
export function pacificOrder(site: SiteData): { team: TeamLike; linked: boolean }[] {
  const list: { team: TeamLike; linked: boolean }[] = [];
  const seen = new Set<string>();
  for (const p of arr<{ slug: string; name: string }>(site.partners?.teams)) {
    const slug = String(p.slug || '').toLowerCase();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    const t = site.bySlug.get(slug);
    list.push(t ? { team: t, linked: true } : { team: { slug, name: p.name || slug, team_color: '#394656' }, linked: false });
  }
  for (const t of site.teams) {
    if (seen.has(t.slug)) continue;
    if (String(t.region || 'Pacific').toLowerCase() === 'pacific') {
      list.push({ team: t, linked: true });
      seen.add(t.slug);
    }
  }
  return list;
}

/** Japanese (non-partner) teams: japan.json order, then other region: Japan teams. */
export function japanTeams(site: SiteData): { entry: JapanTeamEntry; team: TeamLike; linked: boolean }[] {
  const out: { entry: JapanTeamEntry; team: TeamLike; linked: boolean }[] = [];
  const seen = new Set<string>();
  for (const e of arr<JapanTeamEntry>(site.japan?.teams)) {
    if (!e || typeof e !== 'object') continue;
    const slug = String(e.slug || '').toLowerCase();
    const key = slug || String(e.name || '');
    if (!key || seen.has(key) || site.partnerSlugs.has(slug)) continue;
    seen.add(key);
    const t = slug ? site.bySlug.get(slug) : undefined;
    out.push({ entry: e, team: t || { slug, name: e.name || slug, team_color: '#394656' }, linked: !!t && !t.inactive });
  }
  for (const t of site.teams.filter((x) => isRegion(x, 'Japan')).sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
    if (seen.has(t.slug) || site.partnerSlugs.has(t.slug)) continue;
    seen.add(t.slug);
    out.push({ entry: { roster_status: t.roster_status }, team: t, linked: !t.inactive });
  }
  // Paused / disbanded teams (no page) go last.
  const off = (x: (typeof out)[number]) => (x.entry?.roster_status === 'disbanded' || !x.linked ? 1 : 0);
  return out.map((x, i) => [x, i] as const).sort((a, b) => off(a[0]) - off(b[0]) || a[1] - b[1]).map(([x]) => x);
}

export function teamLogoFile(site: SiteData, slug: string) {
  return assetPath(site.bySlug.get(slug)?.images?.logo) || assetPath(`assets/img/teams/${slug}/logo.png`);
}

export const creditFor = (t: Team, file: string): ImageCredit | null =>
  arr<ImageCredit>(t.image_credits).find((c) => c && typeof c === 'object' && assetPath(c.file) && assetPath(c.file) === assetPath(file)) || null;

/** Player photo path (only with a credit), or null for the silhouette. */
export function playerPhoto(t: Team, p: Player): string | null {
  const ph = assetPath(p.photo);
  if (ph) return ph;
  const conv = assetPath(`assets/img/teams/${t.slug}/${String(p.ign).toLowerCase()}.jpg`);
  if (conv && creditFor(t, conv)) return conv;
  return null;
}

// ---------------------------------------------------------------- X (Twitter)
const X_POST_RE = /^https:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,25})(?:[/?#].*)?$/;
export interface XPost {
  url: string;
  user: string;
  id: string;
  account: string;
  name: string;
  date: string;
  text: string;
  deleted: boolean;
}
export function xPost(site: SiteData, u: unknown): XPost | null {
  const m = typeof u === 'string' ? u.trim().match(X_POST_RE) : null;
  if (!m) return null;
  const url = `https://x.com/${m[1]}/status/${m[2]}`;
  const info = site.xCache[url] || Object.values(site.xCache).find((c) => c && c.id === m[2]) || ({} as Partial<XPost>);
  return {
    url, user: m[1], id: m[2],
    account: str(info.account) || `@${m[1]}`, name: str(info.name),
    date: validDate(info.date) ? (info.date as string) : '', text: str(info.text), deleted: !!info.deleted,
  };
}
/** Up to 2 official posts embedded under a news article. */
export const xPosts = (site: SiteData, n: NewsItem) =>
  arr<string>(n.x_posts)
    .map((u) => xPost(site, u))
    .filter((p): p is XPost => !!p && !p.deleted)
    .filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i)
    .slice(0, 2);

/** The image of an X post, shown directly from pbs.twimg.com (never re-hosted). */
export function xImage(site: SiteData, n: NewsItem) {
  const x = n.x_image;
  if (!x || typeof x !== 'object') return null;
  const src = safeUrl(x.src);
  const post = xPost(site, x.post);
  if (!src || !post || new URL(src).hostname !== 'pbs.twimg.com') return null;
  const account = /^@[A-Za-z0-9_]{1,15}$/.test(str(x.account)) ? str(x.account) : post.account;
  return { src, post: post.url, account, alt: str(x.alt) || `${account} の投稿の画像` };
}
