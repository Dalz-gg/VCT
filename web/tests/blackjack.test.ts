// FP blackjack: the site's copy of the bot's rules (dev fixture), the reply normaliser, and the dealing animation plan.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  allowed, apply, cardFace, dKey, isBjGameId, newState, normTable, pKey, planDeal, score, toPublic, totals, BJ_TIMING,
} from '../lib/bot/blackjack.ts';

/** cards in the order they are drawn → a deck for newState (which draws from the end) */
const deck = (...cards: string[]) => [...cards].reverse();
const pub = (s: ReturnType<typeof newState>, id = '0123456789abcdef', bal = 1000) => toPublic(id, s.hands[0].bet, 't', s, bal);

test('blackjack: score handles soft aces', () => {
  assert.deepEqual(score(['s1', 'h13']), { total: 21, soft: true });
  assert.deepEqual(score(['s1', 'h1', 'd9']), { total: 21, soft: true });
  assert.deepEqual(score(['s1', 'h9', 'd5']), { total: 15, soft: false });
  assert.equal(cardFace('h12').label, 'Q');
  assert.equal(cardFace('h12').red, true);
  assert.equal(cardFace('s1').name, 'スペードのA');
});

test('blackjack: same payouts as the bot (3:2, dealer natural, double, split)', () => {
  let s = newState(100, deck('s1', 'h6', 's13', 'h10'));
  assert.equal(s.finished, true);
  assert.deepEqual(totals(s), { bet: 100, payout: 250 });
  s = newState(100, deck('s9', 'h1', 's8', 'h13'));
  assert.equal(s.hands[0].result, 'lose');
  s = newState(100, deck('s5', 'h10', 's6', 'h7', 'd10'));
  assert.deepEqual(allowed(s, 100), ['hit', 'stand', 'double']);
  apply(s, 'double');
  assert.deepEqual(totals(s), { bet: 200, payout: 400 });
  s = newState(50, deck('s8', 'h10', 'd8', 'h7', 'c1', 's3', 'd10'));
  apply(s, 'split');
  apply(s, 'stand');
  apply(s, 'hit');
  assert.deepEqual(s.hands.map((h) => h.result), ['win', 'win']);
  s = newState(100, deck('s10', 'h6', 's6', 'h10', 'd13'));
  apply(s, 'hit');
  assert.equal(s.dealer.length, 2);
  assert.equal(s.hands[0].result, 'lose');
});

test('blackjack: public view hides the hole card', () => {
  const s = newState(100, deck('s10', 'h6', 's9', 'h10', 'd5'));
  const g = pub(s);
  assert.deepEqual(g.dealer.cards, ['h6', null]);
  assert.equal(g.dealer.score, 6);
  assert.equal(JSON.stringify(g).includes('h10'), false);
  apply(s, 'stand');
  assert.equal(pub(s).result?.net, -100);
});

test('blackjack: normTable drops junk and keeps the shape', () => {
  const t = normTable({ game: { id: 'nope' }, balance: '5', summary: { recent: [{ id: 'a', net: 10, result: 'win' }, null] } });
  assert.equal(t.game, null);
  assert.equal(t.balance, 0);
  assert.deepEqual(t.limits, { min: 10, max: 1000 });
  assert.equal(t.summary.recent.length, 1);
  const s = newState(100, deck('s10', 'h6', 's9', 'h10', 'd5'));
  const ok = normTable({ game: { ...pub(s), actions: ['hit', 'fly'], dealer: { cards: ['h6', null, 'x9'], score: 6 } }, balance: 900 });
  assert.deepEqual(ok.game?.actions, ['hit']);
  assert.deepEqual(ok.game?.dealer.cards, ['h6', null, null]);
  assert.equal(isBjGameId('0123456789abcdef'), true);
  assert.equal(isBjGameId('0123456789ABCDEF'), false);
});

test('blackjack: deal plan — first deal in order, then hits, flip and dealer draws', () => {
  const T = BJ_TIMING;
  const s = newState(100, deck('s10', 'h6', 's2', 'h10', 'd5', 'c4'));
  const g1 = pub(s);
  const p1 = planDeal(null, g1);
  assert.deepEqual(p1.delays, { [pKey(0, 0, 's10')]: 0, [dKey(0, null)]: T.step, [pKey(0, 1, 's2')]: 2 * T.step, [dKey(1, null)]: 3 * T.step });
  assert.equal(p1.flipAt, null);
  apply(s, 'hit');
  const g2 = pub(s);
  const p2 = planDeal(g1, g2);
  assert.deepEqual(Object.keys(p2.delays), [pKey(0, 2, 'd5')]);
  assert.equal(p2.settleAt, T.fly);
  apply(s, 'stand');
  const g3 = pub(s);
  const p3 = planDeal(g2, g3);
  assert.equal(p3.flipAt, 120);
  // dealer 16 draws one card after the flip
  assert.deepEqual(Object.keys(p3.delays), [dKey(2, 'c4')]);
  assert.ok(p3.settleAt > p3.flipAt! + T.flip);
  // a natural flips the hole card right after the deal
  const n = pub(newState(100, deck('s1', 'h6', 's13', 'h10')), 'fedcba9876543210');
  const pn = planDeal(g3, n);
  assert.equal(Object.keys(pn.delays).length, 4);
  assert.ok(pn.flipAt! >= 3 * T.step + T.fly);
});
