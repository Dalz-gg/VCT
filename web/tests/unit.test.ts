// Unit tests (node:test, Node 22 strips the TypeScript types): npm test
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { draftToRow, emptyDraft, isoToJstLocal, jstLocalToIso, rowToDraft } from '../lib/admin/news-form.ts';
import { applyTeamForm, teamToForm, validImage } from '../lib/admin/team-form.ts';
import { checkImageBlock, imageBlock, parseBlock, textOnly } from '../lib/news-body.ts';
import { discordIdOf, isAdminIdentity, needsPromotion, parseAdminIds } from '../lib/auth-rules.ts';
import { ANON_COOKIE, clientIp, hashIp, isValidAnonKey, newAnonKey } from '../lib/moderation/anon.ts';
import { DEFAULT_NG_WORDS, findNgWord, ngWordList, normalizeForMatch } from '../lib/moderation/ngwords.ts';
import { checkRate, lookbackSec, rateRules, retryMessage } from '../lib/moderation/ratelimit.ts';
import { countLinks, LIMITS, normalizeText, validateComment, validateReport } from '../lib/moderation/validate.ts';
import { jstDate, relTime } from '../lib/time.ts';
import { keyDates as _keyDates, nextKeyDate as _nextKeyDate, parseJpRange as _parseJpRange, parseSlashRange as _parseSlashRange, shortRange as _shortRange } from '../lib/home.ts';
import { checkHomeHero, readSettings } from '../lib/site-settings.ts';

describe('validateComment', () => {
  it('accepts a normal comment and trims / normalises', () => {
    const r = validateComment({ body: '  いい記事！\r\n\r\n\r\n\r\n楽しみ  ', name: ' たろう ' });
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.body, 'いい記事！\n\n楽しみ');
      assert.equal(r.name, 'たろう');
      assert.equal(r.parentId, null);
    }
  });
  it('rejects empty / whitespace-only / zero-width-only bodies', () => {
    for (const body of ['', '   ', '\n\n', '​​', undefined, 42]) assert.equal(validateComment({ body }).ok, false);
  });
  it('enforces 1000 characters (counting code points, not UTF-16 units)', () => {
    assert.ok(validateComment({ body: 'あ'.repeat(LIMITS.bodyMax) }).ok);
    assert.equal(validateComment({ body: 'あ'.repeat(LIMITS.bodyMax + 1) }).ok, false);
    assert.ok(validateComment({ body: '😀'.repeat(LIMITS.bodyMax) }).ok, 'emoji count as 1');
  });
  it('limits the name to 20 characters and forbids links in it', () => {
    assert.ok(validateComment({ body: 'a', name: 'な'.repeat(20) }).ok);
    const r = validateComment({ body: 'a', name: 'な'.repeat(21) });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.field, 'name');
    assert.equal(validateComment({ body: 'a', name: 'example.com' }).ok, false);
    assert.equal(validateComment({ body: 'a', name: { x: 1 } }).ok, false);
  });
  it('empty name → null (shown as 名無しのファン)', () => {
    const r = validateComment({ body: 'a', name: '   ' });
    assert.ok(r.ok && r.name === null);
  });
  it('allows up to 3 links', () => {
    const three = 'https://a.com/x http://b.net www.c.org';
    assert.equal(countLinks(three), 3);
    assert.ok(validateComment({ body: three }).ok);
    assert.equal(validateComment({ body: `${three} d.jp/abc` }).ok, false);
    assert.equal(countLinks('ｈｔｔｐｓ：／／ｅｘａｍｐｌｅ．ｃｏｍ'), 1, 'full-width URL is normalised');
    assert.equal(countLinks('VCT 2027 は 3.5 倍'), 0);
  });
  it('rejects NG words (also spaced / full-width / half-width kana)', () => {
    for (const body of ['死ね', 'お前 死 ね', 'ｶﾞｲｼﾞ', 'F U C K', 'f.u.c.k you']) assert.equal(validateComment({ body }).ok, false, body);
    assert.equal(validateComment({ body: 'ok', name: 'ガイジ' }).ok, false, 'name is checked too');
  });
  it('does not flag innocent sentences', () => {
    for (const body of ['推しねー、最高', '死闘だった', 'シネマで観たい', '稼げる選手は強い', 'スコア13-11']) assert.ok(validateComment({ body }).ok, body);
  });
  it('validates parentId as a uuid', () => {
    assert.ok(validateComment({ body: 'a', parentId: '00000000-0000-4000-8000-00000000000A' }).ok);
    assert.equal(validateComment({ body: 'a', parentId: "1' or 1=1" }).ok, false);
  });
  it('normalizeText strips control characters but keeps newlines', () => {
    assert.equal(normalizeText('a\u0007b\tc\nd‮e'), 'abc\nde'.replace('bc', 'b\tc').replace('b\tc', 'b\tc'));
  });
});

describe('validateReport', () => {
  it('needs a known reason, optional text ≤ 200', () => {
    assert.equal(validateReport({ reason: 'nope' }).ok, false);
    const r = validateReport({ reason: 'spam', text: ' 宣伝です ' });
    assert.ok(r.ok && r.reason === 'spam: スパム・宣伝 — 宣伝です');
    assert.ok(validateReport({ reason: 'abuse' }).ok);
    assert.equal(validateReport({ reason: 'other', text: 'x'.repeat(201) }).ok, false);
  });
});

describe('NG words', () => {
  it('normalises', () => {
    assert.equal(normalizeForMatch(' Ｆ ｕ-c.K！ '), 'fuck');
    assert.equal(normalizeForMatch('ｼﾈ'), 'シネ');
  });
  it('extra words from NG_WORDS env', () => {
    const list = ngWordList('ばか野郎, ,テスト語');
    assert.equal(list.length, DEFAULT_NG_WORDS.length + 2);
    assert.equal(findNgWord('これはテスト語です', list), 'テスト語');
    assert.equal(findNgWord('これは普通です', list), null);
  });
});

describe('rate limit', () => {
  const now = Date.parse('2026-12-04T12:00:00Z');
  const ago = (s: number) => new Date(now - s * 1000).toISOString();
  it('rules: logged-in / anon+turnstile / anon without turnstile (stricter)', () => {
    assert.deepEqual(rateRules({ loggedIn: true, turnstile: false }), [{ windowSec: 20, max: 1 }, { windowSec: 3600, max: 20 }]);
    assert.deepEqual(rateRules({ loggedIn: false, turnstile: true }), [{ windowSec: 20, max: 1 }, { windowSec: 3600, max: 10 }]);
    assert.deepEqual(rateRules({ loggedIn: false, turnstile: false }), [{ windowSec: 60, max: 1 }, { windowSec: 3600, max: 5 }]);
    assert.equal(lookbackSec(rateRules({ loggedIn: false, turnstile: false })), 3600);
  });
  it('1 post / 20 s', () => {
    const rules = rateRules({ loggedIn: false, turnstile: true });
    assert.deepEqual(checkRate([], rules, now), { ok: true });
    assert.deepEqual(checkRate([ago(5)], rules, now), { ok: false, retryAfterSec: 15 });
    assert.deepEqual(checkRate([ago(20)], rules, now), { ok: true });
  });
  it('10 / hour → waits until the oldest counted post leaves the window', () => {
    const rules = rateRules({ loggedIn: false, turnstile: true });
    const ten = Array.from({ length: 10 }, (_, i) => ago(3000 - i * 100));
    const r = checkRate(ten, rules, now);
    assert.equal(r.ok, false);
    // oldest counted post was 3000 s ago → it leaves the 1 h window in 600 s
    if (!r.ok) assert.equal(r.retryAfterSec, 600);
    assert.ok(checkRate(ten.slice(1), rules, now).ok, '9 in the last hour is fine');
  });
  it('without Turnstile: 1 / 60 s and 5 / hour', () => {
    const rules = rateRules({ loggedIn: false, turnstile: false });
    assert.equal(checkRate([ago(45)], rules, now).ok, false);
    assert.equal(checkRate([ago(61), ago(700), ago(1400), ago(2000), ago(3000)], rules, now).ok, false);
    assert.ok(checkRate([ago(61), ago(700), ago(1400), ago(2000)], rules, now).ok);
  });
  it('ignores garbage timestamps and accepts Date / number', () => {
    const rules = rateRules({ loggedIn: true, turnstile: false });
    assert.ok(checkRate(['nope', NaN], rules, now).ok);
    assert.equal(checkRate([new Date(now - 1000)], rules, now).ok, false);
    assert.equal(checkRate([now - 1000], rules, now).ok, false);
  });
  it('messages', () => {
    assert.match(retryMessage(15), /15秒/);
    assert.match(retryMessage(600), /10分/);
  });
});

describe('anon key / ip hash', () => {
  it('generates valid, unique keys', () => {
    const a = newAnonKey();
    const b = newAnonKey();
    assert.notEqual(a, b);
    assert.ok(isValidAnonKey(a));
    assert.equal(a.length, 43);
    assert.ok(a.length >= 8 && a.length <= 128, 'fits the anon_key check constraint');
    assert.equal(ANON_COOKIE, 'vf_anon');
  });
  it('rejects bad keys', () => {
    for (const k of ['', 'short', 'a'.repeat(65), 'has space aaaaaaaaaaaaaaaaaaaaa', "x'; drop table--aaaaaaaaaa", null, 1]) assert.equal(isValidAnonKey(k), false, String(k));
  });
  it('hashes ip + salt with sha256 (hex), null without ip or salt', async () => {
    const h = await hashIp('203.0.113.7', 'salt');
    assert.match(h!, /^[0-9a-f]{64}$/);
    const { createHash } = await import('node:crypto');
    assert.equal(h, createHash('sha256').update('203.0.113.7salt').digest('hex'));
    assert.notEqual(h, await hashIp('203.0.113.7', 'other-salt'));
    assert.equal(await hashIp('', 'salt'), null);
    assert.equal(await hashIp('1.2.3.4', ''), null);
  });
  it('client ip from proxy headers', () => {
    assert.equal(clientIp(new Headers({ 'x-forwarded-for': '198.51.100.1, 10.0.0.1' })), '198.51.100.1');
    assert.equal(clientIp(new Headers({ 'x-real-ip': '198.51.100.2' })), '198.51.100.2');
    assert.equal(clientIp(new Headers()), '');
  });
});

describe('admin detection', () => {
  const ids = parseAdminIds(' 123456789012345678, 987654321098765432 ,bad,  ');
  it('parses ADMIN_DISCORD_IDS', () => {
    assert.deepEqual([...ids], ['123456789012345678', '987654321098765432']);
    assert.equal(parseAdminIds(undefined).size, 0);
  });
  it('role admin OR listed Discord id', () => {
    assert.ok(isAdminIdentity({ role: 'admin', discordId: null }, ids));
    assert.ok(isAdminIdentity({ role: 'member', discordId: '123456789012345678' }, ids));
    assert.equal(isAdminIdentity({ role: 'member', discordId: '111111111111111111' }, ids), false);
    assert.equal(isAdminIdentity({ role: null, discordId: null }, ids), false);
    assert.equal(isAdminIdentity({ role: 'member', discordId: '123456789012345678' }, new Set()), false);
  });
  it('promotes listed members once', () => {
    assert.ok(needsPromotion({ role: 'member', discordId: '123456789012345678' }, ids));
    assert.equal(needsPromotion({ role: 'admin', discordId: '123456789012345678' }, ids), false);
    assert.equal(needsPromotion({ role: 'member', discordId: '5555555555' }, ids), false);
  });
  it('reads the Discord id from Supabase user metadata / identities', () => {
    assert.equal(discordIdOf({ user_metadata: { provider_id: '123456789012345678' } }), '123456789012345678');
    assert.equal(discordIdOf({ user_metadata: { sub: '223456789012345678' } }), '223456789012345678');
    assert.equal(discordIdOf({ user_metadata: {}, identities: [{ provider: 'discord', id: '323456789012345678' }] }), '323456789012345678');
    assert.equal(discordIdOf({ user_metadata: { provider_id: 'not-a-number' } }), null);
    assert.equal(discordIdOf(null), null);
  });
});

describe('time', () => {
  const now = Date.parse('2026-12-04T12:00:00Z');
  it('relative times in Japanese', () => {
    assert.equal(relTime(now - 10e3, now), 'たった今');
    assert.equal(relTime(now - 5 * 60e3, now), '5分前');
    assert.equal(relTime(now - 3 * 3600e3, now), '3時間前');
    assert.equal(relTime(now - 2 * 86400e3, now), '2日前');
    assert.equal(relTime('2026-11-01T00:00:00Z', now), '11月1日');
    assert.equal(relTime('2025-11-01T00:00:00Z', now), '2025年11月1日');
    assert.equal(relTime('bad', now), '');
  });
  it('JST dates', () => {
    assert.equal(jstDate('2026-12-03T15:30:00Z'), '2026-12-04');
    assert.equal(jstDate(null), '');
  });
});

describe('news editor ↔ row', () => {
  const teams = new Set(['zeta-division', 'detonation-focusme']);
  const now = Date.parse('2026-12-04T03:00:00Z'); // 12:00 JST
  const base = { ...emptyDraft(), title: '見出し', slug: 'open-qualifiers', body: ['一段落目', '  ', '二段落目'], category: '公式発表', teams: ['ZETA-DIVISION'] };
  it('JST datetime-local ↔ ISO', () => {
    assert.equal(jstLocalToIso('2026-12-05T09:30'), '2026-12-05T00:30:00.000Z');
    assert.equal(isoToJstLocal('2026-12-05T00:30:00Z'), '2026-12-05T09:30');
    assert.equal(jstLocalToIso('nope'), null);
  });
  it('builds the id from the JST date + slug, drops empty paragraphs', () => {
    const r = draftToRow(base, 'save', teams, now);
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.row.id, '2026-12-04-open-qualifiers');
      assert.deepEqual(r.row.body, ['一段落目', '二段落目']);
      assert.deepEqual(r.row.teams, ['zeta-division']);
      assert.equal(r.row.status, 'draft');
      assert.equal(r.row.published_at, null);
    }
  });
  it('publish now / schedule for later / unpublish', () => {
    const p = draftToRow(base, 'publish', teams, now);
    assert.ok(p.ok && p.row.status === 'published' && p.row.published_at === new Date(now).toISOString());
    const s = draftToRow({ ...base, published_at: '2026-12-10T18:00' }, 'publish', teams, now);
    assert.ok(s.ok && s.row.status === 'scheduled' && s.row.id === '2026-12-10-open-qualifiers');
    const u = draftToRow({ ...base, id: '2026-12-01-x', status: 'published', published_at: '2026-12-01T10:00' }, 'unpublish', teams, now);
    assert.ok(u.ok && u.row.status === 'draft' && u.row.id === '2026-12-01-x');
  });
  it('rejects bad input', () => {
    assert.equal(draftToRow({ ...base, title: '' }, 'save', teams, now).ok, false);
    assert.equal(draftToRow({ ...base, slug: 'Bad Slug' }, 'save', teams, now).ok, false);
    assert.equal(draftToRow({ ...base, teams: ['unknown-team'] }, 'save', teams, now).ok, false);
    assert.equal(draftToRow({ ...base, sources: [{ title: 'x', url: 'javascript:alert(1)' }] }, 'save', teams, now).ok, false);
    assert.equal(draftToRow({ ...base, x_posts: ['https://example.com/status/1'] }, 'save', teams, now).ok, false);
    assert.equal(draftToRow({ ...base, body: [''] }, 'publish', teams, now).ok, false, 'publishing needs a body');
    assert.equal(draftToRow({ ...base, image_path: '../secret' }, 'save', teams, now).ok, false);
    assert.equal(draftToRow({ ...base, category: '???' }, 'save', teams, now).ok, false);
  });
  it('keeps valid sources / X posts / X image', () => {
    const r = draftToRow(
      {
        ...base,
        sources: [{ title: '公式', url: 'https://valorantesports.com/a' }, { title: '', url: '' }, { title: '', url: 'https://b.example/x' }],
        x_posts: ['https://x.com/VCTPacific/status/1234567890123', ' ', 'https://x.com/VCTPacific/status/1234567890123'],
        x_image: { src: 'https://pbs.twimg.com/media/abc.jpg', post: 'https://x.com/VCTPacific/status/1234567890123', account: '@VCTPacific', alt: '' },
      },
      'save', teams, now,
    );
    assert.ok(r.ok);
    if (r.ok) {
      assert.deepEqual(r.row.sources, [{ title: '公式', url: 'https://valorantesports.com/a' }, { url: 'https://b.example/x' }]);
      assert.deepEqual(r.row.x_posts, ['https://x.com/VCTPacific/status/1234567890123']);
      assert.equal(r.row.x_image?.account, '@VCTPacific');
    }
  });
  it('rowToDraft round-trips a DB row', () => {
    const d = rowToDraft({
      id: '2026-12-01-a', status: 'scheduled', title: 'T', summary: null, body: ['p'], category: '結果', regions: ['Japan'], teams: [],
      fact_status: 'reported', sources: ['https://a.example', { title: 'B', url: 'https://b.example' }], x_posts: [], x_image: null,
      image_path: 'x/y.jpg', image_credit: null, published_at: '2026-12-01T01:00:00Z', created_by: 'claude',
    });
    assert.equal(d.published_at, '2026-12-01T10:00');
    assert.deepEqual(d.sources, [{ title: '', url: 'https://a.example' }, { title: 'B', url: 'https://b.example' }]);
    assert.equal(d.created_by, 'claude');
    const back = draftToRow(d, 'save', teams, now);
    assert.ok(back.ok && back.row.status === 'scheduled' && back.row.published_at === '2026-12-01T01:00:00.000Z');
  });
});

// ------------------------------------------------------------------ HOME key dates (lib/home.ts)
describe('home key dates', () => {
  it('parses Japanese and slash date ranges', () => {
    assert.deepEqual(_parseJpRange('2026年12月11日(金)〜12日(土)'), ['2026-12-11', '2026-12-12']);
    assert.deepEqual(_parseJpRange('2026年12月2日(水)〜6日(日)'), ['2026-12-02', '2026-12-06']);
    assert.deepEqual(_parseSlashRange('2/20〜3/7', 2027), ['2027-02-20', '2027-03-07']);
    assert.equal(_parseSlashRange('未発表', 2027), null);
    assert.equal(_shortRange({ start: '2027-02-20', end: '2027-03-07' }), '2.20–3.7');
    assert.equal(_shortRange({ start: '2026-12-11', end: '2026-12-12' }), '12.11–12');
  });
  it('builds the list from japan / format data and finds the next one', () => {
    const japan = { path: [{ step: '日本予選Finals', dates: '2026年12月11日(金)〜12日(土)', text: 'シアターGロッソで。12月11日13時からアッパー決勝', status: 'confirmed' as const }] };
    const fmt = { cycles: [{ n: 1, en: 'Cycle 1', line: '', steps: [
      { event: 'Open Qualifiers', kind: 'online' as const, city: 'Online', dates: '2026年11〜12月' },
      { event: 'Kickoff', kind: 'lan' as const, city: 'Bangkok', dates: '1/11〜1/31', status: 'reported' as const },
      { event: 'Masters', kind: 'intl' as const, city: 'Seoul', dates: '2/20〜3/7', status: 'unverified' as const },
    ] }] };
    const list = _keyDates(japan, fmt);
    assert.deepEqual(list.map((k) => k.id), ['jp-finals', 'kickoff', 'masters-1']);
    assert.equal(list[0].place, 'シアターGロッソ');
    assert.equal(list[0].startIso, '2026-12-11T04:00:00.000Z');
    assert.equal(list[1].place, 'バンコク');
    assert.equal(_nextKeyDate(list, Date.parse('2026-12-12T10:00:00+09:00'))?.id, 'jp-finals');
    assert.equal(_nextKeyDate(list, Date.parse('2026-12-13T10:00:00+09:00'))?.id, 'kickoff');
    assert.ok(_keyDates(null, null).length >= 3, 'falls back without data');
  });
});

describe('team editor', () => {
  const base = {
    slug: 'zeta-division',
    name: 'ZETA DIVISION',
    short: 'ZETA',
    region: 'Pacific',
    team_color: '#FFFFFF',
    history: { text: '歩み', status: 'confirmed' as const, sources: ['https://example.com/a'], draft: true },
    playstyle: { text: '下書き', draft: true },
    achievements: [{ text: 'Masters 3位', status: 'reported' as const, sources: ['https://example.com/b'] }],
    roster: { as_of: '2026-11-27', players: [{ ign: 'eKo', role: 'イニシエーター', photo: null }], staff: [{ ign: 'Astell', role: 'ヘッドコーチ' }] },
    links: { official: 'https://zetadivision.com/' },
    images: { logo: 'assets/img/teams/zeta-division/logo.png', hero: null },
    image_credits: [{ file: 'assets/img/teams/zeta-division/logo.png', author: '', license: '運営提供', provided_by_owner: true }],
    open_questions: ['keep me'],
  };
  it('round-trips without changes and keeps unknown fields', () => {
    const r = applyTeamForm(base, teamToForm(base), '2026-12-08T00:00:00Z');
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.deepEqual(r.team.open_questions, ['keep me']);
    assert.equal(r.team.roster?.as_of, '2026-11-27');
    assert.deepEqual(r.team.history, base.history);
    assert.deepEqual(r.team.achievements, base.achievements);
    assert.equal((r.team as unknown as { _admin: { edited_at: string } })._admin.edited_at, '2026-12-08T00:00:00Z');
  });
  it('applies edits: text (draft cleared), photo + credit, empty text removed, links', () => {
    const f = teamToForm(base);
    f.texts.playstyle = { text: '新しい説明', status: 'confirmed' };
    f.texts.history = { text: '', status: 'confirmed' };
    f.players[0].photo = 'teams/zeta-division/player-eko-abc.jpg';
    f.credits['teams/zeta-division/player-eko-abc.jpg'] = { author: 'ZETA公式', kind: 'photo' };
    f.links.x = 'https://x.com/zetadivision';
    f.hero = 'teams/zeta-division/hero-1.jpg';
    const r = applyTeamForm(base, f);
    assert.ok(r.ok);
    if (!r.ok) return;
    assert.deepEqual(r.team.playstyle, { text: '新しい説明', status: 'confirmed' });
    assert.equal(r.team.history, undefined);
    assert.equal(r.team.roster?.players?.[0].photo, 'teams/zeta-division/player-eko-abc.jpg');
    assert.equal(r.team.links?.x, 'https://x.com/zetadivision');
    const files = (r.team.image_credits || []).map((c) => c.file);
    assert.deepEqual(files, ['assets/img/teams/zeta-division/logo.png', 'teams/zeta-division/hero-1.jpg', 'teams/zeta-division/player-eko-abc.jpg']);
    assert.equal(r.team.image_credits?.[2].author, 'ZETA公式');
  });
  it('rejects bad input', () => {
    const bad = (mut: (f: ReturnType<typeof teamToForm>) => void) => {
      const f = teamToForm(base);
      mut(f);
      return applyTeamForm(base, f).ok;
    };
    assert.equal(bad((f) => (f.name = ' ')), false);
    assert.equal(bad((f) => (f.team_color = 'red')), false);
    assert.equal(bad((f) => (f.region = 'Mars')), false);
    assert.equal(bad((f) => (f.links.x = 'javascript:alert(1)')), false);
    assert.equal(bad((f) => (f.logo = 'teams/other-team/logo.png')), false);
    assert.equal(bad((f) => (f.players[0].photo = '../secret.png')), false);
  });
  it('validImage', () => {
    assert.ok(validImage('', 'a'));
    assert.ok(validImage('assets/img/teams/a/logo.png', 'a'));
    assert.ok(validImage('teams/a/logo-x.webp', 'a'));
    assert.equal(validImage('teams/b/logo.png', 'a'), false);
    assert.equal(validImage('https://evil.example/x.png', 'a'), false);
  });
});

describe('news body photos', () => {
  it('round-trips an image block and keeps text as text', () => {
    const p = imageBlock({ src: 'https://pbs.twimg.com/media/ABC.jpg?name=medium', credit: '画像：@valesports_jp', link: 'https://x.com/valesports_jp/status/123456' });
    const b = parseBlock(p);
    assert.equal(b.type, 'image');
    if (b.type === 'image') assert.equal(b.credit, '画像：@valesports_jp');
    assert.deepEqual(parseBlock('ふつうの段落'), { type: 'text', text: 'ふつうの段落' });
    assert.deepEqual(parseBlock('::image {broken'), { type: 'text', text: '::image {broken' });
    assert.deepEqual(textOnly(['a', p, 'b']), ['a', 'b']);
  });
  it('validates image sources and links', () => {
    assert.ok(checkImageBlock(imageBlock({ src: '2026-12-07-x/abc-photo.jpg' })).ok);
    assert.equal(checkImageBlock(imageBlock({ src: 'https://evil.example/a.jpg' })).ok, false);
    assert.equal(checkImageBlock(imageBlock({ src: '' })).ok, false);
    assert.equal(checkImageBlock(imageBlock({ src: 'https://pbs.twimg.com/media/A.jpg', link: 'javascript:alert(1)' })).ok, false);
    assert.equal(checkImageBlock(imageBlock({ src: '../x/a.jpg' })).ok, false);
  });
  it('draftToRow keeps photos and needs a text paragraph to publish', () => {
    const img = imageBlock({ src: 'https://pbs.twimg.com/media/A.jpg' });
    const d = { ...emptyDraft(), title: 't', slug: 'x', body: [img] };
    assert.equal(draftToRow(d, 'publish', new Set()).ok, false);
    const r = draftToRow({ ...d, body: ['本文', img] }, 'publish', new Set());
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.row.body.length, 2);
  });
});

describe('site settings (top image)', () => {
  const ok = { path: 'site/home-hero-abc123.jpg', alt: 'トロフィー', credit: '写真：Riot Games', focus_x: 140, focus_y: -3 };
  it('accepts an uploaded image and clamps the focus point', () => {
    const r = checkHomeHero(ok);
    assert.ok(r.ok);
    if (r.ok) assert.deepEqual([r.hero.focus_x, r.hero.focus_y], [100, 0]);
  });
  it('rejects other paths, and missing alt / credit', () => {
    assert.equal(checkHomeHero({ ...ok, path: 'teams/zeta/logo.png' }).ok, false);
    assert.equal(checkHomeHero({ ...ok, path: 'https://example.com/a.jpg' }).ok, false);
    assert.equal(checkHomeHero({ ...ok, alt: ' ' }).ok, false);
    assert.equal(checkHomeHero({ ...ok, credit: '' }).ok, false);
  });
  it('reads the stored row and drops broken values', () => {
    assert.equal(readSettings({ _site: { home_hero: ok } }).home_hero?.path, ok.path);
    assert.equal(readSettings({ _site: { home_hero: { path: 'x' } } }).home_hero, null);
    assert.deepEqual(readSettings(null), {});
  });
});
