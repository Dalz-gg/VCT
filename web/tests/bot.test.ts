// Bot member API helpers + dev fixture (node:test): npm test
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fixtureBuy, fixtureDaily, fixtureEquip, fixtureShop } from '../lib/bot/fixture.ts';
import { idOf, isItemId, isItemKind, nextDailyReset, normEmojis, safeHex, toEquipped } from '../lib/bot/types.ts';

describe('bot types', () => {
  it('accepts only plain item ids / kinds', () => {
    assert.ok(isItemId('42'));
    assert.ok(isItemId('bg_sample_teal'));
    assert.ok(!isItemId('../me'));
    assert.ok(!isItemId('a b'));
    assert.ok(!isItemId(''));
    assert.ok(!isItemId(42));
    assert.ok(isItemKind('color'));
    assert.ok(!isItemKind('avatar'));
  });
  it('normalises integer ids from the bot', () => {
    assert.equal(idOf(7), '7');
    assert.equal(idOf('x'), 'x');
    assert.equal(idOf(null), null);
    assert.deepEqual(toEquipped({ background: 3, font: null, title: '9' }), { background: '3', font: null, title: '9', color: null });
  });
  it('only lets #RRGGBB colours through', () => {
    assert.equal(safeHex('#FF4655'), '#FF4655');
    assert.equal(safeHex('red;background:url(x)'), null);
  });
});

describe('bot fixture', () => {
  it('buy / equip / daily keep the rules of the real bot', () => {
    const before = fixtureShop();
    const cheap = before.items.find((i) => !i.owned && i.price <= before.dp)!;
    const r = fixtureBuy(cheap.id);
    assert.equal(r.ok, true);
    assert.equal(fixtureShop().dp, before.dp - cheap.price);
    assert.deepEqual(fixtureBuy(cheap.id), { ok: false, code: 'already_owned', message: 'もう持っています。' });
    const other = before.items.find((i) => !i.owned && i.id !== cheap.id)!;
    assert.equal((fixtureEquip(other.kind, other.id) as { code?: string }).code, 'not_owned');
    assert.equal(fixtureEquip(cheap.kind, cheap.id).ok, true);
    assert.equal(fixtureDaily().ok, true);
    assert.equal((fixtureDaily() as { code?: string }).code, 'already_claimed');
  });
});

describe('emoji records', () => {
  it('keeps Discord CDN images and short emoji text only, and pads the trend', () => {
    const s = normEmojis({
      total: 5, messages: 3, reactions: 2, kinds: 3,
      top: [
        { key: '😂', char: '😂', count: 3, messages: 2, reactions: 1, trend: [1, 2] },
        { key: 'c:1', url: 'https://cdn.discordapp.com/emojis/111.png?size=64', name: 'pog', count: 2, messages: 1, reactions: 1, trend: [0, 0, 2] },
        { key: 'c:2', url: 'https://evil.example/x.png', name: 'bad', count: 1 },
        { key: 'x', char: '', count: 1 },
      ],
    }, 3);
    assert.ok(s);
    assert.equal(s.top.length, 2);
    assert.deepEqual(s.top[0].trend, [0, 1, 2]);
    assert.equal(s.top[0].kind, 'unicode');
    assert.equal(s.top[1].kind, 'custom');
    assert.equal(s.top[1].name, 'pog');
    assert.equal(normEmojis(undefined, 30), null);
  });
});

describe('daily reset', () => {
  it('is the next 5:00 JST', () => {
    // 4:59 JST → 5:00 the same morning; 5:00 JST → 5:00 the next morning; 23:00 JST → 5:00 the next morning
    assert.equal(nextDailyReset(Date.parse('2026-11-01T19:59:00Z')), '2026-11-01T20:00:00.000Z');
    assert.equal(nextDailyReset(Date.parse('2026-11-01T20:00:00Z')), '2026-11-02T20:00:00.000Z');
    assert.equal(nextDailyReset(Date.parse('2026-11-01T14:00:00Z')), '2026-11-01T20:00:00.000Z');
  });
});

