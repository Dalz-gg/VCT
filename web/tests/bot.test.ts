// Bot member API helpers + dev fixture (node:test): npm test
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fixtureBuy, fixtureDaily, fixtureEquip, fixtureShop } from '../lib/bot/fixture.ts';
import { idOf, isItemId, isItemKind, safeHex, toEquipped } from '../lib/bot/types.ts';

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
