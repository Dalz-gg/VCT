// Strict validation of the bot's snapshot body (POST /api/v1/community/snapshot) + row mapping. Pure: unit-tested.
// Unknown keys are ignored (the bot can add fields before the site uses them); every known key is type- and
// range-checked, and one bad value rejects the whole snapshot with its path (e.g. "members[3].level").
import type { MemberRow, Snapshot, SnapshotAchievement, SnapshotMember } from './types.ts';

export const SNAPSHOT_LIMITS = {
  /** request body (Vercel Functions accept up to 4.5 MB) */
  bodyBytes: 4_000_000,
  members: 5000,
  achievements: 300,
  name: 100,
  title: 64,
  achievementName: 100,
  category: 50,
  url: 500,
  level: 100_000,
  /** generated_at may be at most this far in the future (clock skew) */
  futureSkewMs: 10 * 60_000,
} as const;

/** Discord snowflake as a decimal string. */
export const SNOWFLAKE = /^[0-9]{5,25}$/;
const ACH_ID = /^[A-Za-z0-9_.:-]{1,64}$/;
/** Avatars / icons are shown with <img>: only Discord's CDN, https. */
const DISCORD_CDN = /^https:\/\/(cdn\.discordapp\.com|media\.discordapp\.net)\/[^\s"'<>\\]+$/;
// control characters, bidi overrides / isolates, zero-width (no-break) spaces
const STRIP = /[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁩﻿]/g;
/** a little over 2^53 is unsafe in JS; FP / XP stay far below this */
const BIG = 1_000_000_000_000;

export type SnapshotResult = { ok: true; snapshot: Snapshot } | { ok: false; error: string; path: string };

class Bad extends Error {
  path: string;
  constructor(path: string, msg: string) {
    super(msg);
    this.path = path;
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** Trim, drop control / bidi / zero-width characters, collapse whitespace runs. */
export function cleanText(s: string): string {
  return s.replace(/[\t\n\v\f\r]/g, ' ').replace(STRIP, '').replace(/\s+/g, ' ').trim();
}

function text(v: unknown, path: string, max: number, opt: { optional?: boolean; allowEmpty?: boolean } = {}): string | null {
  if (v == null) {
    if (opt.optional) return null;
    throw new Bad(path, 'required');
  }
  if (typeof v !== 'string') throw new Bad(path, 'must be a string');
  const s = cleanText(v);
  if (!s) {
    if (opt.optional || opt.allowEmpty) return opt.allowEmpty ? '' : null;
    throw new Bad(path, 'must not be empty');
  }
  if ([...s].length > max) throw new Bad(path, `must be at most ${max} characters`);
  return s;
}

function int(v: unknown, path: string, min: number, max: number, def?: number): number {
  if (v == null && def !== undefined) return def;
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new Bad(path, 'must be an integer');
  if (v < min || v > max) throw new Bad(path, `must be between ${min} and ${max}`);
  return v;
}

function cdnUrl(v: unknown, path: string): string | null {
  if (v == null || v === '') return null;
  if (typeof v !== 'string') throw new Bad(path, 'must be a string or null');
  if (v.length > SNAPSHOT_LIMITS.url || !DISCORD_CDN.test(v)) throw new Bad(path, 'must be an https://cdn.discordapp.com/ (or media.discordapp.net) URL');
  return v;
}

function snowflake(v: unknown, path: string): string {
  if (typeof v !== 'string' || !SNOWFLAKE.test(v)) throw new Bad(path, 'must be a Discord ID as a string of digits');
  return v;
}

function achievements(v: unknown, path: string): SnapshotAchievement[] {
  if (v == null) return [];
  if (!Array.isArray(v)) throw new Bad(path, 'must be an array');
  if (v.length > SNAPSHOT_LIMITS.achievements) throw new Bad(path, `at most ${SNAPSHOT_LIMITS.achievements} items`);
  const seen = new Set<string>();
  const out: SnapshotAchievement[] = [];
  v.forEach((a, i) => {
    const p = `${path}[${i}]`;
    if (!isObj(a)) throw new Bad(p, 'must be an object');
    if (typeof a.id !== 'string' || !ACH_ID.test(a.id)) throw new Bad(`${p}.id`, 'must be 1-64 characters of A-Z a-z 0-9 _ . : -');
    if (seen.has(a.id)) return; // duplicate id: keep the first
    seen.add(a.id);
    out.push({
      id: a.id,
      name: text(a.name, `${p}.name`, SNAPSHOT_LIMITS.achievementName)!,
      category: text(a.category, `${p}.category`, SNAPSHOT_LIMITS.category, { optional: true }) || '',
    });
  });
  return out;
}

function member(m: unknown, i: number): SnapshotMember {
  const p = `members[${i}]`;
  if (!isObj(m)) throw new Bad(p, 'must be an object');
  const level = int(m.level, `${p}.level`, 0, SNAPSHOT_LIMITS.level);
  const xp = int(m.xp, `${p}.xp`, 0, BIG);
  const xpIn = int(m.xp_in_level, `${p}.xp_in_level`, 0, BIG, 0);
  const xpNeed = int(m.xp_needed, `${p}.xp_needed`, 0, BIG, 0);
  let pr = { total: 0, correct: 0, current_streak: 0, best_streak: 0, profit: 0 };
  if (m.predictions != null) {
    const q = m.predictions;
    const pp = `${p}.predictions`;
    if (!isObj(q)) throw new Bad(pp, 'must be an object');
    const total = int(q.total, `${pp}.total`, 0, 10_000_000, 0);
    const correct = int(q.correct, `${pp}.correct`, 0, total, 0);
    const cur = int(q.current_streak, `${pp}.current_streak`, 0, total, 0);
    const best = int(q.best_streak, `${pp}.best_streak`, 0, total, 0);
    pr = { total, correct, current_streak: cur, best_streak: Math.max(best, cur), profit: int(q.profit, `${pp}.profit`, -BIG, BIG, 0) };
  }
  return {
    discord_id: snowflake(m.discord_id, `${p}.discord_id`),
    name: text(m.name, `${p}.name`, SNAPSHOT_LIMITS.name)!,
    avatar: cdnUrl(m.avatar, `${p}.avatar`),
    level,
    xp,
    xp_in_level: xpIn,
    xp_needed: xpNeed,
    dp: int(m.dp, `${p}.dp`, -BIG, BIG),
    messages: int(m.messages, `${p}.messages`, 0, BIG, 0),
    vc_seconds: int(m.vc_seconds, `${p}.vc_seconds`, 0, BIG, 0),
    daily_streak: int(m.daily_streak, `${p}.daily_streak`, 0, 1_000_000, 0),
    title: text(m.title, `${p}.title`, SNAPSHOT_LIMITS.title, { optional: true }),
    achievements: achievements(m.achievements, `${p}.achievements`),
    predictions: pr,
  };
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/;

/** Validate and normalise a snapshot. `now` (ms) bounds generated_at. */
export function validateSnapshot(body: unknown, now = Date.now()): SnapshotResult {
  try {
    if (!isObj(body)) throw new Bad('', 'body must be a JSON object');
    const g = body.guild;
    if (!isObj(g)) throw new Bad('guild', 'must be an object');
    const guild = { id: snowflake(g.id, 'guild.id'), name: text(g.name, 'guild.name', SNAPSHOT_LIMITS.name)!, icon: cdnUrl(g.icon, 'guild.icon') };
    const ga = body.generated_at;
    const t = typeof ga === 'string' && ISO.test(ga) ? Date.parse(ga) : NaN;
    if (Number.isNaN(t)) throw new Bad('generated_at', 'must be an ISO 8601 date-time with a time zone (e.g. 2026-12-11T12:00:00Z)');
    if (t > now + SNAPSHOT_LIMITS.futureSkewMs) throw new Bad('generated_at', 'is in the future');
    const ms = body.members;
    if (!Array.isArray(ms)) throw new Bad('members', 'must be an array');
    if (!ms.length) throw new Bad('members', 'must not be empty (an empty snapshot would remove everyone)');
    if (ms.length > SNAPSHOT_LIMITS.members) throw new Bad('members', `at most ${SNAPSHOT_LIMITS.members} members`);
    const members = ms.map(member);
    const ids = new Set<string>();
    members.forEach((m, i) => {
      if (ids.has(m.discord_id)) throw new Bad(`members[${i}].discord_id`, 'duplicate discord_id');
      ids.add(m.discord_id);
    });
    return { ok: true, snapshot: { guild, generated_at: new Date(t).toISOString(), members } };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, error: e.path ? `${e.path}: ${e.message}` : e.message, path: e.path };
    throw e;
  }
}

/** community_members rows for one snapshot (all stamped with the same synced_at). */
export function memberRows(s: Snapshot, syncedAt: string): MemberRow[] {
  return s.members.map((m) => ({
    guild_id: s.guild.id,
    discord_id: m.discord_id,
    name: m.name,
    avatar_url: m.avatar,
    level: m.level,
    xp: m.xp,
    xp_in_level: m.xp_in_level,
    xp_needed: m.xp_needed,
    dp: m.dp,
    messages: m.messages,
    vc_seconds: m.vc_seconds,
    daily_streak: m.daily_streak,
    title: m.title,
    achievements: m.achievements,
    pred_total: m.predictions.total,
    pred_correct: m.predictions.correct,
    pred_current_streak: m.predictions.current_streak,
    pred_best_streak: m.predictions.best_streak,
    pred_profit: m.predictions.profit,
    synced_at: syncedAt,
  }));
}
