// Member API of the community Discord bot (「サイト ⇄ BOT メンバー用API v1」). Pure types + small helpers:
// safe to import from client components and tests. The bot is the source of truth; the site only calls it
// from the server (lib/bot/client.ts) with the signed-in viewer's own Discord ID.

export const ITEM_KINDS = ['background', 'font', 'title', 'color'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
export const isItemKind = (x: unknown): x is ItemKind => typeof x === 'string' && (ITEM_KINDS as readonly string[]).includes(x);

/** fallback labels when the bot does not send `kinds` */
export const KIND_LABELS: Record<ItemKind, string> = { background: '背景', font: 'フォント', title: '称号', color: 'テーマカラー' };
export const KIND_EN: Record<ItemKind, string> = { background: 'Background', font: 'Font', title: 'Title', color: 'Color' };

/** item ids are opaque strings from the bot; only these characters ever go into a URL / request */
export const isItemId = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9_.:-]{1,64}$/.test(x);

export const BIO_MAX = 60;

export type Equipped = Record<ItemKind, string | null>;

export interface BotGuild {
  id: string;
  name: string;
  icon: string | null;
}

export interface BotMember {
  discord_id: string;
  name: string;
  avatar: string | null;
  level: number;
  xp: number;
  xp_in_level: number;
  xp_needed: number;
  dp: number;
  messages: number;
  reactions: number;
  vc_seconds: number;
  daily_streak: number;
  daily_claimed_today: boolean;
  daily_next_at: string | null;
  title: string | null;
  bio: string | null;
  equipped: Equipped;
  joined_at: string | null;
}

export interface BotAchievement {
  id: string;
  name: string;
  description: string;
  category: string;
  unlocked: boolean;
  unlocked_at: string | null;
  progress: number;
  goal: number;
  reward_dp: number;
  reward_xp: number;
  reward_title: string | null;
  secret: boolean;
  hint: string | null;
}

export interface BotCategory {
  key: string;
  name: string;
  color: string;
}

export interface BotPredictions {
  total: number;
  correct: number;
  current_streak: number;
  best_streak: number;
  profit: number;
  rank_accuracy: number | null;
}

export interface BotPick {
  id: string;
  title: string;
  choice_name: string;
  bet: number;
  closes_at: string;
}

export interface BotMe {
  guild: BotGuild;
  member: BotMember;
  achievements: BotAchievement[];
  categories: BotCategory[];
  predictions: BotPredictions;
  active_picks: BotPick[];
}

/** GET /achievements — the achievement list without anyone's progress (for public profiles). Secret ones come
 *  with name 「？？？」 and the hint as the description. */
export interface CatalogAchievement {
  id: string;
  name: string;
  description: string | null;
  category: string;
  secret: boolean;
}

export interface BotCatalog {
  categories: BotCategory[];
  achievements: CatalogAchievement[];
}

export interface ShopItem {
  id: string;
  kind: ItemKind;
  name: string;
  description: string;
  price: number;
  /** title: the title text, color: "#RRGGBB" */
  value: string | null;
  has_thumb: boolean;
  owned: boolean;
  equipped: boolean;
}

export interface BotShop {
  dp: number;
  kinds: Partial<Record<ItemKind, string>>;
  items: ShopItem[];
}

export interface InventoryItem extends ShopItem {
  acquired_at: string | null;
}

export interface BotInventory {
  equipped: Equipped;
  items: InventoryItem[];
}

export interface LedgerEntry {
  at: string;
  amount: number;
  reason: string;
  label: string;
}

export interface DailyActivity {
  /** YYYY-MM-DD (JST) */
  date: string;
  messages: number;
  vc_seconds: number;
  xp: number;
  dp: number;
}

export interface HistoryEvent {
  at: string;
  type: 'achievement' | 'item' | 'level';
  label: string;
}

export interface BotHistory {
  ledger: LedgerEntry[];
  daily: DailyActivity[];
  events: HistoryEvent[];
}

export interface BuyResult {
  ok: true;
  message: string;
  dp: number;
  item: ShopItem;
}

export interface EquipResult {
  ok: true;
  equipped: Equipped;
}

export interface BioResult {
  ok: true;
  bio: string | null;
}

export interface DailyResult {
  ok: true;
  xp: number;
  dp: number;
  streak: number;
  level_up: { level: number } | null;
  message: string;
}

/** Why the bot could not be used. off: not configured / not identifiable · offline: unreachable, timeout, 5xx,
 *  disabled, wrong secret · not_member: not in the server · conflict: 409 (not_enough …) · error: anything else */
export type BotFailKind = 'off' | 'offline' | 'not_member' | 'conflict' | 'error';

export interface BotFail {
  ok: false;
  kind: BotFailKind;
  code: string;
  message: string;
  /** 409 already_claimed: when the daily reward can be claimed again */
  nextAt?: string | null;
}

export type BotResult<T> = { ok: true; data: T } | BotFail;

/** Messages for the bot's 409 / 400 codes (the bot's own `message` is preferred when present). */
export const CONFLICT_MESSAGES: Record<string, string> = {
  not_enough: 'FP が足りません。',
  already_owned: 'もう持っています。',
  not_owned: '持っていないアイテムです。',
  already_claimed: '今日のデイリー報酬は受け取り済みです。',
  inactive: 'このアイテムはいま販売していません。',
  bad_request: '入力を確認してください。',
  not_found: '見つかりませんでした。',
};

/** The bot's item ids are integers in JSON; the site handles them as strings. */
export const idOf = (x: unknown): string | null =>
  typeof x === 'number' && Number.isFinite(x) ? String(x) : typeof x === 'string' && x ? x : null;

/** Normalise the equipped map (missing kinds → null). */
export function toEquipped(x: unknown): Equipped {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const out = {} as Equipped;
  for (const k of ITEM_KINDS) out[k] = idOf(o[k]);
  return out;
}

/** "#RRGGBB" or null (colour values are only ever put into CSS after this check). */
export const safeHex = (x: string | null | undefined): string | null => (x && /^#[0-9a-fA-F]{6}$/.test(x) ? x : null);
