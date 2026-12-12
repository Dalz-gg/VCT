// Ranking logic for /community and the my page. Pure: unit-tested.
import type { GuildRow, SnapshotAchievement } from './types.ts';

/** What the boards need from a member (a community_ranking row, or the viewer's own row). */
export interface RankMember {
  /** stable key: profile id (public rows) */
  key: string;
  name: string;
  avatar_url: string | null;
  title: string | null;
  level: number;
  xp: number;
  dp: number;
  pred_total: number;
  pred_correct: number;
  pred_current_streak: number;
  pred_best_streak: number;
  pred_profit: number;
}

/** VCT FAN profile ids (uuid) — the key of the public ranking rows and of public profiles (/u/[id]). */
export const PROFILE_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const profileHref = (profileId: string) => `/u/${profileId.toLowerCase()}`;

export type BoardKey = 'level' | 'dp' | 'accuracy' | 'streak';
export const BOARD_KEYS: BoardKey[] = ['level', 'dp', 'accuracy', 'streak'];

/** 予想的中率: only members with at least this many settled predictions are ranked. */
export const MIN_PICKS = 10;
/** rows per board on /community */
export const BOARD_LIMIT = 100;

export const accuracy = (m: Pick<RankMember, 'pred_total' | 'pred_correct'>) => (m.pred_total > 0 ? m.pred_correct / m.pred_total : 0);

/** Can this member appear on the board at all? */
export function eligible(m: RankMember, key: BoardKey): boolean {
  if (key === 'accuracy') return m.pred_total >= MIN_PICKS;
  if (key === 'streak') return m.pred_best_streak > 0;
  return true;
}

/** Sort key, compared lexicographically, higher first. Equal tuples share a rank. */
export function score(m: RankMember, key: BoardKey): number[] {
  switch (key) {
    case 'level':
      return [m.level, m.xp];
    case 'dp':
      return [m.dp];
    case 'accuracy':
      return [accuracy(m), m.pred_correct];
    case 'streak':
      return [m.pred_best_streak, m.pred_current_streak];
  }
}

function cmpScore(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (b[i] ?? 0) - (a[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

const collator = new Intl.Collator('ja');

export interface Ranked<T extends RankMember = RankMember> {
  rank: number;
  member: T;
}

/** Board rows: eligible members, best first, competition ranking (1, 1, 3), name as the final tie-break. */
export function rankBoard<T extends RankMember>(members: T[], key: BoardKey, limit = BOARD_LIMIT): Ranked<T>[] {
  const rows = members
    .filter((m) => eligible(m, key))
    .map((m) => ({ m, s: score(m, key) }))
    .sort((a, b) => cmpScore(a.s, b.s) || collator.compare(a.m.name, b.m.name) || a.m.key.localeCompare(b.m.key));
  const out: Ranked<T>[] = [];
  for (let i = 0; i < rows.length && out.length < limit; i++) {
    const rank = i > 0 && cmpScore(rows[i].s, rows[i - 1].s) === 0 ? out[i - 1].rank : i + 1;
    out.push({ rank, member: rows[i].m });
  }
  return out;
}

/**
 * Where `self` stands among `members` (self is matched by key and counted once even if also in the list).
 * null when self is not eligible for that board (e.g. fewer than MIN_PICKS predictions).
 */
export function rankOf(members: RankMember[], self: RankMember, key: BoardKey): number | null {
  if (!eligible(self, key)) return null;
  const s = score(self, key);
  let better = 0;
  for (const m of members) if (m.key !== self.key && eligible(m, key) && cmpScore(score(m, key), s) < 0) better++;
  return better + 1;
}

/** Number of members on the board including self (for 「12人中 3位」). */
export function boardSize(members: RankMember[], self: RankMember | null, key: BoardKey): number {
  const n = members.filter((m) => (!self || m.key !== self.key) && eligible(m, key)).length;
  return n + (self && eligible(self, key) ? 1 : 0);
}

/** Level progress 0–1 from the bot's xp_in_level / xp_needed. */
export function levelProgress(xpInLevel: number, xpNeeded: number): number {
  if (!(xpNeeded > 0)) return 0;
  return Math.min(1, Math.max(0, xpInLevel / xpNeeded));
}

/** Achievements grouped by category, in the order the bot sent them. Empty category → 「その他」 (last). */
export function groupAchievements(list: SnapshotAchievement[]): { category: string; items: SnapshotAchievement[] }[] {
  const groups = new Map<string, SnapshotAchievement[]>();
  for (const a of list) {
    const c = a.category || '';
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c)!.push(a);
  }
  const out = [...groups].filter(([c]) => c).map(([category, items]) => ({ category, items }));
  if (groups.has('')) out.push({ category: 'その他', items: groups.get('')! });
  return out;
}

/** The guild shown on the site: COMMUNITY_GUILD_ID if set and present, otherwise the most recently synced one. */
export function pickGuild(guilds: GuildRow[], preferred?: string | null): GuildRow | null {
  if (preferred) {
    const g = guilds.find((x) => x.guild_id === preferred);
    if (g) return g;
  }
  return [...guilds].sort((a, b) => Date.parse(b.synced_at) - Date.parse(a.synced_at))[0] || null;
}

/** 「12時間30分」 / 「45分」 */
export function formatDuration(sec: number): string {
  const min = Math.floor(Math.max(0, sec) / 60);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m}分`;
  return m ? `${h.toLocaleString('ja-JP')}時間${m}分` : `${h.toLocaleString('ja-JP')}時間`;
}

/** 65.0% style (one decimal) */
export const pct = (x: number) => `${(Math.round(x * 1000) / 10).toFixed(1)}%`;

/** +300 / -120 / 0 */
export const signed = (n: number) => (n > 0 ? `+${n.toLocaleString('ja-JP')}` : n.toLocaleString('ja-JP'));
