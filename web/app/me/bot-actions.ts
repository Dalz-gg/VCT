'use server';
// Member actions against the community bot (buy / equip / bio / daily). Each one is bound to the signed-in viewer's
// own Discord ID through botContext(); the browser only says WHICH item, never WHO. Inputs are validated here too.
import { getViewer } from '@/lib/auth';
import { botBio, botBuy, botContext, botDaily, botEquip, isBotFail } from '@/lib/bot/client';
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
