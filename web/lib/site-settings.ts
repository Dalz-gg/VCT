// Site settings edited in /admin/site (pure: types + validation, shared by the server actions, the editor and tests).
//
// home_top = the home page's first screen (kicker, title, lead, two buttons, top image). Stored in
// public.site_settings (key `home_top`, migration 0010). Anything missing or broken falls back to the built-in
// screen (defaultHomeTop), so the page never depends on the row.
//
// Legacy: before 0010 only the top image was editable; it was kept in a reserved row of public.teams
// (slug `site-settings`, data._site.home_hero). It is still read (HomeHero / readSettings) while no home_top
// row exists, and becomes the first saved image when the screen is saved once.
import { HOME_IMG, JAPAN_IMG, type HomeImage } from './home.ts';

export const SETTINGS_SLUG = 'site-settings';
export const HOME_TOP_KEY = 'home_top';

/** Legacy top image (teams row). focus_x / focus_y = which part stays visible when it is cropped (phones), in %. */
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

// ---------------------------------------------------------------- built-in images the admin can pick
export const HERO_ASSETS = {
  trophy: { label: 'トロフィー(はじめの画像)', img: HOME_IMG.trophy },
  'loud-trophy': { label: 'LOUD の優勝', img: HOME_IMG.loudTrophy },
  'zeta-team': { label: 'ZETA DIVISION', img: HOME_IMG.zetaTeam },
  'japan-kv': { label: 'VCT27 JAPAN キービジュアル', img: JAPAN_IMG.kv as HomeImage },
} satisfies Record<string, { label: string; img: HomeImage }>;
export type HeroAssetId = keyof typeof HERO_ASSETS;
export const isHeroAsset = (v: unknown): v is HeroAssetId => typeof v === 'string' && Object.hasOwn(HERO_ASSETS, v);

// ---------------------------------------------------------------- home_top
export interface HeroLink {
  label: string;
  href: string;
}
export type HeroImage =
  | { kind: 'asset'; id: HeroAssetId; focus_x: number; focus_y: number }
  | { kind: 'upload'; path: string; alt: string; credit: string; focus_x: number; focus_y: number };

// ---------------------------------------------------------------- right-side cards + color theme
/** The cards on the right of the first screen (below the copy on phones). */
export const SIDE_CARDS = {
  next: { label: '次の試合・大会', note: '配信中の試合 / 次の大会 / 次の試合を自動で表示' },
  bracket: { label: 'トーナメント表', note: '注目の大会のトーナメント表へのリンク(自動)' },
  me: { label: 'マイページ', note: 'ログイン状態に合わせて自動で切り替え' },
  custom: { label: 'おすすめリンク', note: '自由に作れるカード(告知・イベントなど)' },
} as const;
export type SideCardId = keyof typeof SIDE_CARDS;
export const SIDE_CARD_IDS = Object.keys(SIDE_CARDS) as SideCardId[];
const isSideCard = (v: unknown): v is SideCardId => typeof v === 'string' && Object.hasOwn(SIDE_CARDS, v);

export interface SideLink {
  /** small English key (「Event」) — may be empty */
  kicker: string;
  title: string;
  /** may be empty */
  sub: string;
  href: string;
}
export interface HomeSide {
  /** every id once, top to bottom */
  order: SideCardId[];
  hidden: SideCardId[];
  /** after the tournament name: 「VCT Pacific トーナメント表」 */
  bracket_label: string;
  /** マイページ card while signed out */
  me_title: string;
  me_sub: string;
  /** null = no custom card */
  custom: SideLink | null;
}

/** Card colors. All from the site palette (navy / red / cream). */
export const CARD_THEMES = {
  glass: { label: 'ネイビー(標準)', note: '写真が少し透ける紺色' },
  dark: { label: 'ダーク', note: '透けない黒に近い紺色' },
  white: { label: 'ホワイト', note: 'クリーム色のカードに紺の文字' },
  red: { label: 'レッド', note: '赤いカードに白の文字' },
} as const;
/** Title accent (the last line of the title + the season tag). */
export const ACCENT_THEMES = {
  red: { label: 'レッド(標準)', note: '最後の行とシーズン表示が赤' },
  white: { label: 'ホワイト', note: 'すべて白(クリーム)の文字' },
  outline: { label: '縁取り', note: '最後の行を白い縁取り文字に' },
} as const;
export type CardTheme = keyof typeof CARD_THEMES;
export type AccentTheme = keyof typeof ACCENT_THEMES;
export interface HomeTheme {
  card: CardTheme;
  accent: AccentTheme;
}
/** Class names for the hero (and the editor's preview). */
export const themeClass = (t: HomeTheme) => `ht-c-${t.card} ht-a-${t.accent}`;

export interface HomeTop {
  /** small line above the title (「Unofficial Fan Guide」) — may be empty */
  kicker: string;
  /** red tag next to the kicker (「VCT 2027」) — may be empty */
  season: string;
  /** 1–3 lines; the last one is red when there are 2 or more */
  title: string[];
  /** 1–3 phrases; the line breaks only between them */
  lead: string[];
  primary: HeroLink;
  /** null = hidden */
  secondary: HeroLink | null;
  image: HeroImage;
  side: HomeSide;
  theme: HomeTheme;
  updated_at?: string;
}

export const HOME_TOP_LIMITS = {
  kicker: 32,
  season: 16,
  titleLines: 3,
  titleLine: 14,
  leadParts: 3,
  lead: 80,
  label: 16,
  href: 300,
  alt: 120,
  credit: 160,
  sideKicker: 20,
  sideTitle: 24,
  sideSub: 40,
  bracketLabel: 16,
  meTitle: 20,
  meSub: 32,
} as const;

export const defaultSide = (): HomeSide => ({
  order: [...SIDE_CARD_IDS],
  hidden: [],
  bracket_label: 'トーナメント表',
  me_title: 'ログインしてマイページへ',
  me_sub: 'Discordでログイン・推しチーム・ランキング',
  custom: null,
});
export const defaultTheme = (): HomeTheme => ({ card: 'glass', accent: 'red' });

/** The built-in first screen (what the home page shows when nothing is saved). */
export function defaultHomeTop(discordUrl: string): HomeTop {
  return {
    kicker: 'Unofficial Fan Guide',
    season: 'VCT 2027',
    title: ['VCTを', 'もっと気軽に。', 'もっと楽しく。'],
    lead: ['VALORANTの世界大会を、', 'はじめての人にもひと目で。'],
    primary: { label: 'VCTのしくみ', href: '/format' },
    secondary: { label: 'Discordに参加', href: discordUrl },
    image: { kind: 'asset', id: 'trophy', focus_x: 50, focus_y: 50 },
    side: defaultSide(),
    theme: defaultTheme(),
  };
}

/** Code points (an emoji or a kanji counts as 1). */
export const charLen = (s: string) => [...s].length;

/** control / zero-width / bidi characters (code points, so this file stays plain ASCII here) */
const badChar = (c: number) =>
  c < 9 || (c > 10 && c < 32) || c === 127 || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e) || (c >= 0x2060 && c <= 0x2064) || c === 0xfeff;
const stripCtrl = (s: string) => [...s].filter((ch) => !badChar(ch.codePointAt(0)!)).join('');
const oneLine = (v: unknown) => (typeof v === 'string' ? stripCtrl(v).replace(/\s+/g, ' ').trim() : '');
const lines = (v: unknown): string[] =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\r?\n/) : []).map(oneLine).filter(Boolean);
const text = (v: unknown, max: number) => oneLine(v).slice(0, max);
const pct = (v: unknown, d = 50) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : d;
};

/**
 * A link the hero may point to: a same-site path (/format, /live#x), an in-page anchor (#explore), or an
 * http(s) URL. Anything else (javascript:, //host, data:, spaces, backslashes) → null.
 */
export function checkHref(v: unknown): string | null {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s || s.length > HOME_TOP_LIMITS.href || /[\s\\<>"'`\u0000-\u001f\u007f]/.test(s)) return null;
  if (/^\/(?![/\\])/.test(s)) return s;
  if (/^#[A-Za-z0-9_-]{1,40}$/.test(s)) return s;
  try {
    const u = new URL(s);
    if ((u.protocol === 'https:' || u.protocol === 'http:') && u.hostname && !u.username && !u.password) return s;
  } catch {
    /* not a URL */
  }
  return null;
}

/** External = opens in a new tab. */
export const isExternalHref = (href: string) => /^https?:\/\//i.test(href);
export const isDiscordHref = (href: string) => /^https:\/\/(www\.)?(discord\.gg|discord\.com)\//i.test(href);

type Check<T> = { ok: true; value: T } | { ok: false; error: string };

function checkImage(v: unknown): Check<HeroImage> {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  if (o.kind === 'upload') {
    const path = text(o.path, 200);
    if (!HOME_HERO_PATH.test(path)) return { ok: false, error: '画像をアップロードし直してください。' };
    const alt = text(o.alt, HOME_TOP_LIMITS.alt);
    if (!alt) return { ok: false, error: '画像の説明(代替テキスト)を入れてください。' };
    const credit = text(o.credit, HOME_TOP_LIMITS.credit);
    if (!credit) return { ok: false, error: 'クレジット(写真の提供元)を入れてください。' };
    return { ok: true, value: { kind: 'upload', path, alt, credit, focus_x: pct(o.focus_x), focus_y: pct(o.focus_y) } };
  }
  if (o.kind === 'asset' || o.kind === undefined) {
    const id = o.id ?? 'trophy';
    if (!isHeroAsset(id)) return { ok: false, error: '画像を選び直してください。' };
    return { ok: true, value: { kind: 'asset', id, focus_x: pct(o.focus_x), focus_y: pct(o.focus_y) } };
  }
  return { ok: false, error: '画像を選び直してください。' };
}

function checkLink(v: unknown, name: string, optional: boolean): Check<HeroLink | null> {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const label = oneLine(o.label);
  const raw = typeof o.href === 'string' ? o.href.trim() : '';
  if (optional && !label && !raw) return { ok: true, value: null };
  if (!label) return { ok: false, error: `${name}の文字を入れてください。` };
  if (charLen(label) > HOME_TOP_LIMITS.label) return { ok: false, error: `${name}の文字は${HOME_TOP_LIMITS.label}文字までです。` };
  if (!raw) return { ok: false, error: `${name}のリンク先を入れてください。` };
  const href = checkHref(raw);
  if (!href) return { ok: false, error: `${name}のリンク先は「/」で始まるサイト内のページか、https:// で始まるURLにしてください。` };
  return { ok: true, value: { label, href } };
}

function checkSide(v: unknown): Check<HomeSide> {
  const d = defaultSide();
  if (!v || typeof v !== 'object') return { ok: true, value: d };
  const o = v as Record<string, unknown>;
  const L = HOME_TOP_LIMITS;
  // order: known ids once each, then any missing ones in the built-in order
  const order: SideCardId[] = [];
  for (const id of Array.isArray(o.order) ? o.order : []) if (isSideCard(id) && !order.includes(id)) order.push(id);
  for (const id of SIDE_CARD_IDS) if (!order.includes(id)) order.push(id);
  const hidden = SIDE_CARD_IDS.filter((id) => Array.isArray(o.hidden) && o.hidden.includes(id));
  const bracket_label = o.bracket_label === undefined ? d.bracket_label : oneLine(o.bracket_label);
  if (!bracket_label) return { ok: false, error: 'トーナメント表のカードの文字を入れてください。' };
  if (charLen(bracket_label) > L.bracketLabel) return { ok: false, error: `トーナメント表のカードの文字は${L.bracketLabel}文字までです。` };
  const me_title = o.me_title === undefined ? d.me_title : oneLine(o.me_title);
  if (!me_title) return { ok: false, error: 'マイページのカードの見出しを入れてください。' };
  if (charLen(me_title) > L.meTitle) return { ok: false, error: `マイページのカードの見出しは${L.meTitle}文字までです。` };
  const me_sub = o.me_sub === undefined ? d.me_sub : oneLine(o.me_sub);
  if (charLen(me_sub) > L.meSub) return { ok: false, error: `マイページのカードの説明は${L.meSub}文字までです。` };
  let custom: SideLink | null = null;
  if (o.custom && typeof o.custom === 'object') {
    const c = o.custom as Record<string, unknown>;
    const name = 'おすすめリンクのカード';
    const kicker = oneLine(c.kicker);
    const title = oneLine(c.title);
    const sub = oneLine(c.sub);
    const raw = typeof c.href === 'string' ? c.href.trim() : '';
    if (!title) return { ok: false, error: `${name}の見出しを入れてください。` };
    if (charLen(kicker) > L.sideKicker) return { ok: false, error: `${name}の小見出しは${L.sideKicker}文字までです。` };
    if (charLen(title) > L.sideTitle) return { ok: false, error: `${name}の見出しは${L.sideTitle}文字までです。` };
    if (charLen(sub) > L.sideSub) return { ok: false, error: `${name}の説明は${L.sideSub}文字までです。` };
    if (!raw) return { ok: false, error: `${name}のリンク先を入れてください。` };
    const href = checkHref(raw);
    if (!href) return { ok: false, error: `${name}のリンク先は「/」で始まるサイト内のページか、https:// で始まるURLにしてください。` };
    custom = { kicker, title, sub, href };
  }
  return { ok: true, value: { order, hidden, bracket_label, me_title, me_sub, custom } };
}

function checkTheme(v: unknown): HomeTheme {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const d = defaultTheme();
  const card = typeof o.card === 'string' && Object.hasOwn(CARD_THEMES, o.card) ? (o.card as CardTheme) : d.card;
  const accent = typeof o.accent === 'string' && Object.hasOwn(ACCENT_THEMES, o.accent) ? (o.accent as AccentTheme) : d.accent;
  return { card, accent };
}

/** The side cards to show, top to bottom (the custom card only when it has content). */
export const visibleSide = (s: HomeSide): SideCardId[] =>
  s.order.filter((id) => !s.hidden.includes(id) && (id !== 'custom' || s.custom !== null));

/**
 * Validates a home_top value (from the editor or from the database). title / lead may be arrays or
 * newline-separated strings. Returns the cleaned value or the first problem, in Japanese.
 */
export function checkHomeTop(v: unknown): Check<HomeTop> {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const L = HOME_TOP_LIMITS;
  const kicker = oneLine(o.kicker);
  if (charLen(kicker) > L.kicker) return { ok: false, error: `小見出しは${L.kicker}文字までです。` };
  const season = oneLine(o.season);
  if (charLen(season) > L.season) return { ok: false, error: `シーズン表示は${L.season}文字までです。` };
  const title = lines(o.title);
  if (!title.length) return { ok: false, error: '見出しを入れてください。' };
  if (title.length > L.titleLines) return { ok: false, error: `見出しは${L.titleLines}行までです。` };
  if (title.some((t) => charLen(t) > L.titleLine)) return { ok: false, error: `見出しは1行${L.titleLine}文字までです。` };
  const lead = lines(o.lead);
  if (lead.length > L.leadParts) return { ok: false, error: `説明文は${L.leadParts}行までです。` };
  if (charLen(lead.join('')) > L.lead) return { ok: false, error: `説明文は${L.lead}文字までです。` };
  const primary = checkLink(o.primary, '1つ目のボタン', false);
  if (!primary.ok) return primary;
  const secondary = checkLink(o.secondary, '2つ目のボタン', true);
  if (!secondary.ok) return secondary;
  const image = checkImage(o.image);
  if (!image.ok) return image;
  const side = checkSide(o.side);
  if (!side.ok) return side;
  const theme = checkTheme(o.theme);
  return {
    ok: true,
    value: { kicker, season, title, lead, primary: primary.value!, secondary: secondary.value, image: image.value, side: side.value, theme },
  };
}

/** The stored value, or the fallback when it is missing / broken. */
export function readHomeTop(stored: unknown, fallback: HomeTop): HomeTop {
  if (!stored || typeof stored !== 'object') return fallback;
  const r = checkHomeTop(stored);
  if (!r.ok) return fallback;
  const at = text((stored as Record<string, unknown>).updated_at, 40);
  return at ? { ...r.value, updated_at: at } : r.value;
}

/** Same screen? (the editor's 「変更あり」) */
export const sameHomeTop = (a: HomeTop, b: HomeTop) =>
  JSON.stringify({ ...a, updated_at: null }) === JSON.stringify({ ...b, updated_at: null });

// ---------------------------------------------------------------- legacy image (teams row)
export function checkHomeHero(v: unknown): { ok: true; hero: HomeHero } | { ok: false; error: string } {
  const r = checkImage({ ...((v && typeof v === 'object' ? v : {}) as object), kind: 'upload' });
  if (!r.ok) return { ok: false, error: r.error.replace('アップロードし直して', 'アップロードして') };
  const { path, alt, credit, focus_x, focus_y } = r.value as Extract<HeroImage, { kind: 'upload' }>;
  return { ok: true, hero: { path, alt, credit, focus_x, focus_y } };
}

/** The legacy settings out of a teams row's data (anything malformed is dropped). */
export function readSettings(data: unknown): SiteSettings {
  const s = (data && typeof data === 'object' ? (data as { _site?: unknown })._site : null) as Record<string, unknown> | null;
  if (!s || typeof s !== 'object') return {};
  const h = checkHomeHero(s.home_hero);
  return { home_hero: h.ok ? { ...h.hero, updated_at: text((s.home_hero as Record<string, unknown>)?.updated_at, 40) || undefined } : null };
}

/** The built-in screen with the legacy uploaded image (if any). */
export function withLegacyImage(top: HomeTop, hero: HomeHero | null | undefined): HomeTop {
  if (!hero) return top;
  const { path, alt, credit, focus_x, focus_y } = hero;
  return { ...top, image: { kind: 'upload', path, alt, credit, focus_x, focus_y } };
}
