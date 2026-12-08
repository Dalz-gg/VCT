// Player stats: parse a table pasted from a spreadsheet (TSV / CSV), validate it, and aggregate per-map rows
// for the player page. Pure (unit-tested).

export const STAT_FIELDS = ['ign', 'agent', 'rating', 'acs', 'kills', 'deaths', 'assists', 'kast', 'adr', 'hs_pct', 'first_kills', 'first_deaths'] as const;
export type StatField = (typeof STAT_FIELDS)[number];
type NumField = Exclude<StatField, 'ign' | 'agent'>;

/** Column order when the paste has no header row (the order shown in the admin form). */
export const DEFAULT_ORDER: StatField[] = [...STAT_FIELDS];
export const DEFAULT_HEADER_JP = 'IGN, エージェント, Rating, ACS, K, D, A, KAST, ADR, HS%, FK, FD';

const ALIASES: Record<string, StatField | 'team' | 'skip'> = {};
const add = (f: StatField | 'team' | 'skip', ...names: string[]) => names.forEach((n) => (ALIASES[n] = f));
add('ign', 'ign', 'player', 'players', 'プレイヤー', '選手', '選手名', 'name', '名前');
add('team', 'team', 'チーム', 'teamslug');
add('agent', 'agent', 'agents', 'エージェント', 'キャラ');
add('rating', 'rating', 'r', 'r2.0', 'rating2.0', 'rtg', 'レーティング');
add('acs', 'acs');
add('kills', 'k', 'kills', 'kill', 'キル');
add('deaths', 'd', 'deaths', 'death', 'デス');
add('assists', 'a', 'assists', 'assist', 'アシスト');
add('kast', 'kast', 'kast%');
add('adr', 'adr', 'adra');
add('hs_pct', 'hs%', 'hs', 'headshot%', 'headshot', 'hs率', 'ヘッドショット率');
add('first_kills', 'fk', 'firstkills', 'firstkill', 'fb', 'firstblood', 'fk数');
add('first_deaths', 'fd', 'firstdeaths', 'firstdeath', 'fd数');
add('skip', '+/-', 'kd', 'k/d', 'kddiff', 'fk/fd', 'fkfd', '+/-fk', 'fkfd+/-', '±');

export const AGENTS = [
  'Astra', 'Breach', 'Brimstone', 'Chamber', 'Clove', 'Cypher', 'Deadlock', 'Fade', 'Gekko', 'Harbor', 'Hush', 'Iso', 'Jett', 'KAY/O',
  'Killjoy', 'Neon', 'Omen', 'Phoenix', 'Raze', 'Reyna', 'Sage', 'Skye', 'Sova', 'Tejo', 'Veto', 'Viper', 'Vyse', 'Waylay', 'Yoru',
];
const AGENT_BY_KEY = new Map(AGENTS.map((a) => [a.toLowerCase().replace(/[^a-z]/g, ''), a]));

const RANGES: Record<NumField, [number, number, boolean]> = {
  // [min, max, integer]
  rating: [0, 5, false],
  acs: [0, 1000, true],
  kills: [0, 200, true],
  deaths: [0, 200, true],
  assists: [0, 200, true],
  kast: [0, 100, false],
  adr: [0, 1000, false],
  hs_pct: [0, 100, false],
  first_kills: [0, 100, true],
  first_deaths: [0, 100, true],
};
const LABEL: Record<StatField, string> = {
  ign: 'IGN', agent: 'エージェント', rating: 'Rating', acs: 'ACS', kills: 'K', deaths: 'D', assists: 'A', kast: 'KAST', adr: 'ADR', hs_pct: 'HS%', first_kills: 'FK', first_deaths: 'FD',
};

export interface ParsedStat {
  line: number;
  ign: string;
  team: string | null;
  agent: string | null;
  rating: number | null;
  acs: number | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  kast: number | null;
  adr: number | null;
  hs_pct: number | null;
  first_kills: number | null;
  first_deaths: number | null;
  errors: string[];
}

export interface ParseResult {
  rows: ParsedStat[];
  header: boolean;
  columns: (StatField | 'team' | 'skip')[];
  /** problems that stop saving (also listed per row) */
  errors: string[];
  warnings: string[];
}

const normHead = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s_.]/g, '').replace(/^"|"$/g, '');

/** CSV with quotes ("a, b" / "" escapes). */
function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') (out.push(cur), (cur = ''));
    else cur += c;
  }
  out.push(cur);
  return out;
}

export function splitRows(text: string): string[][] {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim());
  const tab = lines.some((l) => l.includes('\t'));
  const comma = !tab && lines.some((l) => l.includes(','));
  return lines.map((l) => (tab ? l.split('\t') : comma ? splitCsv(l) : l.trim().split(/\s+/)).map((c) => c.trim()));
}

/** First number in a cell ("1.25", "72%", "1.25 1.30 1.10" from VLR-style cells → first). */
export function parseNum(cell: string | undefined): number | null {
  const s = String(cell ?? '').normalize('NFKC').trim();
  if (!s || s === '-' || s === '—') return null;
  const m = s.match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : NaN;
}

export function normAgent(cell: string | undefined): string | null {
  const s = String(cell ?? '').trim();
  if (!s) return null;
  return AGENT_BY_KEY.get(s.toLowerCase().replace(/[^a-z]/g, '')) || s;
}

export function parseStatsTable(text: string): ParseResult {
  const grid = splitRows(text);
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!grid.length) return { rows: [], header: false, columns: DEFAULT_ORDER, errors: ['表が空です。'], warnings };
  const first = grid[0].map(normHead);
  const known = first.map((h) => ALIASES[h]);
  const header = known.filter(Boolean).length >= 3 && known.includes('ign');
  let columns: (StatField | 'team' | 'skip')[];
  if (header) {
    columns = known.map((k) => k || 'skip');
    const missing = (['ign', 'kills', 'deaths'] as StatField[]).filter((f) => !columns.includes(f));
    if (missing.length) warnings.push(`見出しに ${missing.map((f) => LABEL[f]).join(' / ')} がありません。`);
  } else {
    const n = grid[0].length;
    // no header: default order; one extra leading column = team
    columns = n === DEFAULT_ORDER.length + 1 ? ['team', ...DEFAULT_ORDER] : DEFAULT_ORDER.slice(0, n);
    if (n < 4) errors.push(`列が足りません(${n}列)。見出し行を付けるか、${DEFAULT_HEADER_JP} の順に貼ってください。`);
  }
  const body = header ? grid.slice(1) : grid;
  const rows: ParsedStat[] = [];
  body.forEach((cells, i) => {
    const line = i + (header ? 2 : 1);
    const r: ParsedStat = {
      line, ign: '', team: null, agent: null, rating: null, acs: null, kills: null, deaths: null, assists: null,
      kast: null, adr: null, hs_pct: null, first_kills: null, first_deaths: null, errors: [],
    };
    columns.forEach((c, j) => {
      const cell = cells[j];
      if (c === 'skip') return;
      if (c === 'ign') r.ign = String(cell ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      else if (c === 'team') r.team = String(cell ?? '').trim() || null;
      else if (c === 'agent') r.agent = normAgent(cell);
      else {
        const v = parseNum(cell);
        const [min, max, int] = RANGES[c];
        if (v === null) r[c] = null;
        else if (Number.isNaN(v)) r.errors.push(`${LABEL[c]} が数字ではありません(${cell})`);
        else if (v < min || v > max) r.errors.push(`${LABEL[c]} が範囲外です(${v})`);
        else r[c] = int ? Math.round(v) : Math.round(v * 100) / 100;
      }
    });
    if (!r.ign) r.errors.push('IGN がありません');
    rows.push(r);
  });
  const seen = new Map<string, number>();
  for (const r of rows) {
    const k = r.ign.toLowerCase();
    if (k && seen.has(k)) r.errors.push(`IGN が重複しています(${seen.get(k)}行目と同じ)`);
    else if (k) seen.set(k, r.line);
  }
  if (rows.length && rows.length !== 10) warnings.push(`${rows.length}人分です(ふつうは10人)。`);
  for (const r of rows) for (const e of r.errors) errors.push(`${r.line}行目：${e}`);
  if (!rows.length) errors.push('データの行がありません。');
  return { rows, header, columns, errors, warnings };
}

/** Default team side when the paste has no team column: first half team 1, second half team 2. */
export const defaultSide = (index: number, count: number): 1 | 2 => (index < Math.ceil(count / 2) ? 1 : 2);

// ------------------------------------------------------------------ aggregation (player page)

export interface StatLike {
  agent: string | null;
  rating: number | null;
  acs: number | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  kast: number | null;
  adr: number | null;
  hs_pct: number | null;
  first_kills: number | null;
  first_deaths: number | null;
}

export interface Agg {
  key: string;
  label: string;
  maps: number;
  rating: number | null;
  acs: number | null;
  kills: number;
  deaths: number;
  assists: number;
  kd: number | null;
  kast: number | null;
  adr: number | null;
  hs_pct: number | null;
  first_kills: number;
  first_deaths: number;
}

const mean = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null;
};

/** Aggregates per-map rows by key (tournament / agent / map). Rating, ACS, KAST, ADR, HS% = mean per map. */
export function aggregate<T extends StatLike>(rows: T[], keyOf: (r: T) => [key: string, label: string] | null): Agg[] {
  const groups = new Map<string, { label: string; rows: T[] }>();
  for (const r of rows) {
    const k = keyOf(r);
    if (!k) continue;
    const g = groups.get(k[0]) || { label: k[1], rows: [] };
    g.rows.push(r);
    groups.set(k[0], g);
  }
  return [...groups.entries()]
    .map(([key, g]) => {
      const sum = (f: keyof StatLike) => g.rows.reduce((s, r) => s + (Number(r[f]) || 0), 0);
      const k = sum('kills');
      const d = sum('deaths');
      return {
        key,
        label: g.label,
        maps: g.rows.length,
        rating: mean(g.rows.map((r) => r.rating)),
        acs: mean(g.rows.map((r) => r.acs)),
        kills: k,
        deaths: d,
        assists: sum('assists'),
        kd: d ? Math.round((k / d) * 100) / 100 : k ? null : null,
        kast: mean(g.rows.map((r) => r.kast)),
        adr: mean(g.rows.map((r) => r.adr)),
        hs_pct: mean(g.rows.map((r) => r.hs_pct)),
        first_kills: sum('first_kills'),
        first_deaths: sum('first_deaths'),
      };
    })
    .sort((a, b) => b.maps - a.maps || (b.rating ?? 0) - (a.rating ?? 0));
}
