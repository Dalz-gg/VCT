// Achievements per category (/me/achievements, public profiles) — node:test: npm test
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BotAchievement, BotCatalog } from '../lib/bot/types.ts';
import { achTotals, categoriesFromBot, categoriesFromSnapshot, rewardsOf } from '../lib/community/achievements.ts';
import { PROFILE_ID_RE, profileHref } from '../lib/community/ranking.ts';

const CATS = [
  { key: 'chat', name: 'チャット', color: '#5DE2FF' },
  { key: 'voice', name: 'ボイス', color: 'red' },
  { key: 'secret', name: 'シークレット', color: '#9AA3B2' },
];

const bot = (id: string, category: string, progress: number, goal: number, over: Partial<BotAchievement> = {}): BotAchievement => ({
  id, name: id, description: `${id} の説明`, category, unlocked: progress >= goal, unlocked_at: progress >= goal ? '2026-12-01T00:00:00Z' : null,
  progress, goal, reward_dp: 100, reward_xp: 50, reward_title: null, secret: false, hint: null, ...over,
});

const CATALOG: BotCatalog = {
  categories: CATS,
  achievements: [
    { id: 'chat_1', name: 'はじめの一言', description: '1回送る', category: 'chat', secret: false },
    { id: 'chat_100', name: 'おしゃべり', description: '100回送る', category: 'chat', secret: false },
    { id: 'vc_1h', name: 'ボイス 1時間', description: '1時間', category: 'voice', secret: false },
    { id: 's1', name: '？？？', description: 'ヒント', category: 'secret', secret: true },
  ],
};

describe('categoriesFromBot', () => {
  it('groups in the bot category order with totals, progress, rewards and checked colours', () => {
    const cats = categoriesFromBot([
      bot('vc_1h', 'voice', 30, 60),
      bot('chat_1', 'chat', 5, 1),
      bot('chat_100', 'chat', 5, 100),
      bot('x', 'mystery', 1, 1),
      bot('s1', 'secret', 0, 1, { secret: true, name: '？？？', hint: 'ヒントの文' }),
    ], CATS);
    assert.deepEqual(cats.map((c) => [c.key, c.done, c.total]), [['chat', 1, 2], ['voice', 0, 1], ['secret', 0, 1], ['mystery', 1, 1]]);
    assert.equal(cats[0].color, '#5DE2FF');
    assert.equal(cats[1].color, null);
    assert.equal(cats[0].items[0].progress, 1);
    assert.equal(cats[0].items[1].progress, 5);
    assert.deepEqual(cats[0].items[0].rewards, ['100 FP', '50 XP']);
    assert.equal(cats[2].items[0].description, 'ヒントの文');
    assert.deepEqual(achTotals(cats), { done: 2, total: 5 });
  });
});

describe('categoriesFromSnapshot', () => {
  it('without the catalog: unlocked only, keys mapped to names, no totals', () => {
    const cats = categoriesFromSnapshot([
      { id: 'chat_1', name: 'はじめの一言', category: 'chat' },
      { id: 'r1', name: 'リアクション', category: 'reaction' },
      { id: 'e1', name: 'イベント', category: '' },
    ], null);
    assert.deepEqual(cats.map((c) => [c.key, c.name, c.done, c.total]), [['chat', 'チャット', 1, null], ['reaction', 'リアクション', 1, null], ['other', 'その他', 1, null]]);
    assert.deepEqual(achTotals(cats), { done: 3, total: null });
  });

  it('with the catalog: locked ones listed (secret stays hidden), retired ones still counted', () => {
    const cats = categoriesFromSnapshot([
      { id: 'chat_1', name: 'はじめの一言', category: 'chat' },
      { id: 'old', name: '昔の実績', category: 'チャット' },
    ], CATALOG);
    assert.deepEqual(cats.map((c) => [c.key, c.done, c.total]), [['chat', 2, 3], ['voice', 0, 1], ['secret', 0, 1]]);
    const secret = cats[2].items[0];
    assert.equal(secret.name, '？？？');
    assert.equal(secret.unlocked, false);
    assert.equal(cats[0].items.find((a) => a.id === 'chat_100')?.unlocked, false);
    assert.deepEqual(achTotals(cats), { done: 2, total: 5 });
  });

  it('an unlocked secret shows its real name from the snapshot', () => {
    const cats = categoriesFromSnapshot([{ id: 's1', name: '夜ふかし', category: 'secret' }], CATALOG);
    const s = cats.find((c) => c.key === 'secret')!.items[0];
    assert.equal(s.name, '夜ふかし');
    assert.equal(s.description, null);
  });
});

describe('profile links', () => {
  it('accepts profile uuids only', () => {
    assert.ok(PROFILE_ID_RE.test('00000000-0000-0000-0000-000000000001'));
    assert.ok(!PROFILE_ID_RE.test('123456789012345678'));
    assert.ok(!PROFILE_ID_RE.test('../admin'));
    assert.equal(profileHref('ABCDEF00-0000-0000-0000-000000000001'), '/u/abcdef00-0000-0000-0000-000000000001');
  });
  it('formats rewards', () => {
    assert.deepEqual(rewardsOf({ reward_dp: 1500, reward_xp: 0, reward_title: '語り部' }), ['1,500 FP', '称号「語り部」']);
  });
});
