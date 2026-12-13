// Rank recruitment as the site reads it from the bot (lib/bot/recruits.ts) — node:test: npm test. Fictional data only.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { discordUrl, isRecruitId, normRecruitList, openSpots, rankIcon, rankLabel } from '../lib/bot/recruits.ts';

describe('recruits', () => {
  it('normalises the bot list and drops broken rows', () => {
    const d = normRecruitList({
      register_url: 'https://evil.example/x',
      recruits: [
        { id: 'abc' },
        {
          id: '555000', title: 'まったり', formation: 'トリオ', max_players: 3, count: 2, created_at: 1, expires_at: 3601,
          vc: { mode: 'new', name: 'VALORANT 1' }, message_url: 'https://discord.com/channels/100000/777000/555000',
          slots: [{ kind: 'member', host: true, rank: { tier: 'gold', division: 2, label: 'ゴールド2' }, avatar: 'https://evil.example/a.png' }, { kind: 'reserved' }],
        },
      ],
    });
    assert.equal(d.register_url, null);
    assert.equal(d.recruits.length, 1);
    const r = d.recruits[0];
    assert.equal(openSpots(r), 1);
    assert.equal(r.slots[0].avatar, undefined); // only Discord's CDN
    assert.equal(rankIcon(r.slots[0].rank), '/assets/img/ranks/gold2.webp');
    assert.equal(rankLabel(r.slots[0].rank), 'ゴールド2');
  });

  it('rank icons and labels without a division', () => {
    assert.equal(rankIcon({ tier: 'radiant', division: null, label: null }), '/assets/img/ranks/radiant.webp');
    assert.equal(rankIcon({ tier: 'iron', division: null, label: null }), '/assets/img/ranks/iron1.webp');
    assert.equal(rankLabel({ tier: 'immortal', division: null, label: null }), 'イモータル');
    assert.equal(rankIcon({ tier: null, division: null, label: null }), null);
  });

  it('only opens Discord channel links', () => {
    assert.equal(discordUrl('https://discord.com/channels/100000/888000'), 'https://discord.com/channels/100000/888000');
    assert.equal(discordUrl('https://discord.com.evil.example/channels/1/2'), null);
    assert.equal(discordUrl('javascript:alert(1)'), null);
    assert.ok(isRecruitId('555000') && !isRecruitId('55a'));
  });
});
