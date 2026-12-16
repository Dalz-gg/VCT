import 'server-only';
// Server-only client for the community bot's member API (/api/site/v1/*). The bot runs on the owner's PC behind a
// tunnel, so every call has a short timeout and returns a typed result instead of throwing:
//   { ok: true, data } | { ok: false, kind: 'off' | 'offline' | 'not_member' | 'conflict' | 'error', code, message }
// Env (server only, never NEXT_PUBLIC): BOT_API_URL, BOT_API_SECRET; guild: COMMUNITY_GUILD_ID, else the most recently
// synced guild in community_guilds. The user header is ALWAYS the signed-in viewer's own Discord ID (botContext);
// nothing from the browser decides whose data is read or changed. Exceptions without a user header: the achievement
// catalog, and another member's card for /u/[id] (botMemberCard) — the caller must have checked that the member is
// public (lib/community/profile.ts) first. DEV_BOT_FIXTURE (next dev only) → lib/bot/fixture.ts.
import { cache } from 'react';
import type { Viewer } from '../auth';
import { communityFixtureMode, FIXTURE_GUILD } from '../community/fixture';
import { pickGuild } from '../community/ranking';
import { GUILD_COLS, type GuildRow } from '../community/types';
import { createPublicSupabase } from '../supabase/server';
import {
  botFixtureMode, FIXTURE_DISCORD_ID, FIXTURE_GUILD_ID, fixtureBio, fixtureBuy, fixtureCardSvg, fixtureDaily, fixtureEquip, fixtureHistory,
  fixtureBjAction, fixtureBjStart, fixtureBlackjack, fixtureCatalog, fixtureInventory, fixtureMe, fixtureMemberCardSvg, fixtureShop, fixtureThumbSvg, type FixtureMutation,
} from './fixture';
import {
  CONFLICT_MESSAGES, idOf, ITEM_KINDS, isItemKind, toEquipped, type BioResult, type BotCatalog, type BotFail, type BotHistory, type DailyActivity, normEmojis, type BotInventory, type BotMe,
  type BotResult, type BotShop, type BuyResult, type DailyResult, type EquipResult, type ItemKind, type ShopItem,
} from './types';
import { normTable, type BjAction, type BjTable } from './blackjack';
import { discordUrl, fixtureRecruits, normRecruit, normRecruitList, type RecruitJoin, type RecruitList } from './recruits';

const JSON_TIMEOUT = 5000;
/** the catalog is only a nicety on public pages: give up sooner */
const CATALOG_TIMEOUT = 2500;
const IMAGE_TIMEOUT = 8000;
const MIN_SECRET = 16;

export interface BotCtx {
  userId: string;
  guildId: string;
  fixture: boolean;
}

const fail = (kind: BotFail['kind'], code: string, message = ''): BotFail => ({ ok: false, kind, code, message });

function botEnv(): { url: string; secret: string } | null {
  const url = (process.env.BOT_API_URL || '').trim().replace(/\/+$/, '');
  const secret = (process.env.BOT_API_SECRET || '').trim();
  if (!/^https?:\/\/[^\s/]+/.test(url) || secret.length < MIN_SECRET) return null;
  return { url, secret };
}

/** The bot API can be used at all (env set, or the dev fixture). */
export const botConfigured = () => !!botFixtureMode() || !!botEnv();

/** COMMUNITY_GUILD_ID, else the most recently synced guild (per request). */
const resolveGuildId = cache(async (): Promise<string | null> => {
  const env = (process.env.COMMUNITY_GUILD_ID || '').trim();
  if (/^\d{5,25}$/.test(env)) return env;
  if (communityFixtureMode()) return FIXTURE_GUILD(Date.now()).guild_id;
  const sb = createPublicSupabase();
  if (!sb) return null;
  try {
    const g = await sb.from('community_guilds').select(GUILD_COLS).order('synced_at', { ascending: false }).limit(20);
    if (g.error) return null;
    return pickGuild((g.data || []) as GuildRow[], null)?.guild_id || null;
  } catch {
    return null;
  }
});

/** Who the bot calls are for: the viewer's own Discord ID + the guild. */
export async function botContext(v: Viewer | null): Promise<BotCtx | BotFail> {
  const mode = botFixtureMode();
  if (mode) {
    if (!v) return fail('off', 'login', 'ログインしてください。');
    if (mode === 'offline') return fail('offline', 'unreachable', 'DEV_BOT_FIXTURE=offline');
    return { userId: FIXTURE_DISCORD_ID, guildId: FIXTURE_GUILD_ID, fixture: true };
  }
  if (!v) return fail('off', 'login', 'ログインしてください。');
  if (!botEnv()) return fail('off', 'not_configured');
  if (!v.discordId || !/^\d{5,25}$/.test(v.discordId)) return fail('off', 'no_discord', 'Discord アカウントを確認できませんでした。');
  const guildId = await resolveGuildId();
  if (!guildId) return fail('off', 'no_guild');
  return { userId: v.discordId, guildId, fixture: false };
}

const isFail = (x: BotCtx | BotFail): x is BotFail => 'ok' in x && x.ok === false;
export { isFail as isBotFail };

type ErrBody = { error?: unknown; message?: unknown };

async function readErr(res: Response): Promise<{ code: string; message: string; nextAt: string | null }> {
  try {
    const b = (await res.json()) as ErrBody & { next_at?: unknown };
    return {
      code: typeof b.error === 'string' ? b.error : `http_${res.status}`, message: typeof b.message === 'string' ? b.message : '',
      nextAt: typeof b.next_at === 'string' ? b.next_at : null,
    };
  } catch {
    return { code: `http_${res.status}`, message: '', nextAt: null };
  }
}

function mapStatus(status: number, code: string, message: string): BotFail {
  if (status >= 500 || code === 'disabled') return fail('offline', code, message);
  if (status === 401) {
    console.warn('! BOT API: unauthorized (BOT_API_SECRET と BOT の SITE_API_SECRET が一致していません)');
    return fail('offline', 'unauthorized', message);
  }
  if (status === 404 && code === 'not_member') return fail('not_member', code, message || 'Discord サーバーのメンバーではありません。');
  if (status === 409) return fail('conflict', code, message || CONFLICT_MESSAGES[code] || '処理できませんでした。');
  return fail('error', code, message || CONFLICT_MESSAGES[code] || '処理できませんでした。');
}

/** `user`: the viewer's own Discord ID (botContext), or null for the calls that are not about the viewer. */
async function request(user: string | null, method: 'GET' | 'POST', path: string, opts: { query?: Record<string, string>; body?: Record<string, unknown>; timeout: number }): Promise<Response | BotFail> {
  const env = botEnv();
  if (!env) return fail('off', 'not_configured');
  const u = new URL(`${env.url}/api/site/v1${path}`);
  if (opts.query) for (const [k, v] of Object.entries(opts.query)) u.searchParams.set(k, v);
  const headers: Record<string, string> = { Authorization: `Bearer ${env.secret}` };
  if (user) headers['X-Discord-User'] = user;
  if (opts.body) headers['Content-Type'] = 'application/json';
  try {
    return await fetch(u, {
      method, headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(opts.timeout),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) {
    const name = (e as Error)?.name;
    return fail('offline', name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'unreachable');
  }
}

async function callJson<T>(ctx: BotCtx | null, method: 'GET' | 'POST', path: string, opts: { query?: Record<string, string>; body?: Record<string, unknown>; timeout?: number } = {}): Promise<BotResult<T>> {
  const res = await request(ctx ? ctx.userId : null, method, path, { ...opts, timeout: opts.timeout || JSON_TIMEOUT });
  if (!(res instanceof Response)) return res;
  const r = res as Response;
  if (!r.ok) {
    const e = await readErr(r);
    const f = mapStatus(r.status, e.code, e.message);
    return e.nextAt ? { ...f, nextAt: e.nextAt } : f;
  }
  try {
    return { ok: true, data: (await r.json()) as T };
  } catch {
    return fail('offline', 'bad_response');
  }
}

const fromFixture = <T>(m: FixtureMutation): BotResult<T> =>
  m.ok ? { ok: true, data: m.data as T } : mapStatus(m.code === 'bad_request' ? 400 : m.code === 'not_found' ? 404 : 409, m.code, m.message);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- normalisers (the bot is trusted, but a missing field must not crash a page) ----------
const arr = <T>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

function normItem<T extends ShopItem>(x: T): T | null {
  const id = x && typeof x === 'object' ? idOf(x.id) : null;
  if (!id || !isItemKind(x.kind)) return null;
  return { ...x, id, name: String(x.name || x.id), description: String(x.description || ''), price: num(x.price), value: typeof x.value === 'string' ? x.value : null, has_thumb: !!x.has_thumb, owned: !!x.owned, equipped: !!x.equipped };
}
const items = <T extends ShopItem>(x: unknown) => arr<T>(x).map(normItem).filter((i): i is T => !!i);

function normMe(d: BotMe): BotMe {
  const m = d.member || ({} as BotMe['member']);
  return {
    guild: d.guild || { id: '', name: '', icon: null },
    member: { ...m, equipped: toEquipped(m.equipped), dp: num(m.dp), level: num(m.level), xp: num(m.xp), xp_in_level: num(m.xp_in_level), xp_needed: num(m.xp_needed), daily_streak: num(m.daily_streak) },
    achievements: arr(d.achievements),
    categories: arr(d.categories),
    predictions: d.predictions || { total: 0, correct: 0, current_streak: 0, best_streak: 0, profit: 0, rank_accuracy: null },
    active_picks: arr(d.active_picks),
  };
}

/** item ids go to the bot as JSON numbers when they are numeric (the bot's ids are integers) */
const botId = (id: string) => (/^\d{1,15}$/.test(id) ? Number(id) : id);

const map = <A, B>(r: BotResult<A>, f: (a: A) => B): BotResult<B> => (r.ok ? { ok: true, data: f(r.data) } : r);

// ---------- reads ----------
export async function botMe(ctx: BotCtx): Promise<BotResult<BotMe>> {
  if (ctx.fixture) return { ok: true, data: fixtureMe() };
  return map(await callJson<BotMe>(ctx, 'GET', '/me', { query: { guild_id: ctx.guildId } }), normMe);
}

export async function botShop(ctx: BotCtx): Promise<BotResult<BotShop>> {
  if (ctx.fixture) return { ok: true, data: fixtureShop() };
  return map(await callJson<BotShop>(ctx, 'GET', '/shop', { query: { guild_id: ctx.guildId } }), (d) => ({
    dp: num(d.dp), kinds: d.kinds && typeof d.kinds === 'object' ? d.kinds : {}, items: items<ShopItem>(d.items),
  }));
}

export async function botInventory(ctx: BotCtx): Promise<BotResult<BotInventory>> {
  if (ctx.fixture) return { ok: true, data: fixtureInventory() };
  return map(await callJson<BotInventory>(ctx, 'GET', '/me/inventory', { query: { guild_id: ctx.guildId } }), (d) => ({
    equipped: toEquipped(d.equipped), items: items(d.items),
  }));
}

export async function botHistory(ctx: BotCtx, days = 30): Promise<BotResult<BotHistory>> {
  if (ctx.fixture) return { ok: true, data: fixtureHistory() };
  return map(await callJson<BotHistory>(ctx, 'GET', '/me/history', { query: { guild_id: ctx.guildId, days: String(days) } }), (d) => {
    const daily = arr<DailyActivity>(d.daily);
    return { ledger: arr(d.ledger), daily, emojis: normEmojis(d.emojis, daily.length), events: arr(d.events) };
  });
}

// ---------- achievement catalog (no user; cached in this server instance) ----------
const CATALOG_TTL = 30 * 60_000;
const CATALOG_FAIL_TTL = 3 * 60_000;
const catalogCache: { at: number; data: BotCatalog | null } = { at: 0, data: null };

function normCatalog(d: BotCatalog): BotCatalog {
  const str = (x: unknown) => (typeof x === 'string' ? x : '');
  return {
    categories: arr<BotCatalog['categories'][number]>(d.categories).filter((c) => c && str(c.key)).map((c) => ({ key: str(c.key), name: str(c.name) || str(c.key), color: str(c.color) })),
    achievements: arr<BotCatalog['achievements'][number]>(d.achievements).filter((a) => a && str(a.id)).map((a) => ({
      id: str(a.id), name: str(a.name) || str(a.id), description: typeof a.description === 'string' ? a.description : null, category: str(a.category), secret: !!a.secret,
    })),
  };
}

/** All achievements and categories (no one's progress). null while the bot is unavailable. */
export async function botCatalog(): Promise<BotCatalog | null> {
  if (botFixtureMode()) return botFixtureMode() === 'offline' ? null : fixtureCatalog();
  if (!botEnv()) return null;
  const now = Date.now();
  if (catalogCache.at && now - catalogCache.at < (catalogCache.data ? CATALOG_TTL : CATALOG_FAIL_TTL)) return catalogCache.data;
  const r = await callJson<BotCatalog>(null, 'GET', '/achievements', { timeout: CATALOG_TIMEOUT });
  // keep serving the last good copy when a refresh fails
  const data = r.ok ? normCatalog(r.data) : catalogCache.data;
  catalogCache.at = now;
  catalogCache.data = data;
  return data;
}

// ---------- mutations ----------
export async function botBuy(ctx: BotCtx, itemId: string): Promise<BotResult<BuyResult>> {
  if (ctx.fixture) return (await pause(350), fromFixture(fixtureBuy(itemId)));
  return callJson<BuyResult>(ctx, 'POST', '/shop/buy', { body: { guild_id: ctx.guildId, item_id: botId(itemId) } });
}

export async function botEquip(ctx: BotCtx, kind: ItemKind, itemId: string | null): Promise<BotResult<EquipResult>> {
  if (ctx.fixture) return (await pause(250), fromFixture(fixtureEquip(kind, itemId)));
  return map(await callJson<EquipResult>(ctx, 'POST', '/me/equip', { body: { guild_id: ctx.guildId, kind, item_id: itemId === null ? null : botId(itemId) } }), (d) => ({ ...d, equipped: toEquipped(d.equipped) }));
}

export async function botBio(ctx: BotCtx, bio: string | null): Promise<BotResult<BioResult>> {
  if (ctx.fixture) return (await pause(250), fromFixture(fixtureBio(bio)));
  return callJson<BioResult>(ctx, 'POST', '/me/bio', { body: { guild_id: ctx.guildId, bio } });
}

export async function botDaily(ctx: BotCtx): Promise<BotResult<DailyResult>> {
  if (ctx.fixture) return (await pause(500), fromFixture(fixtureDaily()));
  return callJson<DailyResult>(ctx, 'POST', '/me/daily', { body: { guild_id: ctx.guildId } });
}

// ---------- blackjack (the bot deals and settles; FP moves on the bot) ----------
export async function botBlackjack(ctx: BotCtx): Promise<BotResult<BjTable>> {
  if (ctx.fixture) return { ok: true, data: fixtureBlackjack() };
  return map(await callJson<unknown>(ctx, 'GET', '/games/blackjack', { query: { guild_id: ctx.guildId } }), normTable);
}

export async function botBlackjackStart(ctx: BotCtx, bet: number): Promise<BotResult<BjTable>> {
  if (ctx.fixture) return (await pause(200), map(fromFixture<unknown>(fixtureBjStart(bet)), normTable));
  return map(await callJson<unknown>(ctx, 'POST', '/games/blackjack/start', { body: { guild_id: ctx.guildId, bet } }), normTable);
}

export async function botBlackjackAction(ctx: BotCtx, gameId: string, action: BjAction): Promise<BotResult<BjTable>> {
  if (ctx.fixture) return (await pause(150), map(fromFixture<unknown>(fixtureBjAction(gameId, action)), normTable));
  return map(await callJson<unknown>(ctx, 'POST', '/games/blackjack/action', { body: { guild_id: ctx.guildId, game_id: gameId, action } }), normTable);
}

// ---------- images ----------
export interface BotImage {
  body: ArrayBuffer | string;
  type: string;
  cacheControl: string;
}

async function callImage(ctx: BotCtx | null, path: string, query: Record<string, string>, cacheControl: string): Promise<BotResult<BotImage>> {
  const res = await request(ctx ? ctx.userId : null, 'GET', path, { query, timeout: IMAGE_TIMEOUT });
  if (!(res instanceof Response)) return res;
  const r = res as Response;
  if (!r.ok) {
    const e = await readErr(r);
    return mapStatus(r.status, e.code, e.message);
  }
  const type = (r.headers.get('content-type') || '').split(';')[0].trim();
  if (type !== 'image/png') return fail('error', 'bad_response');
  try {
    return { ok: true, data: { body: await r.arrayBuffer(), type, cacheControl } };
  } catch {
    return fail('offline', 'timeout');
  }
}

export async function botCard(ctx: BotCtx, tryOn?: { kind: ItemKind; item: string } | null): Promise<BotResult<BotImage>> {
  if (ctx.fixture) return { ok: true, data: { body: fixtureCardSvg(tryOn?.kind, tryOn?.item), type: 'image/svg+xml', cacheControl: 'private, no-store' } };
  const query: Record<string, string> = { guild_id: ctx.guildId };
  if (tryOn) Object.assign(query, { try_kind: tryOn.kind, try_item: tryOn.item });
  return callImage(ctx, '/me/card.png', query, 'private, no-store');
}

/**
 * Another member's profile card for the public profile (/u/[id]). ONLY call this after checking that the member keeps
 * 「ランキングに表示する」 on (lib/community/profile.ts publicCardTarget); the bot does not check it.
 */
export async function botMemberCard(discordId: string, fixtureMember?: Parameters<typeof fixtureMemberCardSvg>[0]): Promise<BotResult<BotImage>> {
  const mode = botFixtureMode();
  if (mode) {
    if (mode === 'offline' || !fixtureMember) return fail('offline', 'unreachable');
    return { ok: true, data: { body: fixtureMemberCardSvg(fixtureMember), type: 'image/svg+xml', cacheControl: 'private, max-age=60' } };
  }
  if (!botEnv()) return fail('off', 'not_configured');
  if (!/^\d{5,25}$/.test(discordId)) return fail('error', 'bad_request');
  const guildId = await resolveGuildId();
  if (!guildId) return fail('off', 'no_guild');
  return callImage(null, `/members/${discordId}/card.png`, { guild_id: guildId }, 'private, max-age=300');
}

export async function botThumb(ctx: BotCtx, itemId: string): Promise<BotResult<BotImage>> {
  if (ctx.fixture) {
    const svg = fixtureThumbSvg(itemId);
    return svg ? { ok: true, data: { body: svg, type: 'image/svg+xml', cacheControl: 'private, max-age=60' } } : fail('error', 'not_found');
  }
  return callImage(ctx, `/shop/items/${encodeURIComponent(itemId)}/thumb.png`, { guild_id: ctx.guildId }, 'private, max-age=3600');
}

export { ITEM_KINDS };

// ---------- rank recruitment (cogs/valo.py) ----------
const RECRUIT_TIMEOUT = 4000;

/** Open recruitments. ctx = the signed-in member (names / avatars / joined); null = the public view (ranks and counts only). */
export async function botRecruits(ctx: BotCtx | null): Promise<BotResult<RecruitList>> {
  if (ctx?.fixture || (!ctx && botFixtureMode())) {
    return botFixtureMode() === 'offline' ? fail('offline', 'unreachable') : { ok: true, data: fixtureRecruits(Date.now() / 1000, !!ctx) };
  }
  if (!botEnv()) return fail('off', 'not_configured');
  const guildId = ctx ? ctx.guildId : await resolveGuildId();
  if (!guildId) return fail('off', 'no_guild');
  return map(await callJson<RecruitList>(ctx, 'GET', '/recruits', { query: { guild_id: guildId }, timeout: RECRUIT_TIMEOUT }), normRecruitList);
}

/** Join a recruitment as the viewer. The bot opens the dedicated VC to them and returns its link. */
export async function botRecruitJoin(ctx: BotCtx, recruitId: string): Promise<BotResult<RecruitJoin>> {
  if (ctx.fixture) {
    await pause(300);
    const r = fixtureRecruits(Date.now() / 1000, true).recruits.find((x) => x.id === recruitId);
    const me = { kind: 'member' as const, host: false, rank: { tier: 'silver', division: 3, label: null }, id: FIXTURE_DISCORD_ID, name: 'あなた', avatar: null };
    return r ? { ok: true, data: { ok: true, vc_url: null, recruit: { ...r, joined: true, count: r.count + 1, slots: [...r.slots, me] } } } : mapStatus(409, 'closed', 'この募集はすでに終了しています。');
  }
  return map(await callJson<RecruitJoin>(ctx, 'POST', '/recruits/join', { body: { guild_id: ctx.guildId, recruit_id: recruitId } }), (d) => {
    const recruit = normRecruit(d.recruit);
    return { ok: true as const, vc_url: discordUrl(d.vc_url), recruit };
  });
}

export type RecruitBoardData = RecruitList & { member: boolean; notMember: boolean; fixture: boolean };

/** The board for this viewer: a server member gets names and the join button; anyone else (signed out, or signed in but
 *  not in the Discord server) still sees the public list. Only a bot that cannot be reached at all gives offline. */
export async function loadRecruits(v: Viewer | null): Promise<RecruitBoardData> {
  const ctx = await botContext(v);
  const empty = (notMember: boolean): RecruitBoardData => ({ recruits: [], register_url: null, offline: true, member: false, notMember, fixture: false });
  let notMember = false;
  if (!isFail(ctx)) {
    const mine = await botRecruits(ctx);
    if (mine.ok) return { ...mine.data, member: true, notMember: false, fixture: ctx.fixture };
    if (mine.kind !== 'not_member') return empty(false);
    notMember = true;
  }
  const pub = await botRecruits(null);
  return pub.ok ? { ...pub.data, member: false, notMember, fixture: false } : empty(notMember);
}
