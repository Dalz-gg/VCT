// Dev-only SAMPLE data for the bot's member API (UI work / screenshots without the bot running).
// Enabled only when NODE_ENV !== 'production' AND DEV_BOT_FIXTURE is set — never in a build / on Vercel.
// Every name is made up (「サンプル」); nothing here may be published. State (FP, owned items, equipped, bio, daily)
// lives in memory for the dev server process so buy / equip / daily can be tried.
//   DEV_BOT_FIXTURE=1        → the bot answers with sample data (the dev viewer of DEV_ADMIN_BYPASS=1 is the member)
//   DEV_BOT_FIXTURE=fresh    → same, but the daily history has just started (all-zero chart, empty FP history)
//   DEV_BOT_FIXTURE=offline  → the bot is unreachable (offline notices)
import type {
  BotAchievement, BotCatalog, BotHistory, BotInventory, BotMe, BotShop, DailyActivity, EmojiStat, Equipped, HistoryEvent, ItemKind, LedgerEntry, ShopItem,
} from './types.ts';
import { allowed, apply, BJ_LIMITS, BJ_MESSAGES, extraCost, isBjAction, newDeck, newState, overall, toPublic, totals, type BjRecent, type BjState, type BjTable } from './blackjack.ts';

const MODES = ['1', 'fresh', 'offline'] as const;
export type BotFixtureMode = (typeof MODES)[number];

export const botFixtureMode = (): BotFixtureMode | null =>
  process.env.NODE_ENV !== 'production' && (MODES as readonly string[]).includes(process.env.DEV_BOT_FIXTURE || '')
    ? (process.env.DEV_BOT_FIXTURE as BotFixtureMode)
    : null;

/** Discord ID used for the dev viewer in fixture mode (same as the community fixture's dev member). */
export const FIXTURE_DISCORD_ID = '299999999999999999';
export const FIXTURE_GUILD_ID = '100000000000000001';

type Def = Omit<ShopItem, 'owned' | 'equipped'> & { colors?: [string, string]; font?: string };

const ITEMS: Def[] = [
  { id: 'bg_sample_midnight', kind: 'background', name: 'サンプル背景 ミッドナイト', description: '夜のネイビー。開発用のサンプルです。', price: 800, value: null, has_thumb: true, colors: ['#0F1923', '#23415C'] },
  { id: 'bg_sample_sunset', kind: 'background', name: 'サンプル背景 サンセット', description: '赤から紫へのグラデーション。', price: 1500, value: null, has_thumb: true, colors: ['#2B1530', '#FF4655'] },
  { id: 'bg_sample_teal', kind: 'background', name: 'サンプル背景 ターコイズ', description: '深い青緑。', price: 1200, value: null, has_thumb: true, colors: ['#082328', '#2FA7B3'] },
  { id: 'bg_sample_gold', kind: 'background', name: 'サンプル背景 ゴールド', description: '金色の光。', price: 3000, value: null, has_thumb: true, colors: ['#1E180B', '#C8952F'] },
  { id: 'bg_sample_slate', kind: 'background', name: 'サンプル背景 スレート', description: '落ち着いた灰色。', price: 600, value: null, has_thumb: true, colors: ['#1A1F24', '#4A5560'] },
  { id: 'bg_sample_violet', kind: 'background', name: 'サンプル背景 バイオレット', description: '紫の夜空。', price: 2200, value: null, has_thumb: true, colors: ['#160F2A', '#6E4BC9'] },
  { id: 'font_sample_heavy', kind: 'font', name: 'サンプルフォント 極太', description: '太くて力強い文字。', price: 600, value: null, has_thumb: true, font: "'Noto Sans JP',sans-serif;font-weight:900" },
  { id: 'font_sample_mono', kind: 'font', name: 'サンプルフォント 等幅', description: 'ターミナル風の文字。', price: 900, value: null, has_thumb: true, font: "ui-monospace,Menlo,monospace;font-weight:700" },
  { id: 'font_sample_serif', kind: 'font', name: 'サンプルフォント 明朝', description: '細めの明朝体。', price: 1200, value: null, has_thumb: true, font: "'Hiragino Mincho ProN','Yu Mincho',serif;font-weight:600" },
  { id: 'title_sample_owl', kind: 'title', name: 'サンプル称号 夜ふかし勢', description: 'カードに表示する称号。', price: 500, value: '夜ふかし勢', has_thumb: false },
  { id: 'title_sample_seer', kind: 'title', name: 'サンプル称号 予想の達人', description: 'カードに表示する称号。', price: 1000, value: '予想の達人', has_thumb: false },
  { id: 'title_sample_master', kind: 'title', name: 'サンプル称号 観戦マスター', description: 'カードに表示する称号。', price: 2500, value: '観戦マスター', has_thumb: false },
  { id: 'color_sample_red', kind: 'color', name: 'サンプル レッド', description: 'カードのアクセントの色。', price: 300, value: '#FF4655', has_thumb: false },
  { id: 'color_sample_cyan', kind: 'color', name: 'サンプル シアン', description: 'カードのアクセントの色。', price: 300, value: '#45D4E0', has_thumb: false },
  { id: 'color_sample_amber', kind: 'color', name: 'サンプル アンバー', description: 'カードのアクセントの色。', price: 300, value: '#F2B84B', has_thumb: false },
  { id: 'color_sample_mint', kind: 'color', name: 'サンプル ミント', description: 'カードのアクセントの色。', price: 500, value: '#5BD69A', has_thumb: false },
  { id: 'color_sample_violet', kind: 'color', name: 'サンプル バイオレット', description: 'カードのアクセントの色。', price: 500, value: '#A78BFA', has_thumb: false },
];

interface FixtureState {
  dp: number;
  xp: number;
  level: number;
  xpInLevel: number;
  streak: number;
  claimed: boolean;
  bio: string | null;
  owned: Map<string, string>;
  equipped: Equipped;
  ledger: LedgerEntry[];
}

const G = globalThis as typeof globalThis & { __vctBotFixture?: FixtureState };

/** deterministic pseudo-random numbers (same screenshots every run) */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const ago = (now: number, days: number, h = 0) => new Date(now - days * 86400_000 - h * 3600_000).toISOString();

function initialLedger(now: number): LedgerEntry[] {
  const out: LedgerEntry[] = [];
  const r = rng(11);
  for (let d = 0; d < 28; d++) {
    if (d !== 0) out.push({ at: ago(now, d, 2), amount: 100 + Math.min(d, 7) * 10, reason: 'daily', label: 'デイリー報酬' });
    if (d % 4 === 1) out.push({ at: ago(now, d, 8), amount: Math.round(200 + r() * 600), reason: 'prediction_win', label: '試合予想の的中(サンプルカップ)' });
    if (d % 5 === 2) out.push({ at: ago(now, d, 9), amount: -200, reason: 'prediction_bet', label: '試合予想に参加' });
    if (d === 6) out.push({ at: ago(now, d, 5), amount: -300, reason: 'shop', label: 'ショップ：サンプル シアン' });
    if (d === 9) out.push({ at: ago(now, d, 4), amount: 500, reason: 'achievement', label: '実績「おしゃべり 1000」' });
    if (d === 15) out.push({ at: ago(now, d, 6), amount: -500, reason: 'shop', label: 'ショップ：サンプル称号 夜ふかし勢' });
  }
  return out;
}

function state(now = Date.now()): FixtureState {
  if (!G.__vctBotFixture) {
    G.__vctBotFixture = {
      dp: 4820, xp: 52340, level: 23, xpInLevel: 1240, streak: 12, claimed: false, bio: 'サンプルの自己紹介です。推しはサンプルチームA。',
      owned: new Map([
        ['bg_sample_midnight', ago(now, 40)], ['font_sample_heavy', ago(now, 30)], ['title_sample_owl', ago(now, 15)],
        ['color_sample_red', ago(now, 40)], ['color_sample_cyan', ago(now, 6)],
      ]),
      equipped: { background: 'bg_sample_midnight', font: null, title: 'title_sample_owl', color: 'color_sample_red' },
      ledger: initialLedger(now),
    };
  }
  return G.__vctBotFixture;
}

const def = (id: string | null | undefined) => (id ? ITEMS.find((i) => i.id === id) || null : null);
const strip = ({ colors: _c, font: _f, ...rest }: Def) => rest;
const toItem = (d: Def, s: FixtureState): ShopItem => ({ ...strip(d), owned: s.owned.has(d.id), equipped: s.equipped[d.kind] === d.id });

// same keys as the real bot's categories (economy/achievements.py)
const CATS = [
  { key: 'chat', name: 'チャット', color: '#5DE2FF' },
  { key: 'voice', name: 'ボイス', color: '#B6FF6B' },
  { key: 'level', name: 'レベル', color: '#C77DFF' },
  { key: 'daily', name: 'デイリー', color: '#FFC94A' },
  { key: 'economy', name: 'エコノミー', color: '#2ECC71' },
  { key: 'secret', name: 'シークレット', color: '#9AA3B2' },
];

function achievements(now: number, s: FixtureState): BotAchievement[] {
  const a = (id: string, name: string, description: string, category: string, progress: number, goal: number, reward_dp: number, opts: Partial<BotAchievement> = {}): BotAchievement => {
    const unlocked = progress >= goal;
    return {
      id, name, description, category, unlocked, unlocked_at: unlocked ? ago(now, (id.length * 7) % 60) : null, progress: Math.min(progress, goal), goal,
      reward_dp, reward_xp: Math.round(reward_dp / 2), reward_title: null, secret: false, hint: null, ...opts,
    };
  };
  return [
    a('chat_1', 'はじめの一言', 'メッセージを1回送る', 'chat', 2381, 1, 50),
    a('chat_100', 'おしゃべり 100', 'メッセージを100回送る', 'chat', 2381, 100, 200),
    a('chat_1000', 'おしゃべり 1000', 'メッセージを1000回送る', 'chat', 2381, 1000, 500),
    a('chat_5000', 'おしゃべり 5000', 'メッセージを5000回送る', 'chat', 2381, 5000, 1500, { reward_title: '語り部' }),
    a('vc_1h', 'ボイス 1時間', 'ボイスに合計1時間いる', 'voice', 52, 1, 100),
    a('vc_10h', 'ボイス 10時間', 'ボイスに合計10時間いる', 'voice', 52, 10, 300),
    a('vc_100h', 'ボイス 100時間', 'ボイスに合計100時間いる', 'voice', 52, 100, 1500),
    a('pred_1', 'はじめての予想', '試合予想に1回参加する', 'economy', 48, 1, 50),
    a('pred_hit5', '5連続的中', '試合予想を5回続けて当てる', 'economy', 7, 5, 800),
    a('pred_100', '予想 100回', '試合予想に100回参加する', 'economy', 48, 100, 1000),
    a('lv_10', 'レベル 10', 'レベル10になる', 'level', s.level, 10, 300),
    a('lv_30', 'レベル 30', 'レベル30になる', 'level', s.level, 30, 1500),
    a('daily_7', '7日連続', 'デイリー報酬を7日続けて受け取る', 'daily', s.streak, 7, 300),
    a('daily_30', '30日連続', 'デイリー報酬を30日続けて受け取る', 'daily', s.streak, 30, 1200, { reward_title: '皆勤賞' }),
    a('shop_1', 'はじめての買い物', 'ショップで1回買う', 'economy', s.owned.size, 1, 100),
    a('shop_10', 'コレクター', 'ショップのアイテムを10個集める', 'economy', s.owned.size, 10, 1000),
    a('secret_night', '夜ふかし', '深夜3時にメッセージを送る', 'secret', 1, 1, 300, { secret: true }),
    a('secret_x', '？？？', '試合のある日に、なにかが起きるかも', 'secret', 0, 1, 500, { secret: true, hint: '試合のある日に、なにかが起きるかも' }),
  ];
}

export function fixtureMe(now = Date.now()): BotMe {
  const s = state(now);
  const t = def(s.equipped.title);
  const next = new Date(Math.ceil((now + 9 * 3600_000) / 86400_000) * 86400_000 - 9 * 3600_000).toISOString();
  return {
    guild: { id: FIXTURE_GUILD_ID, name: 'サンプルサーバー', icon: null },
    member: {
      discord_id: FIXTURE_DISCORD_ID, name: 'サンプル 開発者', avatar: null,
      level: s.level, xp: s.xp, xp_in_level: s.xpInLevel, xp_needed: 3895, dp: s.dp,
      messages: 2381, reactions: 640, vc_seconds: 187_200, daily_streak: s.streak, daily_claimed_today: s.claimed,
      daily_next_at: s.claimed ? next : null, title: t?.value || null, bio: s.bio, equipped: { ...s.equipped }, joined_at: ago(now, 210),
    },
    achievements: achievements(now, s),
    categories: CATS,
    predictions: { total: 48, correct: 31, current_streak: 3, best_streak: 7, profit: 1250, rank_accuracy: 4 },
    active_picks: [
      { id: 'pick_sample_1', title: 'サンプルカップ 決勝 サンプルチームA vs サンプルチームB', choice_name: 'サンプルチームA', bet: 300, closes_at: new Date(now + 26 * 3600_000).toISOString() },
      { id: 'pick_sample_2', title: 'サンプルリーグ 第3週 サンプルチームC vs サンプルチームD', choice_name: 'サンプルチームD', bet: 150, closes_at: new Date(now + 3 * 86400_000).toISOString() },
    ],
  };
}

/** GET /achievements: the same list without progress (secret ones hidden) */
export function fixtureCatalog(): BotCatalog {
  const list = achievements(Date.now(), state());
  return {
    categories: CATS,
    achievements: list.map((a) => ({
      id: a.id, name: a.secret ? '？？？' : a.name, description: a.secret ? a.hint || '条件はひみつ' : a.description, category: a.category, secret: a.secret,
    })),
  };
}

export function fixtureShop(): BotShop {
  const s = state();
  return { dp: s.dp, kinds: { background: '背景', font: 'フォント', title: '称号', color: 'テーマカラー' }, items: ITEMS.map((d) => toItem(d, s)) };
}

export function fixtureInventory(): BotInventory {
  const s = state();
  return { equipped: { ...s.equipped }, items: ITEMS.filter((d) => s.owned.has(d.id)).map((d) => ({ ...toItem(d, s), acquired_at: s.owned.get(d.id) || null })) };
}

export function fixtureHistory(now = Date.now()): BotHistory {
  const s = state(now);
  const r = rng(23);
  const daily: DailyActivity[] = [];
  for (let d = 29; d >= 0; d--) {
    const day = new Date(now + 9 * 3600_000 - d * 86400_000).toISOString().slice(0, 10);
    const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
    const quiet = r() < 0.12;
    const messages = quiet ? 0 : Math.round((weekend ? 60 : 30) * (0.4 + r()));
    const vc = quiet ? 0 : r() < 0.55 ? Math.round((weekend ? 9000 : 3600) * (0.3 + r())) : 0;
    daily.push({ date: day, messages, vc_seconds: vc, xp: messages * 6 + Math.round(vc / 60) * 2, dp: messages * 2 + Math.round(vc / 600) * 5 });
  }
  // emoji: standard emoji only (no real server emoji IDs in fixtures)
  const EMO = ['😂', '👍', '🔥', '😭', '🙏', '👀', '💯', '🎉', '❤️', '🤔'];
  const top: EmojiStat[] = EMO.map((char, i) => {
    const trend = daily.map((d) => (d.messages ? Math.max(0, Math.round((d.messages / 8) * (1 / (i + 1)) * (0.5 + r()))) : 0));
    const count = trend.reduce((a, b) => a + b, 0);
    const reactions = Math.round(count * (i % 3 === 1 ? 0.6 : 0.3));
    return { key: char, kind: 'unicode' as const, name: '', char, url: null, count, messages: count - reactions, reactions, trend };
  }).sort((a, b) => b.count - a.count);
  daily.forEach((d, i) => { d.emojis = top.reduce((a, e) => a + e.trend[i], 0); });
  const emojis = {
    total: top.reduce((a, e) => a + e.count, 0), messages: top.reduce((a, e) => a + e.messages, 0),
    reactions: top.reduce((a, e) => a + e.reactions, 0), kinds: top.length, top,
  };
  const events: HistoryEvent[] = [
    { at: ago(now, 1, 3), type: 'level', label: 'レベル 23 になった' },
    { at: ago(now, 6, 5), type: 'item', label: 'サンプル シアン を買った' },
    { at: ago(now, 9, 4), type: 'achievement', label: '実績「おしゃべり 1000」を解除' },
    { at: ago(now, 15, 6), type: 'item', label: 'サンプル称号 夜ふかし勢 を買った' },
    { at: ago(now, 18, 2), type: 'level', label: 'レベル 22 になった' },
    { at: ago(now, 24, 7), type: 'achievement', label: '実績「5連続的中」を解除' },
  ];
  if (botFixtureMode() === 'fresh') {
    return { ledger: [], daily: daily.map((d) => ({ ...d, messages: 0, vc_seconds: 0, xp: 0, dp: 0, emojis: 0 })), emojis: { total: 0, messages: 0, reactions: 0, kinds: 0, top: [] }, events: [] };
  }
  return { ledger: [...s.ledger].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100), daily, emojis, events };
}

export type FixtureMutation =
  | { ok: true; data: unknown }
  | { ok: false; code: string; message: string };

export function fixtureBuy(itemId: string): FixtureMutation {
  const s = state();
  const d = def(itemId);
  if (!d) return { ok: false, code: 'not_found', message: 'アイテムが見つかりません。' };
  if (s.owned.has(d.id)) return { ok: false, code: 'already_owned', message: 'もう持っています。' };
  if (s.dp < d.price) return { ok: false, code: 'not_enough', message: `FP が足りません(あと ${(d.price - s.dp).toLocaleString('ja-JP')} FP)。` };
  s.dp -= d.price;
  s.owned.set(d.id, new Date().toISOString());
  s.ledger.unshift({ at: new Date().toISOString(), amount: -d.price, reason: 'shop', label: `ショップ：${d.name}` });
  return { ok: true, data: { ok: true, message: `${d.name} を買いました。`, dp: s.dp, item: toItem(d, s) } };
}

export function fixtureEquip(kind: ItemKind, itemId: string | null): FixtureMutation {
  const s = state();
  if (itemId) {
    const d = def(itemId);
    if (!d || d.kind !== kind) return { ok: false, code: 'bad_request', message: '種類が合いません。' };
    if (!s.owned.has(d.id)) return { ok: false, code: 'not_owned', message: '持っていないアイテムです。' };
  }
  s.equipped[kind] = itemId;
  return { ok: true, data: { ok: true, equipped: { ...s.equipped } } };
}

export function fixtureBio(bio: string | null): FixtureMutation {
  const s = state();
  s.bio = bio;
  return { ok: true, data: { ok: true, bio } };
}

export function fixtureDaily(): FixtureMutation {
  const s = state();
  if (s.claimed) return { ok: false, code: 'already_claimed', message: '今日のデイリー報酬は受け取り済みです。' };
  s.claimed = true;
  s.streak += 1;
  const dp = 100 + Math.min(s.streak, 7) * 10;
  const xp = 150;
  s.dp += dp;
  s.xp += xp;
  s.xpInLevel += xp;
  s.ledger.unshift({ at: new Date().toISOString(), amount: dp, reason: 'daily', label: 'デイリー報酬' });
  return { ok: true, data: { ok: true, xp, dp, streak: s.streak, level_up: null, message: `デイリー報酬：${xp} XP と ${dp} FP を受け取りました。` } };
}

// ---------- blackjack (same rules as the bot; DEV_BJ_SEED=<n> deals the same shoe order every run) ----------
interface BjFixture { game: { id: string; bet: number; createdAt: string; s: BjState } | null; recent: BjRecent[]; dealt: number }
const B = globalThis as typeof globalThis & { __vctBjFixture?: BjFixture };
const bj = () => (B.__vctBjFixture ??= { game: null, recent: [], dealt: 0 });

function bjTable(): BjTable {
  const s = state();
  const b = bj();
  const g = b.game ? toPublic(b.game.id, b.game.bet, b.game.createdAt, b.game.s, s.dp) : null;
  const games = b.recent.length;
  return {
    game: g, balance: s.dp, limits: BJ_LIMITS,
    summary: {
      games, wins: b.recent.filter((r) => r.net > 0).length, net: b.recent.reduce((a, r) => a + r.net, 0),
      best: Math.max(0, ...b.recent.map((r) => r.net)), recent: b.recent.slice(0, 10),
    },
  };
}

/** pays out the finished game, files it under the recent results and returns the table showing it */
function bjSettle(): BjTable {
  const s = state();
  const b = bj();
  const g = b.game!;
  const t = totals(g.s);
  if (t.payout) {
    s.dp += t.payout;
    s.ledger.unshift({ at: new Date().toISOString(), amount: t.payout, reason: 'blackjack_payout', label: 'ブラックジャックの払い戻し' });
  }
  b.recent.unshift({ id: g.id, bet_total: t.bet, net: t.payout - t.bet, result: overall(g.s.hands.map((h) => h.result)), at: new Date().toISOString() });
  b.game = null;
  return { ...bjTable(), game: toPublic(g.id, g.bet, g.createdAt, g.s, s.dp) };
}

export function fixtureBlackjack(): BjTable {
  return bjTable();
}

export function fixtureBjStart(bet: number): FixtureMutation {
  const s = state();
  const b = bj();
  if (!Number.isInteger(bet) || bet < BJ_LIMITS.min || bet > BJ_LIMITS.max) return { ok: false, code: 'bad_bet', message: BJ_MESSAGES.bad_bet };
  if (b.game) return { ok: false, code: 'game_in_progress', message: BJ_MESSAGES.game_in_progress };
  if (s.dp < bet) return { ok: false, code: 'insufficient_fp', message: BJ_MESSAGES.insufficient_fp };
  const seed = Number(process.env.DEV_BJ_SEED);
  const deck = Number.isFinite(seed) && process.env.DEV_BJ_SEED ? newDeck(rng(seed + b.dealt)) : newDeck();
  b.dealt++;
  const id = Array.from({ length: 16 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  s.dp -= bet;
  s.ledger.unshift({ at: new Date().toISOString(), amount: -bet, reason: 'blackjack_bet', label: 'ブラックジャックにベット' });
  b.game = { id, bet, createdAt: new Date().toISOString(), s: newState(bet, deck) };
  return { ok: true, data: b.game.s.finished ? bjSettle() : bjTable() };
}

export function fixtureBjAction(gameId: string, action: string): FixtureMutation {
  const s = state();
  const b = bj();
  if (!isBjAction(action)) return { ok: false, code: 'bad_action', message: BJ_MESSAGES.bad_action };
  if (!b.game || b.game.id !== gameId) return { ok: false, code: 'no_game', message: BJ_MESSAGES.no_game };
  const g = b.game;
  if (!allowed(g.s, s.dp).includes(action)) {
    const short = (action === 'double' || action === 'split') && extraCost(g.s, action) > s.dp;
    return { ok: false, code: short ? 'insufficient_fp' : 'bad_action', message: BJ_MESSAGES[short ? 'insufficient_fp' : 'bad_action'] };
  }
  const cost = extraCost(g.s, action);
  if (cost) {
    s.dp -= cost;
    s.ledger.unshift({ at: new Date().toISOString(), amount: -cost, reason: 'blackjack_bet', label: 'ブラックジャックにベット' });
  }
  apply(g.s, action);
  return { ok: true, data: g.s.finished ? bjSettle() : bjTable() };
}

// ---------- placeholder images (SVG; the real bot sends PNG) ----------

const esc = (x: string) => x.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function fixtureCardSvg(tryKind?: ItemKind | null, tryItem?: string | null): string {
  const s = state();
  const me = fixtureMe();
  const eq: Equipped = { ...s.equipped };
  if (tryKind && tryItem && def(tryItem)?.kind === tryKind) eq[tryKind] = tryItem;
  const bg = def(eq.background)?.colors || ['#141B22', '#2A333D'];
  const accent = def(eq.color)?.value || '#ECE8E1';
  const font = def(eq.font)?.font || "'Noto Sans JP',sans-serif;font-weight:700";
  const title = def(eq.title)?.value || null;
  const m = me.member;
  const p = Math.max(0, Math.min(1, m.xp_in_level / m.xp_needed));
  const trying = tryKind && tryItem ? `<text x="1140" y="80" text-anchor="end" font-size="22" fill="#fff" fill-opacity=".85" style="font-family:'Noto Sans JP',sans-serif;font-weight:700">試着中</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 1200 640">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs>
<rect width="1200" height="640" fill="url(#g)"/>
<rect x="0" y="0" width="12" height="640" fill="${accent}"/>
<text x="600" y="400" text-anchor="middle" font-size="200" fill="#fff" fill-opacity=".06" style="font-family:Impact,'Arial Narrow',sans-serif;letter-spacing:12px">SAMPLE</text>
<rect x="60" y="60" width="150" height="150" fill="#0F1923" stroke="${accent}" stroke-width="4"/>
<text x="135" y="160" text-anchor="middle" font-size="72" fill="${accent}" style="font-family:'Noto Sans JP',sans-serif;font-weight:900">サ</text>
<text x="240" y="118" font-size="54" fill="#fff" style="font-family:${font}">${esc(m.name)}</text>
${title ? `<rect x="240" y="140" width="${40 + title.length * 26}" height="44" fill="${accent}" fill-opacity=".18" stroke="${accent}" stroke-width="2"/><text x="260" y="171" font-size="24" fill="#fff" style="font-family:${font}">${esc(title)}</text>` : ''}
${trying}
<line x1="60" y1="250" x2="1140" y2="250" stroke="#fff" stroke-opacity=".25" stroke-width="2"/>
<text x="60" y="380" font-size="40" fill="${accent}" style="font-family:Impact,'Arial Narrow',sans-serif">LV</text>
<text x="120" y="380" font-size="120" fill="#fff" style="font-family:Impact,'Arial Narrow',sans-serif">${m.level}</text>
<text x="420" y="320" font-size="24" fill="#fff" fill-opacity=".7" style="font-family:'Noto Sans JP',sans-serif">FP</text>
<text x="420" y="372" font-size="52" fill="#fff" style="font-family:Impact,'Arial Narrow',sans-serif">${m.dp.toLocaleString('en-US')}</text>
<text x="720" y="320" font-size="24" fill="#fff" fill-opacity=".7" style="font-family:'Noto Sans JP',sans-serif">デイリー連続</text>
<text x="720" y="372" font-size="52" fill="#fff" style="font-family:Impact,'Arial Narrow',sans-serif">${m.daily_streak}</text>
<rect x="60" y="420" width="1080" height="18" fill="#fff" fill-opacity=".14"/>
<rect x="60" y="420" width="${Math.round(1080 * p)}" height="18" fill="${accent}"/>
<text x="60" y="520" font-size="28" fill="#fff" fill-opacity=".9" style="font-family:${font}">${esc(m.bio || '')}</text>
<text x="60" y="600" font-size="20" fill="#fff" fill-opacity=".5" style="font-family:'Noto Sans JP',sans-serif">DEV_BOT_FIXTURE：開発用のサンプル画像です</text>
</svg>`;
}

/** another member's card (public profile) — plain sample art with their synced numbers */
export function fixtureMemberCardSvg(m: { name: string; title: string | null; level: number; dp: number; daily_streak: number; xp_in_level: number; xp_needed: number }): string {
  const p = m.xp_needed > 0 ? Math.max(0, Math.min(1, m.xp_in_level / m.xp_needed)) : 0;
  const jp = "font-family:'Noto Sans JP',sans-serif;font-weight:700";
  const disp = "font-family:Impact,'Arial Narrow',sans-serif";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 1200 640">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#141B22"/><stop offset="1" stop-color="#2A333D"/></linearGradient></defs>
<rect width="1200" height="640" fill="url(#g)"/>
<rect x="0" y="0" width="12" height="640" fill="#ECE8E1"/>
<text x="600" y="400" text-anchor="middle" font-size="200" fill="#fff" fill-opacity=".06" style="${disp};letter-spacing:12px">SAMPLE</text>
<rect x="60" y="60" width="150" height="150" fill="#0F1923" stroke="#ECE8E1" stroke-width="4"/>
<text x="135" y="160" text-anchor="middle" font-size="72" fill="#ECE8E1" style="${jp}">${esc([...m.name.replace(/^サンプル\s*/, '')][0] || '?')}</text>
<text x="240" y="118" font-size="54" fill="#fff" style="${jp}">${esc(m.name)}</text>
${m.title ? `<rect x="240" y="140" width="${40 + m.title.length * 26}" height="44" fill="#ECE8E1" fill-opacity=".18" stroke="#ECE8E1" stroke-width="2"/><text x="260" y="171" font-size="24" fill="#fff" style="${jp}">${esc(m.title)}</text>` : ''}
<line x1="60" y1="250" x2="1140" y2="250" stroke="#fff" stroke-opacity=".25" stroke-width="2"/>
<text x="60" y="380" font-size="40" fill="#ECE8E1" style="${disp}">LV</text>
<text x="120" y="380" font-size="120" fill="#fff" style="${disp}">${m.level}</text>
<text x="420" y="320" font-size="24" fill="#fff" fill-opacity=".7" style="${jp}">FP</text>
<text x="420" y="372" font-size="52" fill="#fff" style="${disp}">${m.dp.toLocaleString('en-US')}</text>
<text x="720" y="320" font-size="24" fill="#fff" fill-opacity=".7" style="${jp}">デイリー連続</text>
<text x="720" y="372" font-size="52" fill="#fff" style="${disp}">${m.daily_streak}</text>
<rect x="60" y="420" width="1080" height="18" fill="#fff" fill-opacity=".14"/>
<rect x="60" y="420" width="${Math.round(1080 * p)}" height="18" fill="#ECE8E1"/>
<text x="60" y="600" font-size="20" fill="#fff" fill-opacity=".5" style="${jp}">DEV_BOT_FIXTURE：開発用のサンプル画像です</text>
</svg>`;
}

export function fixtureThumbSvg(itemId: string): string | null {
  const d = def(itemId);
  if (!d || !d.has_thumb) return null;
  if (d.kind === 'background' && d.colors) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="256" viewBox="0 0 480 256"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${d.colors[0]}"/><stop offset="1" stop-color="${d.colors[1]}"/></linearGradient></defs><rect width="480" height="256" fill="url(#g)"/><text x="240" y="150" text-anchor="middle" font-size="56" fill="#fff" fill-opacity=".1" style="font-family:Impact,sans-serif">SAMPLE</text></svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="256" viewBox="0 0 480 256"><rect width="480" height="256" fill="#1F2731"/><text x="240" y="150" text-anchor="middle" font-size="64" fill="#ECE8E1" style="font-family:${d.font}">Aa あア字</text></svg>`;
}
