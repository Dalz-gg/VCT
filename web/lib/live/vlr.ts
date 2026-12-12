// Parse a finished VLR.gg match page (per-map player stats with attack / defence splits) — used by
// scripts/import-negitaku.ts --vlr to add Rating / ACS / KAST / ADR / HS% / FK / FD to the Negitaku import, and
// (buildImportFromVlr, `<id>=vlr:<page>`) as the only source for events Negitaku has no match pages for.
// Pure (no DOM, unit-tested). Never used at request time.
import { decode, norm, playerSrc } from './negitaku.ts';
import type { ImportMap, ImportPlan, ImportStat, OurMap, OurMatch } from './negitaku.ts';
import type { Round, RoundHow, SideLine } from './types.ts';

export interface VlrPlayer {
  ign: string;
  country: string | null;
  agents: string[];
  all: SideLine;
  atk: SideLine | null;
  def: SideLine | null;
}
export interface VlrMap {
  name: string;
  /** two teams in page order (left, right) */
  teams: { name: string; players: VlrPlayer[] }[];
  /** w = 1 → the left team */
  rounds: Round[];
}

const HOW: Record<string, RoundHow> = { elim: 'elim', boom: 'boom', defuse: 'defuse', time: 'time' };
function parseRounds(sec: string): Round[] {
  const out: Round[] = [];
  const cols = sec.split(/<div class="vlr-rounds-row-col[^"]*"/).slice(1);
  for (const c of cols) {
    if (!/class="rnd-num">\s*\d+/.test(c)) continue;
    const sq = [...c.matchAll(/<div class="rnd-sq([^"]*)">([\s\S]*?)<\/div>/g)];
    const wi = sq.findIndex((m) => /mod-win/.test(m[1]));
    if (wi < 0 || wi > 1) break;
    const side = /mod-t\b/.test(sq[wi][1]) ? 'atk' : /mod-ct\b/.test(sq[wi][1]) ? 'def' : null;
    const how = HOW[/round\/([a-z]+)\./.exec(sq[wi][2])?.[1] ?? ''] ?? null;
    out.push({ w: (wi + 1) as 1 | 2, side, how });
  }
  return out;
}

const num = (s: string | undefined): number | null => {
  if (s == null) return null;
  const t = decode(s).replace(/[%\s]/g, '').replace(/[−–]/g, '-');
  if (!/^[+-]?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
};
const strip = (s: string) => decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

function sideVals(cell: string): { both: number | null; t: number | null; ct: number | null } {
  const g = (k: string) => num(new RegExp(`class="side mod-${k}[^"]*">([^<]*)<`).exec(cell)?.[1]);
  return { both: g('both'), t: g('t'), ct: g('ct') };
}

function parseRow(row: string): VlrPlayer | null {
  const ign = strip(/class="ovw-player-name[^"]*">([\s\S]*?)<\/div>/.exec(row)?.[1] ?? '');
  if (!ign) return null;
  const cc = /<i class="flag mod-([a-z]{2})"/.exec(row)?.[1];
  const agents = [...row.matchAll(/<img[^>]*agents\/[^"]*"[^>]*title="([^"]+)"/g)].map((m) => decode(m[1]));
  const col = (k: string) => {
    const m = new RegExp(`data-col="${k}">([\\s\\S]*?)</span></span>`).exec(row);
    return m ? sideVals(m[1] + '</span>') : { both: null, t: null, ct: null };
  };
  const cols = {
    k: col('kills'), d: col('deaths'), a: col('assists'), rating: col('rating2'), acs: col('acs'), kast: col('kast'), adr: col('adr'),
    hs: col('hsp'), fk: col('fb'), fd: col('fd'),
  };
  const line = (w: 'both' | 't' | 'ct'): SideLine | null => {
    const k = cols.k[w];
    const d = cols.d[w];
    const a = cols.a[w];
    if (k == null || d == null || a == null) return null;
    return { k, d, a, rating: cols.rating[w], acs: cols.acs[w], kast: cols.kast[w], adr: cols.adr[w], hs: cols.hs[w], fk: cols.fk[w], fd: cols.fd[w] };
  };
  const all = line('both');
  if (!all) return null;
  return { ign, country: cc ? cc.toUpperCase() : null, agents, all, atk: line('t'), def: line('ct') };
}

export function parseVlr(html: string): VlrMap[] {
  const out: VlrMap[] = [];
  const parts = html.split(/<div class="vm-stats-game[^"]*" data-game-id="([^"]+)">/);
  for (let i = 1; i + 1 < parts.length; i += 2) {
    if (parts[i] === 'all') continue;
    const sec = parts[i + 1];
    const mn = /<div class="map-name">([\s\S]*?)(?:<span class="picked|<\/div>)/.exec(sec);
    const name = strip(mn?.[1] ?? '');
    const teamNames = [...sec.split(/class="ovw-table"/)[0].matchAll(/<div class="team-name">([\s\S]*?)<\/div>/g)].map((m) => strip(m[1]));
    const tables = sec.split(/<div class="ovw-table">/).slice(1);
    const teams = tables.slice(0, 2).map((t, j) => ({
      name: teamNames[j] || '',
      players: t
        .split(/<div class="ovw-row">/)
        .slice(1)
        .map(parseRow)
        .filter((x): x is VlrPlayer => !!x),
    }));
    if (name) out.push({ name, teams, rounds: parseRounds(sec.split(/<div class="ovw-table">/)[0]) });
  }
  return out;
}

// ------------------------------------------------------------------ merge into a Negitaku import plan

const key = (s: string) => s.normalize('NFKC').toLowerCase();
const rate = (x: SideLine | null) =>
  x ? { rating: x.rating ?? null, acs: x.acs ?? null, kast: x.kast ?? null, adr: x.adr ?? null, hs: x.hs ?? null, fk: x.fk ?? null, fd: x.fd ?? null } : {};

/**
 * Adds Rating / ACS / KAST / ADR / HS% / FK / FD (all and per side) from VLR to the plan, matched by map name and IGN.
 * K/D/A stay Negitaku's, except on a map whose Negitaku record stops short (est rounds): there the full VLR rounds and
 * K/D/A replace it when they add up to the final score.
 */
export function mergeVlr(plan: ImportPlan, vlr: VlrMap[]): ImportPlan {
  const warnings = [...plan.warnings];
  const maps = plan.maps.map((m) => {
    const v = vlr.find((x) => key(x.name) === key(m.map_name));
    if (!v) {
      warnings.push(`VLR: マップ「${m.map_name}」がありません`);
      return m;
    }
    const vp = new Map(v.teams.flatMap((t, ti) => t.players.map((p) => [key(p.ign), { p, ti }] as const)));
    // orientation: is the VLR left team our team1? (from the players, team names differ between sites)
    const slug1 = plan.team1_slug;
    let leftIs1 = 0;
    for (const s of m.stats) {
      const hit = vp.get(key(s.ign));
      if (hit) leftIs1 += (hit.ti === 0) === (s.team_slug === slug1) ? 1 : -1;
    }
    const team1Left = leftIs1 >= 0;
    const vRounds: Round[] = v.rounds.map((r) => ({ ...r, w: ((r.w === 1) === team1Left ? 1 : 2) as 1 | 2 }));
    const incomplete = m.rounds.some((r) => r.est);
    const total = m.rounds.length;
    const useVlr = incomplete && vRounds.length === total &&
      vRounds.filter((r) => r.w === 1).length === m.rounds.filter((r) => r.w === 1).length;
    if (incomplete && !useVlr) warnings.push(`VLR: ${m.map_name} のラウンド数が合わないため補完のまま`);
    if (!incomplete && vRounds.length && vRounds.length === total) {
      const diff = vRounds.findIndex((r, i) => r.w !== m.rounds[i].w);
      if (diff >= 0) warnings.push(`VLR: ${m.map_name} R${diff + 1} の勝者が Negitaku と違います(Negitaku を採用)`);
    }
    let missing = 0;
    const stats = m.stats.map((s) => {
      const hit = vp.get(key(s.ign));
      if (!hit) {
        missing++;
        return s;
      }
      const p = hit.p;
      if (useVlr) {
        return {
          ...s, kills: p.all.k, deaths: p.all.d, assists: p.all.a, ...rate(p.all),
          sides: { atk: p.atk ? { ...p.atk } : null, def: p.def ? { ...p.def } : null },
        };
      }
      return {
        ...s, ...rate(p.all),
        sides: {
          atk: s.sides.atk ? { ...s.sides.atk, ...rate(p.atk) } : null,
          def: s.sides.def ? { ...s.sides.def, ...rate(p.def) } : null,
        },
      };
    });
    if (missing) warnings.push(`VLR: ${m.map_name} で ${missing} 人が見つかりません(IGN 違い?)`);
    return {
      ...m, stats,
      rounds: useVlr ? vRounds : m.rounds,
      detail_note: useVlr ? 'Negitaku の記録が途中までのため、このマップのラウンド経緯・選手スタッツは VLR.gg の記録です。' : m.detail_note,
    };
  });
  return { ...plan, maps, warnings };
}

// ------------------------------------------------------------------ plan from VLR alone

/**
 * Import plan from a VLR.gg match page only (rounds, K/D/A, rate stats, per side, agent). Teams are matched by name
 * (either order); a map is used when its name matches ours, and its rounds only when they add up to our map score.
 */
export function buildImportFromVlr(vlr: VlrMap[], m: OurMatch, maps: OurMap[]): ImportPlan {
  const warnings: string[] = [];
  const n1 = norm(m.team1_name || m.team1_slug);
  const n2 = norm(m.team2_name || m.team2_slug);
  const first = vlr[0]?.teams.map((t) => norm(t.name)) || [];
  let flipped = false;
  if (first[0] === n1 && first[1] === n2) flipped = false;
  else if (first[0] === n2 && first[1] === n1) flipped = true;
  else {
    warnings.push(`チームが一致しません: VLR「${vlr[0]?.teams.map((t) => t.name).join(' / ') || 'なし'}」・こちら「${m.team1_name} / ${m.team2_name}」`);
    return { match_id: m.id, team1_slug: m.team1_slug, flipped, maps: [], warnings, from: 'vlr' };
  }
  const out: ImportMap[] = [];
  for (const v of vlr) {
    const ours = maps.find((x) => norm(x.map_name) === norm(v.name));
    if (!ours) {
      warnings.push(`VLR: マップ「${v.name}」がこちらにありません(スキップ)`);
      continue;
    }
    let rounds: Round[] = v.rounds.map((r) => ({ ...r, w: ((r.w === 1) !== flipped ? 1 : 2) as 1 | 2 }));
    const s1 = rounds.filter((r) => r.w === 1).length;
    const s2 = rounds.length - s1;
    if (ours.score1 != null && ours.score2 != null && (ours.score1 !== s1 || ours.score2 !== s2)) {
      warnings.push(`${v.name}: スコアが違います(VLR ${s1}-${s2}・こちら ${ours.score1}-${ours.score2})。ラウンドは入れません`);
      rounds = [];
    }
    const stats: ImportStat[] = [];
    v.teams.forEach((t, ti) => {
      const slug = (ti === 0) !== flipped ? m.team1_slug : m.team2_slug;
      for (const p of t.players) {
        stats.push({
          src: playerSrc(p.ign), ign: p.ign, country: p.country, team_slug: slug, agent: p.agents[0] ?? null,
          kills: p.all.k, deaths: p.all.d, assists: p.all.a, ...rate(p.all),
          sides: { atk: p.atk ? { ...p.atk } : null, def: p.def ? { ...p.def } : null },
        });
      }
    });
    out.push({ map_order: ours.map_order, map_name: ours.map_name || v.name, rounds, vod_url: null, detail_note: null, stats });
  }
  return { match_id: m.id, team1_slug: m.team1_slug, flipped, maps: out, warnings, from: 'vlr' };
}
