// Team editor (admin) ⇄ Team JSON. Pure (unit-tested in tests/unit.test.ts).
//   teamToForm(team)          → the flat form the editor works on
//   applyTeamForm(base, form) → the new Team document (fields the form does not cover are kept from `base`)
// Images are either a file of the site (`assets/img/...`) or an uploaded Storage object (`teams/<slug>/<file>`).
import type { Fact, FactStatus, ImageCredit, Player, Source, StaffMember, Team } from '../types.ts';

export const TEXT_FIELDS = [
  ['base', '拠点', 1],
  ['partner', 'パートナー・所属', 1],
  ['path_2027', '2027年の道', 2],
  ['history', '歩み', 6],
  ['playstyle', 'プレースタイル', 4],
  ['highlights_2027', '2027年の見どころ', 4],
  ['beginner_tip', '初心者向けのひと言', 2],
] as const;
export type TextKey = (typeof TEXT_FIELDS)[number][0];

export const LINK_FIELDS = [
  ['official', '公式サイト'],
  ['x', 'X'],
  ['youtube', 'YouTube'],
  ['twitch', 'Twitch'],
  ['instagram', 'Instagram'],
  ['tiktok', 'TikTok'],
] as const;
export type LinkKey = (typeof LINK_FIELDS)[number][0];

export const REGION_OPTIONS = ['Pacific', 'Japan', 'Korea', 'Americas', 'EMEA', 'China'] as const;
export const FACT_OPTIONS: [FactStatus, string][] = [['confirmed', '確定'], ['reported', '報道'], ['unverified', '未定']];

export interface TextField { text: string; status: FactStatus }
export interface AchievementForm { text: string; status: FactStatus; sources: string[] }
export interface PlayerForm { ign: string; name: string; country: string; role: string; photo: string; note: string }
export interface StaffForm { ign: string; role: string }
export interface CreditForm { author: string; kind: 'photo' | 'graphic' }

export interface TeamForm {
  name: string;
  name_kana: string;
  short: string;
  region: string;
  country: string;
  team_color: string;
  inactive: boolean;
  logo: string;
  hero: string;
  texts: Record<TextKey, TextField>;
  achievements: AchievementForm[];
  players: PlayerForm[];
  staff: StaffForm[];
  links: Record<LinkKey, string>;
  /** credit per image file (logo / hero / player photos) */
  credits: Record<string, CreditForm>;
}

export const LIMITS = { name: 100, short: 12, text: 4000, line: 200, players: 15, staff: 15, achievements: 30 } as const;

const s = (x: unknown) => (typeof x === 'string' ? x.trim() : typeof x === 'number' ? String(x) : '');
const arr = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
const STATUSES: FactStatus[] = ['confirmed', 'reported', 'unverified'];
const status = (x: unknown): FactStatus => (STATUSES.includes(x as FactStatus) ? (x as FactStatus) : 'confirmed');
const srcUrl = (x: Source) => (typeof x === 'string' ? x : x && typeof x === 'object' ? s(x.url) : '');

/** Image reference the site can show: a site file or an uploaded Storage object of this team. */
export function validImage(p: string, slug: string): boolean {
  if (!p) return true;
  if (p.includes('..')) return false;
  if (/^assets\/[A-Za-z0-9_\-./]+\.(jpe?g|png|webp|gif|avif|svg)$/i.test(p)) return true;
  return new RegExp(`^teams/${slug}/[A-Za-z0-9_.-]+\\.(jpe?g|png|webp|gif|avif)$`, 'i').test(p);
}
const validUrl = (u: string) => /^https:\/\/[^\s]+$/i.test(u) && u.length <= 500;

function fieldOf(x: Fact | string | null | undefined): TextField {
  if (typeof x === 'string') return { text: x, status: 'confirmed' };
  if (x && typeof x === 'object') return { text: s(x.text), status: status(x.status) };
  return { text: '', status: 'confirmed' };
}

export function teamToForm(t: Team): TeamForm {
  const texts = Object.fromEntries(TEXT_FIELDS.map(([k]) => [k, fieldOf(t[k])])) as Record<TextKey, TextField>;
  const links = Object.fromEntries(LINK_FIELDS.map(([k]) => [k, s(t.links?.[k])])) as Record<LinkKey, string>;
  const credits: Record<string, CreditForm> = {};
  for (const c of arr<ImageCredit>(t.image_credits)) {
    const f = s(c?.file);
    if (f) credits[f] = { author: s(c.author), kind: c.kind === 'graphic' ? 'graphic' : 'photo' };
  }
  return {
    name: s(t.name),
    name_kana: s(t.name_kana),
    short: s(t.short),
    region: s(t.region) || 'Pacific',
    country: s(t.country),
    team_color: /^#[0-9A-Fa-f]{6}$/.test(s(t.team_color)) ? s(t.team_color) : '#394656',
    inactive: !!t.inactive,
    logo: s(t.images?.logo),
    hero: s(t.images?.hero),
    texts,
    achievements: arr<Fact | string>(t.achievements).map((a) =>
      typeof a === 'string' ? { text: a, status: 'confirmed' as FactStatus, sources: [] } : { text: s(a?.text), status: status(a?.status), sources: arr<Source>(a?.sources).map(srcUrl).filter(Boolean) },
    ),
    players: arr<Player>(t.roster?.players).map((p) => ({ ign: s(p?.ign), name: s(p?.name), country: s(p?.country), role: s(p?.role), photo: s(p?.photo), note: s(p?.note) })),
    staff: arr<StaffMember>(t.roster?.staff).map((m) => ({ ign: s(m?.ign) || s(m?.name), role: s(m?.role) })),
    links,
    credits,
  };
}

export type ApplyResult = { ok: true; team: Team } | { ok: false; error: string };

/** Validates the form and merges it into `base` (the current document). Unknown fields of `base` are kept. */
export function applyTeamForm(base: Team, f: TeamForm, now = new Date().toISOString()): ApplyResult {
  const slug = base.slug;
  const name = s(f.name);
  if (!name || name.length > LIMITS.name) return { ok: false, error: `チーム名を1〜${LIMITS.name}文字で入れてください。` };
  const short = s(f.short);
  if (short.length > LIMITS.short) return { ok: false, error: `略称は${LIMITS.short}文字までです。` };
  const color = s(f.team_color);
  if (color && !/^#[0-9A-Fa-f]{6}$/.test(color)) return { ok: false, error: 'チームカラーは #RRGGBB の形で入れてください。' };
  const region = s(f.region);
  if (!(REGION_OPTIONS as readonly string[]).includes(region)) return { ok: false, error: '地域を選んでください。' };
  const logo = s(f.logo);
  const hero = s(f.hero);
  for (const [img, label] of [[logo, 'ロゴ'], [hero, 'チームの画像']] as const) if (!validImage(img, slug)) return { ok: false, error: `${label}の画像のパスが正しくありません。` };
  if (arr(f.players).length > LIMITS.players) return { ok: false, error: `選手は${LIMITS.players}人までです。` };
  if (arr(f.staff).length > LIMITS.staff) return { ok: false, error: `スタッフは${LIMITS.staff}人までです。` };
  if (arr(f.achievements).length > LIMITS.achievements) return { ok: false, error: `実績は${LIMITS.achievements}件までです。` };

  const out: Team = { ...base, name, slug };
  const setStr = (k: 'name_kana' | 'short' | 'country', v: string) => {
    if (v) out[k] = v;
    else delete out[k];
  };
  setStr('name_kana', s(f.name_kana).slice(0, LIMITS.line));
  setStr('short', short);
  setStr('country', s(f.country).slice(0, LIMITS.line));
  out.region = region;
  if (color) out.team_color = color;
  if (f.inactive) out.inactive = true;
  else delete out.inactive;

  // text fields: keep sources; an edited text is no longer an unreviewed draft
  for (const [k] of TEXT_FIELDS) {
    const v = f.texts?.[k];
    const text = s(v?.text);
    if (text.length > LIMITS.text) return { ok: false, error: `文章は${LIMITS.text}文字までです。` };
    const prev = base[k];
    const prevObj: Fact | null = typeof prev === 'string' ? { text: prev } : prev && typeof prev === 'object' ? prev : null;
    if (!text) {
      delete out[k];
      continue;
    }
    const next: Fact = { ...(prevObj || {}), text, status: status(v?.status) };
    if (prevObj?.text !== text || prevObj?.status !== next.status) delete next.draft;
    out[k] = next;
  }

  out.achievements = arr<AchievementForm>(f.achievements)
    .map((a) => ({ text: s(a?.text).slice(0, LIMITS.line * 2), status: status(a?.status), sources: arr<string>(a?.sources).map(s).filter(validUrl) }))
    .filter((a) => a.text)
    .map((a) => (a.sources.length ? a : { text: a.text, status: a.status }));

  const players: Player[] = [];
  for (const p of arr<PlayerForm>(f.players)) {
    const ign = s(p?.ign).slice(0, 40);
    if (!ign) continue;
    const photo = s(p?.photo);
    if (!validImage(photo, slug)) return { ok: false, error: `${ign} の写真のパスが正しくありません。` };
    const pl: Player = { ign, photo: photo || null };
    for (const k of ['name', 'country', 'role', 'note'] as const) {
      const v = s(p?.[k]).slice(0, k === 'note' ? 400 : LIMITS.line);
      if (v) pl[k] = v;
    }
    players.push(pl);
  }
  const staff: StaffMember[] = arr<StaffForm>(f.staff)
    .map((m) => ({ ign: s(m?.ign).slice(0, 40), role: s(m?.role).slice(0, LIMITS.line) }))
    .filter((m) => m.ign)
    .map((m) => (m.role ? m : { ign: m.ign }));
  out.roster = { ...(base.roster || {}), players, staff };

  const links: Record<string, string | null> = { ...(base.links || {}) };
  for (const [k, label] of LINK_FIELDS) {
    const u = s(f.links?.[k]);
    if (u && !validUrl(u)) return { ok: false, error: `${label}のURLは https:// から始めてください。` };
    if (u) links[k] = u;
    else delete links[k];
  }
  out.links = links;

  out.images = { ...(base.images || {}), logo: logo || null, hero: hero || null };

  // credits: one entry per image in use; existing entries keep their other fields
  const used = [logo, hero, ...players.map((p) => p.photo || '')].filter(Boolean);
  const old = new Map(arr<ImageCredit>(base.image_credits).filter((c) => c && s(c.file)).map((c) => [s(c.file), c]));
  out.image_credits = [...new Set(used)].map((file) => {
    const c = f.credits?.[file];
    const prev = old.get(file);
    const author = s(c?.author).slice(0, LIMITS.line);
    const kind: 'photo' | 'graphic' = c?.kind === 'graphic' ? 'graphic' : c?.kind === 'photo' ? 'photo' : prev?.kind === 'graphic' ? 'graphic' : 'photo';
    if (prev && !c) return prev;
    return { ...(prev || { source_url: null, license: '運営提供', license_url: null, provided_by_owner: true }), file, author, kind };
  });

  (out as Team & { _admin?: { edited_at: string } })._admin = { edited_at: now };
  return { ok: true, team: out };
}
