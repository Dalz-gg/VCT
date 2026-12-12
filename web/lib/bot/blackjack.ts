// FP blackjack: the shapes the bot's /games/blackjack API returns, small card helpers for the table UI, and a copy of
// the bot's rules (economy/blackjack.py) used only by the dev fixture (DEV_BOT_FIXTURE). The bot is the source of truth
// in production — the site never decides a hand. Pure: safe for client components and tests.

export const BJ_ACTIONS = ['hit', 'stand', 'double', 'split'] as const;
export type BjAction = (typeof BJ_ACTIONS)[number];
export const isBjAction = (x: unknown): x is BjAction => typeof x === 'string' && (BJ_ACTIONS as readonly string[]).includes(x);
export const isBjGameId = (x: unknown): x is string => typeof x === 'string' && /^[0-9a-f]{16}$/.test(x);

export type BjResult = 'win' | 'lose' | 'push' | 'blackjack';
export type BjHandStatus = 'bust' | 'blackjack' | 'playing' | 'done' | 'waiting';

export interface BjHand {
  cards: string[];
  score: number;
  soft: boolean;
  bet: number;
  doubled: boolean;
  status: BjHandStatus;
  result: BjResult | null;
  payout: number | null;
}

export interface BjGame {
  id: string;
  status: 'playing' | 'finished';
  bet: number;
  /** the hole card is null until the game is over */
  dealer: { cards: (string | null)[]; score: number; soft: boolean; blackjack: boolean };
  hands: BjHand[];
  active: number | null;
  actions: BjAction[];
  result: { bet_total: number; payout: number; net: number } | null;
  created_at: string;
}

export interface BjRecent {
  id: string;
  bet_total: number;
  net: number;
  result: BjResult;
  at: string;
}

export interface BjSummary {
  games: number;
  wins: number;
  net: number;
  best: number;
  recent: BjRecent[];
}

export interface BjTable {
  game: BjGame | null;
  balance: number;
  limits: { min: number; max: number };
  summary: BjSummary;
}

export const BJ_LIMITS = { min: 10, max: 1000 };
export const BJ_CHIPS = [10, 50, 100, 500, 1000] as const;

export const BJ_RESULT_LABEL: Record<BjResult, string> = { win: '勝ち', lose: '負け', push: '引き分け', blackjack: 'ブラックジャック' };

export const BJ_MESSAGES: Record<string, string> = {
  bad_bet: `ベットは ${BJ_LIMITS.min.toLocaleString('ja-JP')}〜${BJ_LIMITS.max.toLocaleString('ja-JP')} FP です。`,
  game_in_progress: '進行中のゲームがあります。',
  insufficient_fp: 'FP が足りません。',
  bad_action: 'いまはその操作はできません。',
  no_game: 'このゲームはもう終わっています。',
};

// ---------- cards ----------
const SUITS = ['s', 'h', 'd', 'c'] as const;
export type Suit = (typeof SUITS)[number];
const SUIT_CHAR: Record<Suit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const FACE: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' };

export const isCard = (x: unknown): x is string => typeof x === 'string' && /^[shdc](?:[1-9]|1[0-3])$/.test(x);
export const rank = (card: string) => Number(card.slice(1));

/** display parts of a card code ("h12" → Q ♥, red) */
export function cardFace(card: string): { suit: Suit; label: string; pip: string; red: boolean; name: string } {
  const suit = card[0] as Suit;
  const r = rank(card);
  const label = FACE[r] || String(r);
  const suitJp = { s: 'スペード', h: 'ハート', d: 'ダイヤ', c: 'クラブ' }[suit];
  return { suit, label, pip: SUIT_CHAR[suit], red: suit === 'h' || suit === 'd', name: `${suitJp}の${label}` };
}

export function score(cards: string[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    const r = rank(c);
    total += Math.min(r, 10);
    if (r === 1) aces++;
  }
  const soft = aces > 0 && total + 10 <= 21;
  return { total: soft ? total + 10 : total, soft };
}

export const isBlackjack = (cards: string[]) => cards.length === 2 && score(cards).total === 21;

// ---------- rules (dev fixture only; mirrors economy/blackjack.py) ----------
interface EHand { cards: string[]; bet: number; doubled: boolean; done: boolean; splitAces: boolean; result?: BjResult; payout?: number }
export interface BjState { deck: string[]; dealer: string[]; hands: EHand[]; idx: number; split: boolean; finished: boolean }

export function newDeck(random: () => number = Math.random): string[] {
  const d: string[] = [];
  for (const s of SUITS) for (let r = 1; r <= 13; r++) d.push(`${s}${r}`);
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

/** deals you, dealer, you, dealer from the END of the deck (the bot's order) */
export function newState(bet: number, deck: string[] = newDeck()): BjState {
  const dk = [...deck];
  const p1 = dk.pop()!, d1 = dk.pop()!, p2 = dk.pop()!, d2 = dk.pop()!;
  const s: BjState = { deck: dk, dealer: [d1, d2], hands: [{ cards: [p1, p2], bet, doubled: false, done: false, splitAces: false }], idx: 0, split: false, finished: false };
  if (isBlackjack(s.hands[0].cards) || isBlackjack(s.dealer)) {
    s.hands[0].done = true;
    finish(s);
  }
  return s;
}

const cur = (s: BjState) => (s.finished ? null : s.hands[s.idx]);

export function allowed(s: BjState, balance: number): BjAction[] {
  const h = cur(s);
  if (!h || h.done) return [];
  const out: BjAction[] = ['hit', 'stand'];
  const two = h.cards.length === 2;
  if (two && !h.splitAces && balance >= h.bet) out.push('double');
  if (two && !s.split && rank(h.cards[0]) === rank(h.cards[1]) && balance >= h.bet) out.push('split');
  return out;
}

export const extraCost = (s: BjState, a: BjAction) => {
  const h = cur(s);
  return h && (a === 'double' || a === 'split') ? h.bet : 0;
};

export function apply(s: BjState, a: BjAction): BjState {
  const h = cur(s)!;
  if (a === 'hit') {
    h.cards.push(s.deck.pop()!);
    if (score(h.cards).total >= 21) h.done = true;
  } else if (a === 'stand') {
    h.done = true;
  } else if (a === 'double') {
    h.bet *= 2;
    h.doubled = true;
    h.cards.push(s.deck.pop()!);
    h.done = true;
  } else {
    const [x, y] = h.cards;
    const aces = rank(x) === 1;
    s.hands = [x, y].map((c) => ({ cards: [c, s.deck.pop()!], bet: h.bet, doubled: false, done: aces, splitAces: aces }));
    s.split = true;
    for (const n of s.hands) if (score(n.cards).total === 21) n.done = true;
  }
  while (s.idx < s.hands.length && s.hands[s.idx].done) s.idx++;
  if (s.idx >= s.hands.length) {
    s.idx = s.hands.length - 1;
    finish(s);
  }
  return s;
}

function finish(s: BjState) {
  s.finished = true;
  const natural = !s.split && isBlackjack(s.hands[0].cards);
  const dealerBj = isBlackjack(s.dealer);
  const live = s.hands.some((h) => score(h.cards).total <= 21);
  if (live && !natural && !dealerBj) while (score(s.dealer).total < 17) s.dealer.push(s.deck.pop()!);
  const d = score(s.dealer).total;
  for (const h of s.hands) {
    const p = score(h.cards).total;
    if (p > 21) [h.result, h.payout] = ['lose', 0];
    else if (dealerBj) [h.result, h.payout] = natural ? ['push', h.bet] : ['lose', 0];
    else if (natural) [h.result, h.payout] = ['blackjack', h.bet + Math.floor((h.bet * 3) / 2)];
    else if (d > 21 || p > d) [h.result, h.payout] = ['win', h.bet * 2];
    else if (p === d) [h.result, h.payout] = ['push', h.bet];
    else [h.result, h.payout] = ['lose', 0];
  }
}

export const totals = (s: BjState) => ({ bet: s.hands.reduce((a, h) => a + h.bet, 0), payout: s.hands.reduce((a, h) => a + (h.payout || 0), 0) });

function handStatus(s: BjState, i: number): BjHandStatus {
  const h = s.hands[i];
  const t = score(h.cards).total;
  if (t > 21) return 'bust';
  if (!s.split && isBlackjack(h.cards)) return 'blackjack';
  if (!s.finished && i === s.idx && !h.done) return 'playing';
  return h.done || s.finished ? 'done' : 'waiting';
}

/** the API shape (hole card hidden while playing, no deck) */
export function toPublic(id: string, bet: number, createdAt: string, s: BjState, balance: number): BjGame {
  const dealer = s.finished ? [...s.dealer] : [s.dealer[0], null];
  const ds = score(dealer.filter((c): c is string => !!c));
  const t = totals(s);
  return {
    id, status: s.finished ? 'finished' : 'playing', bet,
    dealer: { cards: dealer, score: ds.total, soft: ds.soft && ds.total < 21, blackjack: s.finished && isBlackjack(s.dealer) },
    hands: s.hands.map((h, i) => {
      const sc = score(h.cards);
      return { cards: [...h.cards], score: sc.total, soft: sc.soft && sc.total < 21, bet: h.bet, doubled: h.doubled, status: handStatus(s, i), result: h.result ?? null, payout: h.payout ?? null };
    }),
    active: s.finished ? null : s.idx,
    actions: s.finished ? [] : allowed(s, balance),
    result: s.finished ? { bet_total: t.bet, payout: t.payout, net: t.payout - t.bet } : null,
    created_at: createdAt,
  };
}

/** overall result of a (possibly split) game */
export function overall(results: (BjResult | null | undefined)[]): BjResult {
  if (results.length === 1) return results[0] || 'lose';
  const win = results.filter((r) => r === 'win' || r === 'blackjack').length;
  const lose = results.filter((r) => r === 'lose').length;
  return win > lose ? 'win' : lose > win ? 'lose' : 'push';
}

// ---------- normalising the bot's reply (trusted, but a missing field must not crash the table) ----------
const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const RESULTS = ['win', 'lose', 'push', 'blackjack'];
const res = (x: unknown): BjResult | null => (typeof x === 'string' && RESULTS.includes(x) ? (x as BjResult) : null);
const STATUSES = ['bust', 'blackjack', 'playing', 'done', 'waiting'];

export function normGame(x: unknown): BjGame | null {
  if (!x || typeof x !== 'object') return null;
  const g = x as Partial<BjGame>;
  if (!isBjGameId(g.id) || !g.dealer || !Array.isArray(g.hands) || !g.hands.length) return null;
  const hands: BjHand[] = g.hands.map((h) => ({
    cards: Array.isArray(h?.cards) ? h.cards.filter(isCard) : [], score: n(h?.score), soft: !!h?.soft, bet: n(h?.bet), doubled: !!h?.doubled,
    status: (STATUSES.includes(h?.status as string) ? h.status : 'waiting') as BjHandStatus, result: res(h?.result), payout: h?.payout == null ? null : n(h.payout),
  }));
  const finished = g.status === 'finished';
  const r = g.result;
  return {
    id: g.id, status: finished ? 'finished' : 'playing', bet: n(g.bet),
    dealer: {
      cards: Array.isArray(g.dealer.cards) ? g.dealer.cards.map((c) => (isCard(c) ? c : null)) : [], score: n(g.dealer.score), soft: !!g.dealer.soft, blackjack: !!g.dealer.blackjack,
    },
    hands,
    active: finished || typeof g.active !== 'number' ? null : Math.max(0, Math.min(hands.length - 1, g.active)),
    actions: Array.isArray(g.actions) ? g.actions.filter(isBjAction) : [],
    result: finished && r ? { bet_total: n(r.bet_total), payout: n(r.payout), net: n(r.net) } : null,
    created_at: typeof g.created_at === 'string' ? g.created_at : '',
  };
}

export function normTable(x: unknown): BjTable {
  const d = (x && typeof x === 'object' ? x : {}) as Partial<BjTable>;
  const s = (d.summary || {}) as Partial<BjSummary>;
  const lim = d.limits && n(d.limits.min) > 0 && n(d.limits.max) >= n(d.limits.min) ? { min: n(d.limits.min), max: n(d.limits.max) } : BJ_LIMITS;
  return {
    game: normGame(d.game), balance: n(d.balance), limits: lim,
    summary: {
      games: n(s.games), wins: n(s.wins), net: n(s.net), best: n(s.best),
      recent: (Array.isArray(s.recent) ? s.recent : []).filter((r) => r && typeof r.id === 'string').map((r) => ({ id: r.id, bet_total: n(r.bet_total), net: n(r.net), result: res(r.result) || 'lose', at: typeof r.at === 'string' ? r.at : '' })),
    },
  };
}

// ---------- dealing animation plan (which cards fly in, when the hole card turns, when the table settles) ----------
export const BJ_TIMING = { step: 170, fly: 420, flip: 460, dealerStep: 560 };
export const pKey = (h: number, i: number, card: string) => `p${h}-${i}-${card}`;
/** the first two dealer cards keep their key so the hole card turns over in place */
export const dKey = (i: number, card: string | null) => (i < 2 ? `d-${i}` : `d-${i}-${card}`);

export interface DealPlan {
  /** card key → animation delay (ms); keys not listed are already on the table */
  delays: Record<string, number>;
  /** when the hole card turns over (ms), null = it does not turn in this update */
  flipAt: number | null;
  /** when every card has landed (ms) */
  settleAt: number;
}

export function planDeal(prev: BjGame | null, next: BjGame, t: typeof BJ_TIMING = BJ_TIMING): DealPlan {
  const fresh = !prev || prev.id !== next.id;
  const delays: Record<string, number> = {};
  let end = 0;
  const seen = new Set<string>();
  if (!fresh) {
    prev!.hands.forEach((h, hi) => h.cards.forEach((c, i) => seen.add(pKey(hi, i, c))));
    prev!.dealer.cards.forEach((c, i) => seen.add(dKey(i, c)));
  }
  if (fresh) {
    const first = [pKey(0, 0, next.hands[0].cards[0]), dKey(0, null), pKey(0, 1, next.hands[0].cards[1]), dKey(1, null)];
    first.forEach((k, i) => (delays[k] = i * t.step));
    seen.add(dKey(0, null)).add(dKey(1, null));
    end = 3 * t.step + t.fly;
  }
  let k = 0;
  next.hands.forEach((h, hi) => h.cards.forEach((c, i) => {
    const key = pKey(hi, i, c);
    if (key in delays || seen.has(key)) return;
    delays[key] = (fresh ? end : 0) + k++ * t.step;
  }));
  if (k) end = Math.max(end, Math.max(...Object.values(delays)) + t.fly);
  let flipAt: number | null = null;
  const hole = next.dealer.cards[1];
  if (hole && (fresh || !prev!.dealer.cards[1])) {
    flipAt = end + 120;
    end = flipAt + t.flip;
  }
  let j = 0;
  next.dealer.cards.forEach((c, i) => {
    const key = dKey(i, c);
    if (i < 2 || seen.has(key)) return;
    delays[key] = end + 80 + j++ * t.dealerStep;
  });
  if (j) end = end + 80 + (j - 1) * t.dealerStep + t.fly;
  return { delays, flipAt, settleAt: end + (next.status === 'finished' ? 160 : 0) };
}
