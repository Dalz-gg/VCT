// /admin/site home first screen (lib/site-settings.ts): validation, link rules, fallback. Fictional values only.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkHomeTop, checkHref, defaultHomeTop, isDiscordHref, readHomeTop, sameHomeTop, themeClass, visibleSide, withLegacyImage } from '../lib/site-settings.ts';

const D = defaultHomeTop('https://discord.gg/example');
const form = (o: Record<string, unknown> = {}) => ({ ...D, title: D.title.join('\n'), lead: D.lead.join('\n'), ...o });

describe('checkHref', () => {
  it('accepts same-site paths, anchors and http(s) URLs', () => {
    for (const h of ['/format', '/live/kickoff#bracket', '#explore', 'https://example.com/a?b=1', 'http://example.com']) assert.equal(checkHref(h), h);
  });
  it('rejects other schemes, protocol-relative, spaces and junk', () => {
    for (const h of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,x', '//evil.example', '/\\evil', 'format', '/a b', 'https://user:pw@example.com', 'mailto:a@example.com', '', ' ', 42, null, `/${'a'.repeat(400)}`])
      assert.equal(checkHref(h), null, String(h));
  });
});

describe('checkHomeTop', () => {
  it('accepts the built-in screen (strings or arrays)', () => {
    const r = checkHomeTop(form());
    assert.ok(r.ok);
    if (r.ok) assert.ok(sameHomeTop(r.value, D));
    assert.ok(checkHomeTop(D).ok);
  });
  it('cleans lines: trims, drops empty lines and control characters', () => {
    const r = checkHomeTop(form({ title: '  一行目 \n\n\u0007二行目\r\n', kicker: '  Fan   Guide ' }));
    assert.ok(r.ok);
    if (r.ok) {
      assert.deepEqual(r.value.title, ['一行目', '二行目']);
      assert.equal(r.value.kicker, 'Fan Guide');
    }
  });
  it('enforces lengths and line counts', () => {
    assert.equal(checkHomeTop(form({ title: '' })).ok, false);
    assert.equal(checkHomeTop(form({ title: 'a\nb\nc\nd' })).ok, false);
    assert.equal(checkHomeTop(form({ title: 'あ'.repeat(15) })).ok, false);
    assert.ok(checkHomeTop(form({ title: 'あ'.repeat(14) })).ok);
    assert.equal(checkHomeTop(form({ lead: 'あ'.repeat(81) })).ok, false);
    assert.equal(checkHomeTop(form({ kicker: 'a'.repeat(33) })).ok, false);
    assert.equal(checkHomeTop(form({ primary: { label: 'あ'.repeat(17), href: '/format' } })).ok, false);
  });
  it('buttons: the first is required, the second may be removed but not half-filled', () => {
    assert.equal(checkHomeTop(form({ primary: { label: '', href: '/format' } })).ok, false);
    assert.equal(checkHomeTop(form({ primary: { label: 'しくみ', href: 'javascript:alert(1)' } })).ok, false);
    const r = checkHomeTop(form({ secondary: { label: '', href: '' } }));
    assert.ok(r.ok && r.value.secondary === null);
    assert.equal(checkHomeTop(form({ secondary: { label: '参加', href: '' } })).ok, false);
    assert.equal(checkHomeTop(form({ secondary: { label: '', href: '/news' } })).ok, false);
  });
  it('image: a built-in id or an uploaded site/home-hero-* object with alt and credit', () => {
    assert.ok(checkHomeTop(form({ image: { kind: 'asset', id: 'zeta-team', focus_x: 140, focus_y: -2 } })).ok);
    const r = checkHomeTop(form({ image: { kind: 'asset', id: 'zeta-team', focus_x: 140, focus_y: -2 } }));
    if (r.ok && r.value.image.kind === 'asset') assert.deepEqual([r.value.image.focus_x, r.value.image.focus_y], [100, 0]);
    assert.equal(checkHomeTop(form({ image: { kind: 'asset', id: 'toString' } })).ok, false);
    const up = { kind: 'upload', path: 'site/home-hero-abc123.webp', alt: '説明', credit: '写真：テスト', focus_x: 50, focus_y: 50 };
    assert.ok(checkHomeTop(form({ image: up })).ok);
    assert.equal(checkHomeTop(form({ image: { ...up, path: 'https://example.com/a.jpg' } })).ok, false);
    assert.equal(checkHomeTop(form({ image: { ...up, path: 'teams/x/logo.png' } })).ok, false);
    assert.equal(checkHomeTop(form({ image: { ...up, alt: '' } })).ok, false);
    assert.equal(checkHomeTop(form({ image: { kind: 'remote', src: 'https://example.com/a.jpg' } })).ok, false);
  });
});

describe('readHomeTop / legacy image', () => {
  it('falls back to the built-in screen when the stored value is missing or broken', () => {
    assert.equal(readHomeTop(null, D), D);
    assert.equal(readHomeTop({ title: [] }, D), D);
    assert.equal(readHomeTop({ ...D, primary: { label: 'x', href: 'javascript:x' } }, D), D);
    const ok = readHomeTop({ ...D, title: ['保存した見出し'], updated_at: '2026-12-01T00:00:00Z' }, D);
    assert.deepEqual(ok.title, ['保存した見出し']);
    assert.equal(ok.updated_at, '2026-12-01T00:00:00Z');
  });
  it('uses the image saved by the old editor while nothing else is saved', () => {
    const t = withLegacyImage(D, { path: 'site/home-hero-abc123.jpg', alt: 'a', credit: 'c', focus_x: 10, focus_y: 20 });
    assert.equal(t.image.kind, 'upload');
    assert.deepEqual(t.title, D.title);
    assert.equal(withLegacyImage(D, null), D);
  });
  it('detects Discord invite links for the Discord-style button', () => {
    assert.ok(isDiscordHref('https://discord.gg/example'));
    assert.equal(isDiscordHref('https://example.com/discord.gg/x'), false);
  });
});

describe('side cards + theme', () => {
  it('old saved values (no side / theme) get the built-in cards and colors', () => {
    const { side: _s, theme: _t, ...old } = D;
    const r = readHomeTop(old, D);
    assert.deepEqual(r.side, D.side);
    assert.deepEqual(r.theme, { card: 'glass', accent: 'red' });
    assert.deepEqual(visibleSide(r.side), ['next', 'bracket', 'me']);
  });
  it('cleans the order (unknown / duplicate ids dropped, missing ones appended) and hidden list', () => {
    const r = checkHomeTop(form({ side: { ...D.side, order: ['me', 'x', 'me', 'next'], hidden: ['bracket', 'nope'] } }));
    assert.ok(r.ok);
    if (r.ok) {
      assert.deepEqual(r.value.side.order, ['me', 'next', 'bracket', 'custom']);
      assert.deepEqual(r.value.side.hidden, ['bracket']);
      assert.deepEqual(visibleSide(r.value.side), ['me', 'next']);
    }
  });
  it('custom card: needs a title and a safe link; shown only when set', () => {
    const c = { kicker: 'Event', title: '観戦会のお知らせ', sub: '', href: '/live' };
    const r = checkHomeTop(form({ side: { ...D.side, custom: c, order: ['custom', 'next', 'bracket', 'me'] } }));
    assert.ok(r.ok);
    if (r.ok) assert.deepEqual(visibleSide(r.value.side), ['custom', 'next', 'bracket', 'me']);
    assert.equal(checkHomeTop(form({ side: { ...D.side, custom: { ...c, title: '' } } })).ok, false);
    assert.equal(checkHomeTop(form({ side: { ...D.side, custom: { ...c, href: 'javascript:alert(1)' } } })).ok, false);
    assert.equal(checkHomeTop(form({ side: { ...D.side, custom: { ...c, title: 'あ'.repeat(25) } } })).ok, false);
  });
  it('texts: bracket label and マイページ title are required, lengths are limited', () => {
    assert.equal(checkHomeTop(form({ side: { ...D.side, bracket_label: ' ' } })).ok, false);
    assert.equal(checkHomeTop(form({ side: { ...D.side, me_title: '' } })).ok, false);
    assert.equal(checkHomeTop(form({ side: { ...D.side, me_sub: 'あ'.repeat(33) } })).ok, false);
    assert.ok(checkHomeTop(form({ side: { ...D.side, me_sub: '' } })).ok);
  });
  it('unknown theme values fall back; known ones give class names', () => {
    const r = checkHomeTop(form({ theme: { card: 'pink', accent: 'outline' } }));
    assert.ok(r.ok);
    if (r.ok) {
      assert.deepEqual(r.value.theme, { card: 'glass', accent: 'outline' });
      assert.equal(themeClass(r.value.theme), 'ht-c-glass ht-a-outline');
    }
  });
});
