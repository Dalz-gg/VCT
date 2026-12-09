// Site-wide constants and small helpers, ported from scripts/build.mjs.
import type { CSSProperties } from 'react';
import assetList from './generated/assets.json';
import { storagePublicUrl, SUPABASE_URL } from './supabase/env';
import type { Fact, FactStatus, RosterStatus, Source, TeamLike } from './types';

export const SITE = 'VCT FAN';
export const SITE_JP = 'VCT ファンガイド(非公式)';
export const TAGLINE = 'VCTをもっと気軽に。もっと楽しく。';
/** Public origin for absolute URLs (share images, og:url). */
export const SITE_URL = (() => {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (env && /^https?:\/\/[^\s/]+/.test(env)) return env.replace(/\/+$/, '');
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (prod && /^[a-z0-9.-]+$/i.test(prod)) return `https://${prod}`;
  return 'https://vct-sigma.vercel.app';
})();
export const DISCLAIMER =
  '本サイトは非公式のファンサイトです。Riot Games が承認・後援したものではなく、Riot Games または VALORANT の制作・運営に関わる方の見解を反映するものではありません。VALORANT および Riot Games は Riot Games, Inc. の商標または登録商標です。';

// Only 「報道」「未定」 are shown in the body (confirmed is the default and gets no mark).
export const STATUS: Partial<Record<FactStatus, { cls: string; text: string; title: string }>> = {
  reported: { cls: 'rep', text: '報道', title: 'メディアの報道をもとにした情報です(公式発表ではありません)' },
  unverified: { cls: 'tbd', text: '未定', title: '未確定、またはまだ確認できていない情報です' },
};
export const STATUS_LONG: Record<string, string> = { confirmed: '確定(公式・チーム発表)', reported: '報道ベース', unverified: '未確定・未確認' };
export const ROSTER_STATUS: Record<RosterStatus, { text: string; key: RosterStatus }> = {
  announced: { text: '発表済み', key: 'announced' },
  partial: { text: '一部発表', key: 'partial' },
  unannounced: { text: '未発表', key: 'unannounced' },
  disbanded: { text: '活動休止', key: 'disbanded' },
};
export const LINK_LABELS: Record<string, string> = {
  official: '公式サイト', x: 'X', twitter: 'X', youtube: 'YouTube', twitch: 'Twitch',
  instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', liquipedia: 'Liquipedia', vlr: 'VLR.gg', discord: 'Discord',
};

// ---------------------------------------------------------------- generic
export const pad2 = (n: number | string) => String(n).padStart(2, '0');
export const arr = <T,>(x: T[] | null | undefined | unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
export const str = (x: unknown): string => (typeof x === 'string' ? x.trim() : typeof x === 'number' ? String(x) : '');

export function safeUrl(u: unknown): string | null {
  if (typeof u !== 'string') return null;
  try {
    const url = new URL(u.trim());
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    /* ignore */
  }
  return null;
}
export const srcUrl = (x: Source | null | undefined) => safeUrl(typeof x === 'string' ? x : x?.url);

/** Normalises a string or {text} field; null when empty. */
export function asField(x: Fact | string | null | undefined): Fact | null {
  if (x == null) return null;
  if (typeof x === 'string') return x.trim() ? { text: x } : null;
  if (typeof x === 'object' && !Array.isArray(x)) return (x.text ?? '').toString().trim() ? x : null;
  return null;
}

// ---------------------------------------------------------------- assets (public/assets, listed at build)
const ASSETS = new Set<string>(assetList as string[]);
/** Team image uploaded from /admin/teams: an object path in the news-images Storage bucket. */
const STORAGE_TEAM_IMG = /^teams\/[a-z0-9][a-z0-9-]*\/[A-Za-z0-9_.-]+\.(jpe?g|png|webp|gif|avif)$/i;
/** `assets/...` path of an image that exists in public/ (or an uploaded `teams/<slug>/...` Storage object), or null. */
export function assetPath(p: unknown): string | null {
  if (typeof p !== 'string') return null;
  const s = p.trim().replace(/^\.\//, '').replace(/^\//, '');
  if (s.includes('..')) return null;
  if (STORAGE_TEAM_IMG.test(s)) return SUPABASE_URL ? s : null;
  if (!/^assets\/[A-Za-z0-9_\-./]+\.(jpe?g|png|webp|gif|avif|svg)$/i.test(s)) return null;
  return ASSETS.has(s) ? s : null;
}
/** URL of an existing asset (absolute path from the site root, or the public Storage URL), or null. */
export const assetSrc = (p: unknown) => {
  const s = assetPath(p);
  if (!s) return null;
  if (STORAGE_TEAM_IMG.test(s)) return storagePublicUrl(s);
  return '/' + s.split('/').map(encodeURIComponent).join('/');
};

// ---------------------------------------------------------------- routes
/**
 * Converts a static-site path ("format/index.html#season", "teams/zeta-division.html") to the
 * Next.js route ("/format#season", "/teams/zeta-division"). Already-absolute routes pass through.
 */
export function route(p: string): string {
  if (/^(https?:)?\/\//.test(p) || p.startsWith('#')) return p;
  const [pathPart, hash] = p.split('#');
  let r = pathPart.replace(/^\.?\//, '').replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '');
  r = '/' + r.replace(/\/$/, '');
  return hash ? `${r}#${hash}` : r;
}

// ---------------------------------------------------------------- team colour
export function hexColor(c: unknown) {
  return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.trim()) ? c.trim() : '#FF4655';
}
function luminance(hex: string) {
  const n = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2];
}
function mixWhite(hex: string, t: number) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return '#' + c.map((v) => Math.round(v + (255 - v) * t).toString(16).padStart(2, '0')).join('');
}
/** --tc: team colour, --tca: accent that stays readable on dark backgrounds. */
export function teamColors(color: unknown) {
  const tc = hexColor(color);
  const tca = luminance(tc) < 0.12 ? mixWhite(tc, 0.45) : tc;
  return { tc, tca };
}
export function teamVars(color: unknown): Record<string, string> {
  const { tc, tca } = teamColors(color);
  return { '--tc': tc, '--tca': tca };
}
/** Inline style object with CSS custom properties, e.g. sv({ '--d': 2 }). */
export const sv = (vars: Record<string, string | number | undefined>): CSSProperties => {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(vars)) if (v !== undefined) out[k] = v;
  return out as CSSProperties;
};

export function shortOf(t: Pick<TeamLike, 'short' | 'name'>): string {
  if (t.short) return String(t.short);
  const name = String(t.name || '');
  const m = name.match(/\(([^)]+)\)/);
  if (m) return m[1];
  const words = name.split(/[\s.]+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words.map((w) => w[0]).join('').slice(0, 4).toUpperCase();
}

// ---------------------------------------------------------------- dates
export const validDate = (d: unknown): d is string =>
  typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.trim()) && !Number.isNaN(Date.parse(d.trim()));
export const dotDate = (d: unknown) => (validDate(d) ? d.trim().replace(/-/g, '.') : '日付未定');
export const jpDate = (d: unknown) => {
  if (!validDate(d)) return '日付未定';
  const [y, m, dd] = d.trim().split('-').map(Number);
  return `${y}年${m}月${dd}日`;
};
export const yearOf = (s: unknown) => {
  const m = String(s).match(/(20\d\d)/);
  return m ? Number(m[1]) : 0;
};

/** Community links (Dalz's Discord server and YouTube channel), shown on the home page and in the footer. */
export const COMMUNITY = {
  discord: 'https://discord.gg/xtGVh3aPjF',
  youtube: 'https://www.youtube.com/@dalz_01',
} as const;

/** How to reach the operator (privacy / deletion requests). Optional env: Discord username or profile URL. */
export const OPERATOR_DISCORD = (process.env.NEXT_PUBLIC_OPERATOR_DISCORD || '').trim();
