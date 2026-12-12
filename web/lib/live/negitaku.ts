// Parse a finished match page of Negitaku.org (/tournaments/…/matches/mNN/) into per-map rounds and player stats.
// Pure (no DOM, unit-tested). Used by scripts/import-negitaku.ts after a match, never at request time.
import type { Round, RoundHow, SideKDA, SideLine } from './types.ts';

export interface NtPlayer {
  ign: string;
  /** ISO 3166-1 alpha-2 from the flag emoji (JP, KR, PH …) */
  country: string | null;
  agent: string | null;
  all: SideKDA;
  atk: SideKDA | null;
  def: SideKDA | null;
}
export interface NtTeam {
  name: string;
  players: NtPlayer[];
}
export interface NtMap {
  order: number;
  name: string;
  score1: number;
  score2: number;
  vod: string | null;
  rounds: Round[];
  /** [left, right] as on the page */
  teams: NtTeam[];
}
export interface NtMatch {
  team1: string;
  team2: string;
  score1: number | null;
  score2: number | null;
  maps: NtMap[];
  warnings: string[];
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#038': '&', '#8211': '–', '#8722': '−' };
export function decode(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n] ?? m);
}
const text = (s: string) => decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** 🇯🇵 → JP */
export function flagToIso(s: string): string | null {
  const cps = [...s].map((c) => c.codePointAt(0)!).filter((c) => c >= 0x1f1e6 && c <= 0x1f1ff);
  if (cps.length < 2) return null;
  return String.fromCharCode(cps[0] - 0x1f1e6 + 65, cps[1] - 0x1f1e6 + 65);
}

const HOW: Record<string, RoundHow> = { 殲滅: 'elim', スパイク爆破: 'boom', スパイク解除: 'defuse', 時間切れ: 'time' };
const num = (s: string | undefined): number | null => {
  if (s == null) return null;
  const t = s.replace(/[−–]/g, '-').replace('±', '').trim();
  if (!/^-?\d+$/.test(t)) return null;
  return Number(t);
};

function kda(cells: Map<string, Record<string, string>>, side: 'all' | 'attack' | 'defense'): SideKDA | null {
  const k = num(cells.get('kills')?.[side]);
  const d = num(cells.get('deaths')?.[side]);
  const a = num(cells.get('assists')?.[side]);
  if (k == null || d == null || a == null) return null;
  return { k, d, a };
}

function parseTable(html: string): NtTeam | null {
  const cap = /<caption[^>]*>([\s\S]*?)の選手スタッツ<\/caption>/.exec(html);
  if (!cap) return null;
  const body = /<tbody[^>]*>([\s\S]*?)<\/tbody>/.exec(html)?.[1] ?? '';
  const players: NtPlayer[] = [];
  for (const tr of body.split(/<tr[\s>]/).slice(1)) {
    const th = /<th[^>]*scope="row"[^>]*>([\s\S]*?)<\/th>/.exec(tr)?.[1];
    if (!th) continue;
    const flag = /role="img"[^>]*>([^<]*)<\/span>/.exec(th);
    const country = flag ? flagToIso(decode(flag[1])) : null;
    const ign = text(th.replace(/<span[^>]*role="img"[^>]*>[^<]*<\/span>/g, ''));
    const agent = /<img[^>]*\salt="([^"]+)"/.exec(tr)?.[1] ?? null;
    const cells = new Map<string, Record<string, string>>();
    const re = /<td[^>]*?data-stat="([a-z]+)"([^>]*)>/g;
    for (let m = re.exec(tr); m; m = re.exec(tr)) {
      const at: Record<string, string> = {};
      for (const a of m[2].matchAll(/data-(all|attack|defense)="([^"]*)"/g)) at[a[1]] = decode(a[2]);
      cells.set(m[1], at);
    }
    const all = kda(cells, 'all');
    if (!ign || !all) continue;
    players.push({ ign, country, agent: agent ? decode(agent) : null, all, atk: kda(cells, 'attack'), def: kda(cells, 'defense') });
  }
  return { name: text(cap[1]), players };
}

function parseRounds(sec: string, warn: (s: string) => void, label: string): Round[] {
  const out: Round[] = [];
  let p1 = 0;
  let p2 = 0;
  const re = /title="R(\d+) [^"(]*\((アタッカー|ディフェンダー)\) (\S+) (\d+)-(\d+)"/g;
  for (let m = re.exec(sec); m; m = re.exec(sec)) {
    const n = Number(m[1]);
    const s1 = Number(m[4]);
    const s2 = Number(m[5]);
    if (n !== out.length + 1) {
      warn(`${label}: ラウンド番号が飛んでいます (R${n})`);
      return [];
    }
    let w: 1 | 2;
    if (s1 === p1 + 1 && s2 === p2) w = 1;
    else if (s2 === p2 + 1 && s1 === p1) w = 2;
    else {
      warn(`${label}: R${n} のスコア ${s1}-${s2} が直前 ${p1}-${p2} と合いません`);
      return [];
    }
    const how = HOW[m[3]];
    if (!how) warn(`${label}: R${n} の勝ち方「${m[3]}」が不明`);
    out.push({ w, side: m[2] === 'アタッカー' ? 'atk' : 'def', how: how ?? null });
    p1 = s1;
    p2 = s2;
  }
  return out;
}

export function parseNegitaku(html: string): NtMatch {
  const warnings: string[] = [];
  const title = decode(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '');
  const tm = /^(.+?) (\d+)-(\d+) (.+?) – /.exec(title);
  const out: NtMatch = {
    team1: tm?.[1] ?? '', team2: tm?.[4] ?? '', score1: num(tm?.[2]), score2: num(tm?.[3]), maps: [], warnings,
  };
  if (!tm) warnings.push('タイトルからチーム名を読めませんでした');
  const parts = html.split(/<section[^>]*\sid="map-(\d+)"[^>]*data-tabpanel[^>]*>/);
  // parts: [before, "all", sec, "1", sec, …]
  for (let i = 1; i + 1 < parts.length; i += 2) {
    if (!/^\d+$/.test(parts[i])) continue;
    const order = Number(parts[i]);
    const sec = parts[i + 1].split(/<\/section>/)[0];
    const name = text(/<h2[^>]*>\s*<span[^>]*>マップ\d+<\/span>\s*<span[^>]*>([\s\S]*?)<\/span>/.exec(sec)?.[1] ?? '');
    const label = `マップ${order} ${name}`;
    // header: <div> team… <span>score</span></div><h2…><div> team… <span>score</span></div>
    const head = sec.split(/<h3/)[0];
    const sc = [...head.matchAll(/<\/span>\s*<\/span>\s*<span[^>]*>(\d+)<\/span>\s*<\/div>/g)].map((m) => Number(m[1]));
    const vod = /<a[^>]*href="([^"]+)"[^>]*>[^<]*このマップのアーカイブ/.exec(sec)?.[1];
    const teams = sec
      .split(/<table/)
      .slice(1)
      .map((t) => parseTable('<table' + t.split('</table>')[0]))
      .filter((x): x is NtTeam => !!x && x.players.length > 0);
    const rounds = parseRounds(sec, (s) => warnings.push(s), label);
    const r1 = rounds.filter((r) => r.w === 1).length;
    const r2 = rounds.length - r1;
    const score1 = sc[0] ?? r1;
    const score2 = sc[1] ?? r2;
    if (rounds.length && (r1 !== score1 || r2 !== score2)) warnings.push(`${label}: ラウンド ${r1}-${r2} とスコア ${score1}-${score2} が合いません`);
    if (teams.length !== 2) warnings.push(`${label}: 選手表が ${teams.length} チーム分`);
    out.maps.push({ order, name, score1, score2, vod: vod ? decode(vod) : null, rounds, teams });
  }
  if (!out.maps.length) warnings.push('マップが見つかりませんでした');
  return out;
}

// ------------------------------------------------------------------ plan: Negitaku page → our rows

export interface ImportStat {
  src: string;
  ign: string;
  country: string | null;
  team_slug: string | null;
  agent: string | null;
  kills: number;
  deaths: number;
  assists: number;
  /** from VLR.gg (mergeVlr); absent from Negitaku */
  rating?: number | null;
  acs?: number | null;
  kast?: number | null;
  adr?: number | null;
  hs?: number | null;
  fk?: number | null;
  fd?: number | null;
  sides: { atk: SideLine | null; def: SideLine | null };
}
export interface ImportMap {
  map_order: number;
  map_name: string;
  rounds: Round[];
  vod_url: string | null;
  detail_note: string | null;
  stats: ImportStat[];
}
export interface ImportPlan {
  match_id: number;
  team1_slug: string | null;
  /** true when Negitaku lists the teams the other way round */
  flipped: boolean;
  maps: ImportMap[];
  warnings: string[];
  /** 'vlr' = built from a VLR.gg page alone (buildImportFromVlr), for events Negitaku has no match pages for */
  from?: 'vlr';
}
export interface OurMatch {
  id: number;
  team1_name: string | null;
  team2_name: string | null;
  team1_slug: string | null;
  team2_slug: string | null;
}
export interface OurMap {
  map_order: number;
  map_name: string | null;
  score1: number | null;
  score2: number | null;
}

export const norm = (s: string | null | undefined) => (s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** players are keyed by IGN (Negitaku has no player ids) */
export const playerSrc = (ign: string) => `nt:${ign.normalize('NFKC').toLowerCase()}`;

/** side of the team that started on `start`, in round n (1-based): halves of 12, then one round each in overtime */
export function sideAt(n: number, start: 'atk' | 'def'): 'atk' | 'def' {
  const other = start === 'atk' ? 'def' : 'atk';
  if (n <= 12) return start;
  if (n <= 24) return other;
  return (n - 25) % 2 === 0 ? start : other;
}

export function buildImport(nt: NtMatch, m: OurMatch, maps: OurMap[]): ImportPlan {
  const warnings = [...nt.warnings];
  const a = norm(nt.team1);
  const b = norm(nt.team2);
  const n1 = norm(m.team1_name || m.team1_slug);
  const n2 = norm(m.team2_name || m.team2_slug);
  let flipped = false;
  if (a === n1 && b === n2) flipped = false;
  else if (a === n2 && b === n1) flipped = true;
  else {
    warnings.push(`チームが一致しません: Negitaku「${nt.team1} / ${nt.team2}」・こちら「${m.team1_name} / ${m.team2_name}」`);
    return { match_id: m.id, team1_slug: m.team1_slug, flipped, maps: [], warnings };
  }
  const slugOf = (name: string) => {
    const x = norm(name);
    return x === n1 ? m.team1_slug : x === n2 ? m.team2_slug : null;
  };
  const out: ImportMap[] = [];
  for (const nm of nt.maps) {
    const ours = maps.find((x) => x.map_order === nm.order);
    const label = `マップ${nm.order} ${nm.name}`;
    if (!ours) {
      warnings.push(`${label}: こちらにマップ${nm.order}がありません(スキップ)`);
      continue;
    }
    if (norm(ours.map_name) !== norm(nm.name)) {
      warnings.push(`${label}: こちらのマップ名「${ours.map_name}」と違います(スキップ)`);
      continue;
    }
    let rounds: Round[] = nm.rounds.map((r) => ({ ...r, w: (flipped ? (r.w === 1 ? 2 : 1) : r.w) as 1 | 2 }));
    const s1 = flipped ? nm.score2 : nm.score1;
    const s2 = flipped ? nm.score1 : nm.score2;
    let note: string | null = null;
    if (ours.score1 != null && ours.score2 != null && (ours.score1 !== s1 || ours.score2 !== s2)) {
      const d1 = ours.score1 - s1;
      const d2 = ours.score2 - s2;
      const first = rounds[0];
      if (rounds.length && first?.side && ((d1 > 0 && d2 === 0) || (d2 > 0 && d1 === 0)) && d1 + d2 <= 2) {
        // the source stops short of the last round(s): fill in the winner from the final score, side from the halves
        const w: 1 | 2 = d1 > 0 ? 1 : 2;
        const startW: 'atk' | 'def' = first.w === w ? first.side : first.side === 'atk' ? 'def' : 'atk';
        const from = rounds.length + 1;
        for (let i = 0; i < d1 + d2; i++) rounds.push({ w, side: sideAt(rounds.length + 1, startW), how: null, est: true });
        note = `出典の記録はR${from - 1}まで。R${from}${d1 + d2 > 1 ? `〜R${rounds.length}` : ''}は最終スコアから補完(勝ち方は不明)。選手スタッツもR${from - 1}までの集計です。`;
        warnings.push(`${label}: 出典 ${s1}-${s2}・こちら ${ours.score1}-${ours.score2} → ${d1 + d2} ラウンドを補完`);
      } else {
        warnings.push(`${label}: スコアが違います(出典 ${s1}-${s2}・こちら ${ours.score1}-${ours.score2})。ラウンドは入れません`);
        rounds = [];
      }
    }
    const stats: ImportStat[] = [];
    for (const t of nm.teams) {
      const slug = slugOf(t.name);
      if (!slug) warnings.push(`${label}: 選手表のチーム「${t.name}」がこの試合のチームと一致しません`);
      for (const p of t.players) {
        stats.push({
          src: playerSrc(p.ign), ign: p.ign, country: p.country, team_slug: slug, agent: p.agent,
          kills: p.all.k, deaths: p.all.d, assists: p.all.a, sides: { atk: p.atk, def: p.def },
        });
      }
    }
    out.push({ map_order: nm.order, map_name: ours.map_name || nm.name, rounds, vod_url: nm.vod, detail_note: note, stats });
  }
  return { match_id: m.id, team1_slug: m.team1_slug, flipped, maps: out, warnings };
}
