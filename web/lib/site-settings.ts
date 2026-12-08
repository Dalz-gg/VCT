// Site settings edited in /admin/site (pure: types + validation, shared by the server action and tests).
// Stored without a migration in a reserved row of public.teams (slug `site-settings`, data._site); the team
// loader ignores it (only rows with data._admin for slugs that exist in data/teams are used).

export const SETTINGS_SLUG = 'site-settings';

/** The home page's top image. focus_x / focus_y = which part stays visible when it is cropped (phones), in %. */
export interface HomeHero {
  path: string;
  alt: string;
  credit: string;
  focus_x: number;
  focus_y: number;
  updated_at?: string;
}
export interface SiteSettings {
  home_hero?: HomeHero | null;
}

/** Storage object of an uploaded top image: site/home-hero-<time>.<ext> in the news-images bucket. */
export const HOME_HERO_PATH = /^site\/home-hero-[a-z0-9]{4,20}\.(jpe?g|png|webp|avif)$/;

const pct = (v: unknown, d = 50) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : d;
};
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export function checkHomeHero(v: unknown): { ok: true; hero: HomeHero } | { ok: false; error: string } {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const path = text(o.path, 200);
  if (!HOME_HERO_PATH.test(path)) return { ok: false, error: '画像をアップロードしてください。' };
  const alt = text(o.alt, 120);
  if (!alt) return { ok: false, error: '画像の説明(代替テキスト)を入れてください。' };
  const credit = text(o.credit, 160);
  if (!credit) return { ok: false, error: 'クレジット(写真の提供元)を入れてください。' };
  return { ok: true, hero: { path, alt, credit, focus_x: pct(o.focus_x), focus_y: pct(o.focus_y) } };
}

/** The settings out of a teams row's data (anything malformed is dropped). */
export function readSettings(data: unknown): SiteSettings {
  const s = (data && typeof data === 'object' ? (data as { _site?: unknown })._site : null) as Record<string, unknown> | null;
  if (!s || typeof s !== 'object') return {};
  const h = checkHomeHero(s.home_hero);
  return { home_hero: h.ok ? { ...h.hero, updated_at: text((s.home_hero as Record<string, unknown>)?.updated_at, 40) || undefined } : null };
}
