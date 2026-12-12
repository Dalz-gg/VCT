// Community sync + ranking (node:test): npm test
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bearerMatches, syncSecret } from '../lib/community/auth.ts';
import {
  accuracy, boardSize, eligible, formatDuration, groupAchievements, levelProgress, MIN_PICKS, pickGuild, rankBoard, rankOf,
  type RankMember,
} from '../lib/community/ranking.ts';
import { cleanText, memberRows, SNAPSHOT_LIMITS, validateSnapshot } from '../lib/community/validate.ts';

const NOW = Date.parse('2026-12-11T12:05:00Z');

const member = (over: Record<string, unknown> = {}) => ({
  discord_id: '456456456456456456', name: 'テスト', avatar: 'https://cdn.discordapp.com/avatars/1/a.png',
  level: 12, xp: 3400, xp_in_level: 200, xp_needed: 500, dp: 1500, messages: 800, vc_seconds: 36000, daily_streak: 4,
  title: null, achievements: [{ id: 'chat_1', name: 'はじめの一言', category: 'チャット' }],
  predictions: { total: 20, correct: 13, current_streak: 2, best_streak: 5, profit: 300 },
  ...over,
});
const snap = (over: Record<string, unknown> = {}) => ({
  guild: { id: '123123123123123123', name: 'Test Guild', icon: null },
  generated_at: '2026-12-11T12:00:00Z',
  members: [member()],
  ...over,
});
const bad = (body: unknown, path: string) => {
  const r = validateSnapshot(body, NOW);
  assert.equal(r.ok, false, `expected rejection at ${path}`);
  if (!r.ok) assert.equal(r.path, path);
};

describe('validateSnapshot', () => {
  it('accepts the documented shape and normalises it', () => {
    const r = validateSnapshot(snap(), NOW);
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.equal(r.snapshot.generated_at, '2026-12-11T12:00:00.000Z');
    const m = r.snapshot.members[0];
    assert.equal(m.level, 12);
    assert.deepEqual(m.predictions, { total: 20, correct: 13, current_streak: 2, best_streak: 5, profit: 300 });
    assert.deepEqual(m.achievements, [{ id: 'chat_1', name: 'はじめの一言', category: 'チャット' }]);
  });
  it('fills optional fields with defaults and ignores unknown keys', () => {
    const r = validateSnapshot(snap({ members: [{ discord_id: '456456456456456456', name: 'a', level: 1, xp: 0, dp: 0, extra: 'x' }], future: 1 }), NOW);
    assert.ok(r.ok);
    if (!r.ok) return;
    const m = r.snapshot.members[0];
    assert.equal(m.avatar, null);
    assert.equal(m.title, null);
    assert.deepEqual(m.achievements, []);
    assert.deepEqual(m.predictions, { total: 0, correct: 0, current_streak: 0, best_streak: 0, profit: 0 });
    assert.equal(m.messages, 0);
    assert.ok(!('extra' in m));
  });
  it('rejects wrong types and ranges with the path', () => {
    bad(null, '');
    bad([], '');
    bad(snap({ guild: { id: 123, name: 'x' } }), 'guild.id');
    bad(snap({ guild: { id: '123123123123123123', name: '' } }), 'guild.name');
    bad(snap({ generated_at: '2026-12-11' }), 'generated_at');
    bad(snap({ generated_at: '2026-12-11T13:00:00Z' }), 'generated_at'); // 55 min in the future
    bad(snap({ members: [] }), 'members');
    bad(snap({ members: {} }), 'members');
    bad(snap({ members: [member({ level: 1.5 })] }), 'members[0].level');
    bad(snap({ members: [member({ level: '12' })] }), 'members[0].level');
    bad(snap({ members: [member({ xp: -1 })] }), 'members[0].xp');
    bad(snap({ members: [member({ dp: Number.NaN })] }), 'members[0].dp');
    bad(snap({ members: [member({ discord_id: 456 })] }), 'members[0].discord_id');
    bad(snap({ members: [member({ discord_id: '12ab' })] }), 'members[0].discord_id');
    bad(snap({ members: [member({ name: 'x'.repeat(SNAPSHOT_LIMITS.name + 1) })] }), 'members[0].name');
    bad(snap({ members: [member({ title: 'x'.repeat(65) })] }), 'members[0].title');
    bad(snap({ members: [member({ predictions: { total: 3, correct: 4 } })] }), 'members[0].predictions.correct');
    bad(snap({ members: [member({ achievements: [{ id: 'has space', name: 'x' }] })] }), 'members[0].achievements[0].id');
    bad(snap({ members: [member({ achievements: 'x' })] }), 'members[0].achievements');
    bad(snap({ members: [member(), member()] }), 'members[1].discord_id');
  });
  it('accepts only Discord CDN https URLs for images', () => {
    bad(snap({ members: [member({ avatar: 'http://cdn.discordapp.com/a.png' })] }), 'members[0].avatar');
    bad(snap({ members: [member({ avatar: 'https://evil.example/a.png' })] }), 'members[0].avatar');
    bad(snap({ members: [member({ avatar: 'javascript:alert(1)' })] }), 'members[0].avatar');
    bad(snap({ guild: { id: '123123123123123123', name: 'g', icon: 'https://cdn.discordapp.com.evil.example/x.png' } }), 'guild.icon');
    assert.ok(validateSnapshot(snap({ members: [member({ avatar: 'https://media.discordapp.net/avatars/1/a.webp?size=128' })] }), NOW).ok);
    assert.ok(validateSnapshot(snap({ members: [member({ avatar: null })] }), NOW).ok);
  });
  it('enforces the member and achievement limits', () => {
    const many = Array.from({ length: SNAPSHOT_LIMITS.members + 1 }, (_, i) => member({ discord_id: String(10_000_000 + i) }));
    bad(snap({ members: many }), 'members');
    assert.ok(validateSnapshot(snap({ members: many.slice(0, SNAPSHOT_LIMITS.members) }), NOW).ok);
    const ach = Array.from({ length: SNAPSHOT_LIMITS.achievements + 1 }, (_, i) => ({ id: `a${i}`, name: 'x' }));
    bad(snap({ members: [member({ achievements: ach })] }), 'members[0].achievements');
  });
  it('cleans names: control / bidi / zero-width characters, whitespace runs', () => {
    assert.equal(cleanText('  a‮b​c\n\td  '), 'abc d');
    const r = validateSnapshot(snap({ members: [member({ name: '‮​' })] }), NOW);
    assert.equal(r.ok, false, 'name that is only invisible characters');
  });
  it('drops duplicate achievement ids and raises best_streak to current_streak', () => {
    const r = validateSnapshot(snap({ members: [member({
      achievements: [{ id: 'a', name: '1' }, { id: 'a', name: '2' }],
      predictions: { total: 10, correct: 5, current_streak: 4, best_streak: 2 },
    })] }), NOW);
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.deepEqual(r.snapshot.members[0].achievements, [{ id: 'a', name: '1', category: '' }]);
    assert.equal(r.snapshot.members[0].predictions.best_streak, 4);
  });
  it('maps members to rows with one synced_at', () => {
    const r = validateSnapshot(snap({ members: [member(), member({ discord_id: '789789789789' })] }), NOW);
    assert.ok(r.ok);
    if (!r.ok) return;
    const rows = memberRows(r.snapshot, '2026-12-11T12:05:00.000Z');
    assert.equal(rows.length, 2);
    assert.equal(rows[0].guild_id, '123123123123123123');
    assert.equal(rows[0].avatar_url, 'https://cdn.discordapp.com/avatars/1/a.png');
    assert.equal(rows[0].pred_correct, 13);
    assert.ok(rows.every((x) => x.synced_at === '2026-12-11T12:05:00.000Z'));
  });
});

describe('sync auth', () => {
  const secret = 's3cret-s3cret-s3cret';
  it('treats a missing or short secret as not configured', () => {
    assert.equal(syncSecret(undefined), null);
    assert.equal(syncSecret('   '), null);
    assert.equal(syncSecret('short'), null);
    assert.equal(syncSecret(`  ${secret}  `), secret);
  });
  it('accepts only the exact bearer token', () => {
    assert.ok(bearerMatches(`Bearer ${secret}`, secret));
    assert.ok(bearerMatches(`bearer   ${secret}`, secret), 'scheme is case-insensitive');
    assert.equal(bearerMatches(secret, secret), false, 'no scheme');
    assert.equal(bearerMatches(`Bearer ${secret}x`, secret), false);
    assert.equal(bearerMatches(`Bearer ${secret.slice(0, -1)}`, secret), false);
    assert.equal(bearerMatches('Bearer ', secret), false);
    assert.equal(bearerMatches(null, secret), false);
    assert.equal(bearerMatches(`Bearer ${secret}`, ''), false, 'empty secret never matches');
    assert.equal(bearerMatches('Bearer ', ''), false);
  });
});

const rm = (key: string, o: Partial<RankMember> = {}): RankMember => ({
  key, name: key, avatar_url: null, title: null, level: 1, xp: 0, dp: 0,
  pred_total: 0, pred_correct: 0, pred_current_streak: 0, pred_best_streak: 0, pred_profit: 0, ...o,
});

describe('ranking', () => {
  const ms = [
    rm('a', { level: 10, xp: 900, dp: 50, pred_total: 20, pred_correct: 10, pred_best_streak: 3, pred_current_streak: 1 }),
    rm('b', { level: 12, xp: 1200, dp: 500, pred_total: 9, pred_correct: 9, pred_best_streak: 9 }),
    rm('c', { level: 10, xp: 950, dp: 500, pred_total: 10, pred_correct: 7, pred_best_streak: 3, pred_current_streak: 2 }),
    rm('d', { level: 10, xp: 950, dp: 20, pred_total: 40, pred_correct: 20, pred_best_streak: 0 }),
  ];
  it('level: level, then XP; equal scores share a rank (1, 2, 2, 4)', () => {
    const b = rankBoard(ms, 'level');
    assert.deepEqual(b.map((r) => [r.member.key, r.rank]), [['b', 1], ['c', 2], ['d', 2], ['a', 4]]);
  });
  it('dp: ties share the rank and fall back to the name', () => {
    assert.deepEqual(rankBoard(ms, 'dp').map((r) => [r.member.key, r.rank]), [['b', 1], ['c', 1], ['a', 3], ['d', 4]]);
  });
  it(`accuracy: only ${MIN_PICKS}+ predictions; equal accuracy → more correct first`, () => {
    const b = rankBoard(ms, 'accuracy');
    assert.deepEqual(b.map((r) => r.member.key), ['c', 'd', 'a'], 'b (9 picks) is excluded');
    assert.deepEqual(b.map((r) => r.rank), [1, 2, 3], 'd 20/40 beats a 10/20 on correct count');
    assert.equal(eligible(ms[1], 'accuracy'), false);
    assert.equal(accuracy(ms[2]), 0.7);
    assert.equal(accuracy(rm('z')), 0);
  });
  it('streak: best streak, then current; zero-streak members excluded', () => {
    assert.deepEqual(rankBoard(ms, 'streak').map((r) => [r.member.key, r.rank]), [['b', 1], ['c', 2], ['a', 3]]);
  });
  it('limits the board', () => {
    assert.equal(rankBoard(ms, 'level', 2).length, 2);
  });
  it('rankOf: counts self once and works for hidden members', () => {
    assert.equal(rankOf(ms, ms[0], 'level'), 4);
    assert.equal(rankOf(ms, rm('a', { level: 99 }), 'level'), 1, 'stale copy of self in the list is ignored');
    assert.equal(rankOf(ms, rm('hidden', { level: 11 }), 'level'), 2, 'not in the public list');
    assert.equal(rankOf(ms, rm('x', { pred_total: 5, pred_correct: 5 }), 'accuracy'), null);
    assert.equal(boardSize(ms, rm('hidden'), 'level'), 5);
    assert.equal(boardSize(ms, ms[0], 'level'), 4);
    assert.equal(boardSize(ms, rm('x'), 'streak'), 3);
  });
  it('level progress is clamped and safe with xp_needed = 0', () => {
    assert.equal(levelProgress(200, 500), 0.4);
    assert.equal(levelProgress(900, 500), 1);
    assert.equal(levelProgress(10, 0), 0);
  });
  it('groups achievements by category in order, uncategorised last', () => {
    const g = groupAchievements([
      { id: '1', name: 'a', category: 'チャット' }, { id: '2', name: 'b', category: '' },
      { id: '3', name: 'c', category: '予想' }, { id: '4', name: 'd', category: 'チャット' },
    ]);
    assert.deepEqual(g.map((x) => [x.category, x.items.map((i) => i.id)]), [['チャット', ['1', '4']], ['予想', ['3']], ['その他', ['2']]]);
  });
  it('picks the preferred guild, else the latest sync', () => {
    const gs = [
      { guild_id: '1', name: 'a', icon_url: null, member_count: 1, generated_at: null, synced_at: '2026-12-11T10:00:00Z' },
      { guild_id: '2', name: 'b', icon_url: null, member_count: 1, generated_at: null, synced_at: '2026-12-11T11:00:00Z' },
    ];
    assert.equal(pickGuild(gs)?.guild_id, '2');
    assert.equal(pickGuild(gs, '1')?.guild_id, '1');
    assert.equal(pickGuild(gs, '9')?.guild_id, '2');
    assert.equal(pickGuild([]), null);
  });
  it('formats durations', () => {
    assert.equal(formatDuration(36000), '10時間');
    assert.equal(formatDuration(3660), '1時間1分');
    assert.equal(formatDuration(59), '0分');
  });
});
