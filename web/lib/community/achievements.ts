// Achievements per category for /me/achievements and the public profile (/u/[id]). Pure: unit-tested.
// Sources: the bot's live list with progress (/me), or the synced snapshot (unlocked ones only) merged with the bot's
// catalog (/achievements) when it is available — without the catalog the totals per category are unknown.
import { safeHex, type BotAchievement, type BotCatalog, type BotCategory } from '../bot/types.ts';
import type { SnapshotAchievement } from './types.ts';

export interface AchItem {
  id: string;
  name: string;
  description: string | null;
  unlocked: boolean;
  unlocked_at: string | null;
  /** null: progress unknown (public profile / snapshot) */
  progress: number | null;
  goal: number | null;
  rewards: string[];
  secret: boolean;
}

export interface AchCategory {
  key: string;
  name: string;
  /** "#RRGGBB" (checked) or null */
  color: string | null;
  items: AchItem[];
  done: number;
  /** null: only the unlocked ones are known */
  total: number | null;
}

/** The bot's category keys (the snapshot sends keys) → names, used when the catalog is not available. */
export const CATEGORY_NAMES: Record<string, string> = {
  chat: 'チャット', reaction: 'リアクション', voice: 'ボイス', level: 'レベル', daily: 'デイリー', economy: 'エコノミー',
  ranking: 'ランキング', community: 'コミュニティ', secret: 'シークレット',
};
/** …and their accent colours (same as the bot's) */
const CATEGORY_COLORS: Record<string, string> = {
  chat: '#5DE2FF', reaction: '#FF8FA3', voice: '#B6FF6B', level: '#C77DFF', daily: '#FFC94A', economy: '#2ECC71',
  ranking: '#FF9F43', community: '#FF7AB6', secret: '#9AA3B2',
};
const ORDER = Object.keys(CATEGORY_NAMES);
export const OTHER_KEY = 'other';
const OTHER_NAME = 'その他';

const fmt = (x: number) => x.toLocaleString('ja-JP');

export function rewardsOf(a: Pick<BotAchievement, 'reward_dp' | 'reward_xp' | 'reward_title'>): string[] {
  return [a.reward_dp ? `${fmt(a.reward_dp)} FP` : '', a.reward_xp ? `${fmt(a.reward_xp)} XP` : '', a.reward_title ? `称号「${a.reward_title}」` : ''].filter(Boolean);
}

/** Category key for a raw value (a key, or a name as in older data / the dev fixture). '' → その他. */
function resolve(raw: string, cats: BotCategory[]): { key: string; name: string; color: string | null } {
  const c = (raw || '').trim();
  if (!c) return { key: OTHER_KEY, name: OTHER_NAME, color: null };
  const hit = cats.find((x) => x.key === c || x.name === c);
  if (hit) return { key: hit.key, name: hit.name || hit.key, color: safeHex(hit.color) };
  const known = Object.entries(CATEGORY_NAMES).find(([k, n]) => k === c || n === c);
  if (known) return { key: known[0], name: known[1], color: CATEGORY_COLORS[known[0]] || null };
  return { key: c, name: c, color: null };
}

function build(entries: { cat: string; item: AchItem }[], cats: BotCategory[], withTotals: boolean): AchCategory[] {
  const map = new Map<string, AchCategory>();
  for (const { cat, item } of entries) {
    const r = resolve(cat, cats);
    let g = map.get(r.key);
    if (!g) map.set(r.key, (g = { ...r, items: [], done: 0, total: withTotals ? 0 : null }));
    g.items.push(item);
    if (item.unlocked) g.done++;
    if (withTotals) g.total = (g.total || 0) + 1;
  }
  // the bot's category order, then the known keys, then anything else; その他 last
  const rank = (k: string) => {
    const i = cats.findIndex((c) => c.key === k);
    if (i >= 0) return i;
    const j = ORDER.indexOf(k);
    if (j >= 0) return 100 + j;
    return k === OTHER_KEY ? 10_000 : 1000;
  };
  return [...map.values()].filter((g) => g.items.length).sort((a, b) => rank(a.key) - rank(b.key));
}

/** /me/achievements with the bot online: everything, with progress. */
export function categoriesFromBot(list: BotAchievement[], cats: BotCategory[]): AchCategory[] {
  return build(
    list.map((a) => ({
      cat: a.category,
      item: {
        id: a.id, name: a.name, description: (a.secret && !a.unlocked ? a.hint || a.description : a.description) || null, unlocked: !!a.unlocked,
        unlocked_at: a.unlocked_at || null, progress: a.unlocked ? a.goal : a.progress, goal: a.goal, rewards: rewardsOf(a), secret: !!a.secret,
      },
    })),
    cats,
    true,
  );
}

/**
 * From the synced snapshot (unlocked achievements only). With the catalog, the locked ones are listed too (secret ones
 * stay 「？？？」) and each category has a total; without it, only the unlocked ones and no totals.
 */
export function categoriesFromSnapshot(unlocked: SnapshotAchievement[], catalog: BotCatalog | null): AchCategory[] {
  const got = new Map(unlocked.map((a) => [a.id, a]));
  if (!catalog || !catalog.achievements.length) {
    return build(
      unlocked.map((a) => ({ cat: a.category, item: { id: a.id, name: a.name, description: null, unlocked: true, unlocked_at: null, progress: null, goal: null, rewards: [], secret: false } })),
      catalog?.categories || [],
      false,
    );
  }
  const seen = new Set<string>();
  const entries = catalog.achievements.map((a) => {
    seen.add(a.id);
    const u = got.get(a.id);
    return {
      cat: a.category,
      item: {
        id: a.id, name: u ? u.name || a.name : a.name, description: a.secret && u ? null : a.description, unlocked: !!u, unlocked_at: null,
        progress: null, goal: null, rewards: [], secret: a.secret,
      },
    };
  });
  // unlocked ones the catalog does not know (retired achievements) still count
  for (const a of unlocked) {
    if (!seen.has(a.id)) entries.push({ cat: a.category, item: { id: a.id, name: a.name, description: null, unlocked: true, unlocked_at: null, progress: null, goal: null, rewards: [], secret: false } });
  }
  return build(entries, catalog.categories, true);
}

export function achTotals(cats: AchCategory[]): { done: number; total: number | null } {
  const done = cats.reduce((s, c) => s + c.done, 0);
  const total = cats.every((c) => c.total !== null) ? cats.reduce((s, c) => s + (c.total || 0), 0) : null;
  return { done, total };
}
