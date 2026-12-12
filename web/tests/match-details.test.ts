// Post-match details: Negitaku page parser, import plan (team order, missing rounds), round / side maths.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildImport, flagToIso, parseNegitaku, playerSrc, sideAt } from '../lib/live/negitaku.ts';
import { buildResult, cleanRounds, halves, sideOf, teamSums } from '../lib/live/result.ts';
import type { MatchMap, Round, StatRow } from '../lib/live/types.ts';

const row = (flag: string, ign: string, agent: string, all: number[], atk: number[], def: number[]) => `
<tr><th scope="row"> <span> <span role="img" aria-label="x">${flag}</span> ${ign} </span></th><td> <span> <img src="a.webp" alt="${agent}" width="64"> </span></td>
<td data-stat="kills" data-all="${all[0]}" data-attack="${atk[0]}" data-defense="${def[0]}">${all[0]}</td>
<td data-stat="deaths" data-all="${all[1]}" data-attack="${atk[1]}" data-defense="${def[1]}">${all[1]}</td>
<td data-stat="assists" data-all="${all[2]}" data-attack="${atk[2]}" data-defense="${def[2]}">${all[2]}</td>
<td data-stat="diff" data-all="&minus;2" data-attack="±0" data-defense="−2">−2</td></tr>`;
const table = (team: string, rows: string) => `<table><caption>${team}の選手スタッツ</caption><thead><tr><th>選手</th></tr></thead><tbody>${rows}</tbody></table>`;
const rd = (n: number, who: string, side: string, how: string, s1: number, s2: number) =>
  `<div title="R${n} ${who}(${side}) ${how} ${s1}-${s2}"> <span>${n}</span></div>`;

// REJECT 2-1 MURASH over 3 rounds of a short "map" (enough to exercise the parser)
const HTML = `<html><head><title>REJECT 0-1 MURASH GAMING &#8211; 2027 VCT Pacific Kickoff Japan Qualifier &#8211; Negitaku.org esports</title></head><body>
<section id="map-all" data-tabpanel aria-labelledby="map-all-heading"><h2>全マップ合計</h2>${table('REJECT', '')}</section>
<section id="map-1" data-tabpanel aria-labelledby="map-1-heading"><div><div> <span> <span role="img" aria-label="日本">🇯🇵</span> <span>REJECT</span> </span> <span>1</span></div>
<h2 id="map-1-heading"> <span>マップ1</span> <span>Sunset</span></h2><div> <span> <span role="img" aria-label="日本">🇯🇵</span> <span>MURASH GAMING</span> </span> <span>2</span></div></div>
<a href="https://www.youtube.com/watch?v=abc&#038;t=10s" target="_blank">▶ このマップのアーカイブを見る</a>
<h3>ラウンド経緯</h3><div>${rd(1, 'RC', 'ディフェンダー', '殲滅', 1, 0)}${rd(2, 'MRG', 'アタッカー', 'スパイク爆破', 1, 1)}${rd(3, 'MRG', 'アタッカー', '時間切れ', 1, 2)}</div>
<h3>試合スタッツ</h3>${table('REJECT', row('🇵🇭', 'Jremy', 'Sage', [5, 3, 1], [2, 1, 0], [3, 2, 1]))}${table('MURASH GAMING', row('🇰🇷', 'Seoldam', 'KAY/O', [4, 4, 2], [3, 2, 1], [1, 2, 1]))}
</section></body></html>`;

describe('Negitaku parser', () => {
  it('reads teams, map, rounds, VOD and per-side K/D/A', () => {
    const r = parseNegitaku(HTML);
    assert.equal(r.team1, 'REJECT');
    assert.equal(r.team2, 'MURASH GAMING');
    assert.equal(r.maps.length, 1);
    const m = r.maps[0];
    assert.deepEqual([m.order, m.name, m.score1, m.score2], [1, 'Sunset', 1, 2]);
    assert.equal(m.vod, 'https://www.youtube.com/watch?v=abc&t=10s');
    assert.deepEqual(m.rounds, [
      { w: 1, side: 'def', how: 'elim' },
      { w: 2, side: 'atk', how: 'boom' },
      { w: 2, side: 'atk', how: 'time' },
    ]);
    assert.equal(m.teams.length, 2);
    assert.deepEqual(m.teams[0].players[0], { ign: 'Jremy', country: 'PH', agent: 'Sage', all: { k: 5, d: 3, a: 1 }, atk: { k: 2, d: 1, a: 0 }, def: { k: 3, d: 2, a: 1 } });
    assert.equal(m.teams[1].players[0].agent, 'KAY/O');
    assert.deepEqual(r.warnings, []);
  });
  it('flag emoji → ISO code', () => {
    assert.equal(flagToIso('🇯🇵'), 'JP');
    assert.equal(flagToIso('JP'), null);
  });
  it('rejects a round list whose score does not add up', () => {
    const bad = HTML.replace('R3 MRG(アタッカー) 時間切れ 1-2', 'R3 MRG(アタッカー) 時間切れ 1-3');
    const r = parseNegitaku(bad);
    assert.deepEqual(r.maps[0].rounds, []);
    assert.ok(r.warnings.some((w) => w.includes('R3')));
  });
});

describe('import plan', () => {
  const nt = parseNegitaku(HTML);
  const ours = { id: 7, team1_name: 'REJECT', team2_name: 'MURASH GAMING', team1_slug: 'reject', team2_slug: 'murash-gaming' };
  it('keeps the order and team slugs when the teams match', () => {
    const p = buildImport(nt, ours, [{ map_order: 1, map_name: 'Sunset', score1: 1, score2: 2 }]);
    assert.equal(p.flipped, false);
    assert.equal(p.maps[0].rounds[0].w, 1);
    assert.equal(p.maps[0].stats[0].team_slug, 'reject');
    assert.equal(p.maps[0].stats[0].src, playerSrc('Jremy'));
    assert.deepEqual(p.warnings, []);
  });
  it('flips round winners when Negitaku lists the teams the other way round', () => {
    const p = buildImport(nt, { ...ours, team1_name: 'MURASH GAMING', team2_name: 'REJECT', team1_slug: 'murash-gaming', team2_slug: 'reject' }, [
      { map_order: 1, map_name: 'Sunset', score1: 2, score2: 1 },
    ]);
    assert.equal(p.flipped, true);
    assert.deepEqual(p.maps[0].rounds.map((r) => r.w), [2, 1, 1]);
    assert.equal(p.maps[0].stats.find((s) => s.ign === 'Jremy')?.team_slug, 'reject');
  });
  it('fills in a round missing at the source from the final score (est), with the side from the halves', () => {
    const p = buildImport(nt, ours, [{ map_order: 1, map_name: 'Sunset', score1: 1, score2: 3 }]);
    const last = p.maps[0].rounds[3];
    assert.deepEqual(last, { w: 2, side: 'atk', how: null, est: true });
    assert.match(p.maps[0].detail_note || '', /R4/);
  });
  it('skips rounds when the scores disagree otherwise, and maps whose name differs', () => {
    const p = buildImport(nt, ours, [{ map_order: 1, map_name: 'Sunset', score1: 5, score2: 2 }]);
    assert.deepEqual(p.maps[0].rounds, []);
    const q = buildImport(nt, ours, [{ map_order: 1, map_name: 'Lotus', score1: 1, score2: 2 }]);
    assert.equal(q.maps.length, 0);
    const r = buildImport(nt, { ...ours, team2_name: 'FENNEL', team2_slug: 'fennel' }, []);
    assert.equal(r.maps.length, 0);
    assert.ok(r.warnings.length);
  });
});

describe('rounds and sides', () => {
  const R = (w: 1 | 2, side: 'atk' | 'def'): Round => ({ w, side, how: 'elim' });
  it('sideAt: halves of 12, then one round each in overtime starting on the first-half side', () => {
    assert.equal(sideAt(1, 'atk'), 'atk');
    assert.equal(sideAt(12, 'atk'), 'atk');
    assert.equal(sideAt(13, 'atk'), 'def');
    assert.equal(sideAt(24, 'atk'), 'def');
    assert.equal(sideAt(25, 'atk'), 'atk');
    assert.equal(sideAt(26, 'atk'), 'def');
  });
  it('sideOf works back from any known round (incl. overtime)', () => {
    const rs: Round[] = Array.from({ length: 26 }, (_, i) => ({ w: 1, side: null, how: null }));
    rs[25] = R(1, 'def'); // team1 on defence in round 26 → team1 started on attack
    assert.equal(sideOf(rs, 1, 0), 'atk');
    assert.equal(sideOf(rs, 2, 0), 'def');
    assert.equal(sideOf(rs, 1, 12), 'def');
    assert.equal(sideOf(rs, 1, 24), 'atk');
  });
  it('halves / team sums / pistols', () => {
    // team1 attacks first: wins R1 (atk), loses R2–R12, wins R13 (def) … R14
    const rs: Round[] = [R(1, 'atk'), ...Array.from({ length: 11 }, () => R(2, 'def')), R(1, 'def'), R(1, 'def')];
    assert.deepEqual(halves(rs), [{ label: '前半', s1: 1, s2: 11 }, { label: '後半', s1: 2, s2: 0 }]);
    const [a, b] = teamSums(rs);
    assert.deepEqual(a, { won: 3, atkWon: 1, atkPlayed: 12, defWon: 2, defPlayed: 2, pistolWon: 2, pistolPlayed: 2 });
    assert.equal(b.defWon, 11);
    assert.equal(b.atkPlayed, 2);
  });
  it('cleanRounds drops malformed jsonb', () => {
    assert.deepEqual(cleanRounds('x'), []);
    assert.deepEqual(cleanRounds([{ w: 1, side: 'atk', how: 'boom' }, { w: 3 }]), [{ w: 1, side: 'atk', how: 'boom' }]);
    assert.deepEqual(cleanRounds([{ w: 2, side: 'zz', how: 'zz', est: true }]), [{ w: 2, side: null, how: null, est: true }]);
  });
});

describe('buildResult', () => {
  const map = (id: number, order: number, s1: number, s2: number): MatchMap => ({ id, match_id: 1, map_order: order, map_name: `M${order}`, score1: s1, score2: s2, picked_by: null, status: 'finished' });
  const st = (id: number, mapId: number, pid: number, team: string, k: number, d: number): StatRow => ({
    id, match_map_id: mapId, player_id: pid, team_slug: team, agent: pid === 1 ? 'Sage' : 'Jett', rating: null, acs: null, kills: k, deaths: d, assists: 1,
    kd_diff: k - d, kast: null, adr: null, hs_pct: null, first_kills: null, first_deaths: null,
  });
  it('per-map panels + 全マップ totals, side splits summed, extra columns only when present', () => {
    const panels = buildResult({
      team1: { slug: 'a', name: 'A' }, team2: { slug: 'b', name: 'B' },
      maps: [map(10, 1, 13, 5), map(11, 2, 13, 11)],
      details: [{ id: 10, rounds: [{ w: 1, side: 'atk', how: 'elim' }], vod_url: 'https://y/1', detail_note: null }],
      stats: [st(1, 10, 1, 'a', 20, 10), st(2, 10, 2, 'b', 9, 18), st(3, 11, 1, 'a', 15, 15), st(4, 11, 2, 'b', 12, 14)],
      sides: [
        { id: 1, sides: { atk: { k: 12, d: 5, a: 0 }, def: { k: 8, d: 5, a: 1 } } },
        { id: 2, sides: { atk: { k: 4, d: 9, a: 0 }, def: { k: 5, d: 9, a: 1 } } },
        { id: 3, sides: { atk: { k: 7, d: 7, a: 1 }, def: { k: 8, d: 8, a: 0 } } },
        { id: 4, sides: { atk: { k: 6, d: 7, a: 0 }, def: { k: 6, d: 7, a: 1 } } },
      ],
      players: [
        { id: 1, ign: 'p1', name: null, country: 'JP', team_slug: 'a', role: null, photo_path: null, source_id: null },
        { id: 2, ign: 'p2', name: null, country: 'KR', team_slug: 'b', role: null, photo_path: null, source_id: null },
      ],
      pickLabel: () => '',
      winnerOf: (m) => ((m.score1 ?? 0) > (m.score2 ?? 0) ? 1 : 2),
    });
    assert.deepEqual(panels.map((p) => p.key), ['all', 'm1', 'm2']);
    const all = panels[0];
    assert.deepEqual([all.s1, all.s2, all.winner], [2, 0, 1]);
    assert.deepEqual(all.rows[0][0].all.k, 35);
    assert.deepEqual([all.rows[0][0].atk?.k, all.rows[0][0].atk?.d, all.rows[0][0].atk?.a], [19, 12, 1]);
    assert.deepEqual(all.rows[0][0].agents, ['Sage']);
    assert.equal(all.hasSides, true);
    assert.deepEqual(all.extra, []);
    assert.equal(panels[1].vod, 'https://y/1');
    assert.equal(panels[1].rounds.length, 1);
    assert.equal(panels[2].rounds.length, 0);
  });
});

describe('VLR merge', async () => {
  const { parseVlr, mergeVlr } = await import('../lib/live/vlr.ts');
  const sq = (both: string, t: string, ct: string) => `<span class="stats-sq"><span class="side mod-both">${both}</span><span class="side mod-t">${t}</span><span class="side mod-ct">${ct}</span></span>`;
  const vrow = (ign: string) => `<div class="ovw-row"><div class="ovw-cell mod-player"><div class="ovw-player"><i class="flag mod-ph" title="Philippines"></i><a href="/player/1/x"><div class="ovw-player-name text-of">${ign}</div></a></div></div>
<div class="ovw-cell mod-agents"><img src="/img/vlr/game/agents/sage.png" alt="sage" title="Sage"></div>
<div class="ovw-cell" data-col="rating2">${sq('1.30', '1.51', '1.18')}</div><div class="ovw-cell" data-col="acs">${sq('280', '283', '279')}</div>
<div class="ovw-cell mod-kda"><span class="stats-sq mod-kda"><span class="ovw-kda-stat" data-col="kills"><span class="side mod-both">5</span><span class="side mod-t">2</span><span class="side mod-ct">3</span></span>/<span class="ovw-kda-stat" data-col="deaths"><span class="side mod-both">3</span><span class="side mod-t">1</span><span class="side mod-ct">2</span></span>/<span class="ovw-kda-stat" data-col="assists"><span class="side mod-both">1</span><span class="side mod-t">0</span><span class="side mod-ct">1</span></span></span></div>
<div class="ovw-cell" data-col="kast">${sq('63%', '57%', '67%')}</div><div class="ovw-cell" data-col="adr">${sq('175', '176', '174')}</div><div class="ovw-cell" data-col="hsp">${sq('37%', '39%', '36%')}</div>
<div class="ovw-cell" data-col="fb">${sq('0', '0', '0')}</div><div class="ovw-cell" data-col="fd">${sq('3', '0', '3')}</div></div>`;
  const rnd = (n: number, win: 0 | 1, side: string, how: string) =>
    `<div class="vlr-rounds-row-col" title="x"><div class="rnd-num">${n}</div>${[0, 1].map((i) => (i === win ? `<div class="rnd-sq mod-win mod-${side}"><img src="/img/vlr/game/round/${how}.webp"></div>` : '<div class="rnd-sq "></div>')).join('')}</div>`;
  const VLR = `<div class="vm-stats-game " data-game-id="1"><div class="vm-stats-game-header"><div class="team-name">REJECT</div><div class="map"><div class="map-name"><span>Sunset <span class="picked">PICK</span></span></div></div><div class="team-name">Murash Gaming</div></div>
${rnd(1, 0, 'ct', 'elim')}${rnd(2, 1, 't', 'boom')}${rnd(3, 1, 't', 'time')}${rnd(4, 1, 't', 'defuse')}
<div class="ovw-table">${vrow('Jremy')}</div><div class="ovw-table">${vrow('Seoldam')}</div></div>
<div class="vm-stats-game mod-active" data-game-id="all"></div>`;
  it('parses map, rounds and per-side rate stats', () => {
    const v = parseVlr(VLR);
    assert.equal(v.length, 1);
    assert.equal(v[0].name, 'Sunset');
    assert.deepEqual(v[0].rounds.map((r) => [r.w, r.side, r.how]), [[1, 'def', 'elim'], [2, 'atk', 'boom'], [2, 'atk', 'time'], [2, 'atk', 'defuse']]);
    assert.deepEqual(v[0].teams[0].players[0].all, { k: 5, d: 3, a: 1, rating: 1.3, acs: 280, kast: 63, adr: 175, hs: 37, fk: 0, fd: 3 });
    assert.equal(v[0].teams[0].players[0].atk?.acs, 283);
  });
  it('adds rate stats; replaces rounds and K/D/A only where Negitaku stopped short', () => {
    const nt = parseNegitaku(HTML);
    const ours = { id: 7, team1_name: 'REJECT', team2_name: 'MURASH GAMING', team1_slug: 'reject', team2_slug: 'murash-gaming' };
    const full = mergeVlr(buildImport(nt, ours, [{ map_order: 1, map_name: 'Sunset', score1: 1, score2: 2 }]), parseVlr(VLR));
    const j = full.maps[0].stats.find((s) => s.ign === 'Jremy')!;
    assert.deepEqual([j.acs, j.kills, j.sides.atk?.acs, j.sides.atk?.k], [280, 5, 283, 2]);
    assert.equal(full.maps[0].rounds.length, 3);
    const cut = mergeVlr(buildImport(nt, ours, [{ map_order: 1, map_name: 'Sunset', score1: 1, score2: 3 }]), parseVlr(VLR));
    assert.deepEqual(cut.maps[0].rounds.map((r) => [r.how, !!r.est]), [['elim', false], ['boom', false], ['time', false], ['defuse', false]]);
    assert.match(cut.maps[0].detail_note || '', /VLR/);
  });
  it('builds a plan from VLR alone (teams in either order, rounds only when the score adds up)', async () => {
    const { buildImportFromVlr } = await import('../lib/live/vlr.ts');
    const v = parseVlr(VLR);
    const same = buildImportFromVlr(v, { id: 9, team1_name: 'REJECT', team2_name: 'MURASH GAMING', team1_slug: 'reject', team2_slug: 'murash-gaming' }, [{ map_order: 2, map_name: 'Sunset', score1: 1, score2: 3 }]);
    assert.equal(same.from, 'vlr');
    assert.equal(same.maps[0].map_order, 2);
    assert.deepEqual(same.maps[0].rounds.map((r) => r.w), [1, 2, 2, 2]);
    const j = same.maps[0].stats.find((s) => s.ign === 'Jremy')!;
    assert.deepEqual([j.team_slug, j.agent, j.kills, j.acs, j.sides.def?.k], ['reject', 'Sage', 5, 280, 3]);
    const flip = buildImportFromVlr(v, { id: 9, team1_name: 'Murash Gaming', team2_name: 'REJECT', team1_slug: 'murash-gaming', team2_slug: 'reject' }, [{ map_order: 1, map_name: 'Sunset', score1: 3, score2: 1 }]);
    assert.deepEqual(flip.maps[0].rounds.map((r) => r.w), [2, 1, 1, 1]);
    assert.equal(flip.maps[0].stats.find((s) => s.ign === 'Seoldam')!.team_slug, 'murash-gaming');
    const bad = buildImportFromVlr(v, { id: 9, team1_name: 'REJECT', team2_name: 'MURASH GAMING', team1_slug: 'reject', team2_slug: 'murash-gaming' }, [{ map_order: 1, map_name: 'Sunset', score1: 13, score2: 3 }]);
    assert.equal(bad.maps[0].rounds.length, 0);
    assert.equal(bad.maps[0].stats.length, 2);
    const other = buildImportFromVlr(v, { id: 9, team1_name: 'A', team2_name: 'B', team1_slug: 'a', team2_slug: 'b' }, []);
    assert.equal(other.maps.length, 0);
  });
});
