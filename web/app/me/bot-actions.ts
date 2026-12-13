'use server';
// Member actions against the community bot (buy / equip / bio / daily / blackjack). Each one is bound to the signed-in viewer's
// own Discord ID through botContext(); the browser only says WHICH item, never WHO. Inputs are validated here too.
import { getViewer } from '@/lib/auth';
import { isBjAction, isBjGameId, type BjTable } from '@/lib/bot/blackjack';
import { botBio, botBlackjack, botBlackjackAction, botBlackjackStart, botBuy, botContext, botDaily, botEquip, botRecruitJoin, isBotFail } from '@/lib/bot/client';
import { isRecruitId, type RecruitJoin } from '@/lib/bot/recruits';
import {
  BIO_MAX, isItemId, isItemKind, type BioResult, type BotFail, type BuyResult, type DailyResult, type EquipResult,
} from '@/lib/bot/types';

export type ActionResult<T> = { ok: true; data: T } | { ok: false; kind: BotFail['kind']; code: string; msg: string; nextAt?: string | null };

const OFFLINE_MSG = 'BOT がオフラインのため、いまは使えません。しばらくしてから試してください。';

function toFail(f: BotFail): ActionResult<never> {
  const msg = f.kind === 'offline' || f.kind === 'off'
    ? f.code === 'login' ? 'ログインしてください。' : OFFLINE_MSG
    : f.kind === 'not_member' ? 'Discord サーバーのメンバーではないため使えません。' : f.message || '処理できませんでした。';
  return { ok: false, kind: f.kind, code: f.code, msg, nextAt: f.nextAt ?? null };
}

const bad = (msg = '入力を確認してください。'): ActionResult<never> => ({ ok: false, kind: 'error', code: 'bad_request', msg });

async function ctx() {
  return botContext(await getViewer());
}

export async function buyItem(itemId: unknown): Promise<ActionResult<BuyResult>> {
  if (!isItemId(itemId)) return bad();
  const c = await ctx();
  if (isBotFail(c)) return toFail(c);
  const r = await botBuy(c, itemId);
  return r.ok ? { ok: true, data: r.data } : toFail(r);
}

export async function equipItem(kind: unknown, itemId: unknown): Promise<ActionResult<EquipResult>> {
  if (!isItemKind(kind) || !(itemId === null || isItemId(itemId))) return bad();
  const c = await ctx();
  if (isBotFail(c)) return toFail(c);
  const r = await botEquip(c, kind, itemId);
  return r.ok ? { ok: true, data: r.data } : toFail(r);
}

export async function saveBio(raw: unknown): Promise<ActionResult<BioResult>> {
  if (raw !== null && typeof raw !== 'string') return bad();
  // one line: newlines / control characters → space, trimmed
  const bio = raw === null ? null : raw.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim() || null;
  if (bio && [...bio].length > BIO_MAX) return bad(`${BIO_MAX}文字までです。`);
  const c = await ctx();
  if (isBotFail(c)) return toFail(c);
  const r = await botBio(c, bio);
  return r.ok ? { ok: true, data: r.data } : toFail(r);
}

export async function claimDaily(): Promise<ActionResult<DailyResult>> {
  const c = await ctx();
  if (isBotFail(c)) return toFail(c);
  const r = await botDaily(c);
  return r.ok ? { ok: true, data: r.data } : toFail(r);
}

/** the table as it is now (used to resync after an error) */
export async function bjLoad(): Promise<ActionResult<BjTable>> {
  const c = await ctx();
  if (isBotFail(c)) return toFail(c);
  const r = await botBlackjack(c);
  return r.ok ? { ok: true, data: r.data } : toFail(r);
}

export async function bjStart(bet: unknown): Promise<ActionResult<BjTable>> {
  if (typeof bet !== 'number' || !Number.isInteger(bet) || bet < 1 || bet > 1_000_000) return bad('ベットを確認してください。');
  const c = await ctx();
  if (isBotFail(c)) return toFail(c);
  const r = await botBlackjackStart(c, bet);
  return r.ok ? { ok: true, data: r.data } : toFail(r);
}

export async function bjAct(gameId: unknown, action: unknown): Promise<ActionResult<BjTable>> {
  if (!isBjGameId(gameId) || !isBjAction(action)) return bad();
  const c = await ctx();
  if (isBotFail(c)) return toFail(c);
  const r = await botBlackjackAction(c, gameId, action);
  return r.ok ? { ok: true, data: r.data } : toFail(r);
}

/** join a rank recruitment (Discord's ランク募集) as the viewer; returns the VC link to open */
export async function joinRecruit(recruitId: unknown): Promise<ActionResult<RecruitJoin>> {
  if (!isRecruitId(recruitId)) return bad();
  const c = await ctx();
  if (isBotFail(c)) return toFail(c);
  const r = await botRecruitJoin(c, recruitId);
  return r.ok ? { ok: true, data: r.data } : toFail(r);
}
