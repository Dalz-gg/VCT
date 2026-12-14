// Validation of an ingest bundle (shape = ingest/src/normalize.ts NormalizedBundle) for POST /api/ingest/upsert.
// Pure (unit-tested). Rows reference each other by natural keys (_tournament_source_id, _match_source_id, _map_order,
// _player_source_id); the route resolves them to ids. Unknown columns are dropped, so a bundle can never write
// admin-only columns (routing, stage, VODs …).
import type { LiveStatus } from './types.ts';

export const INGEST_SOURCES = ['vlr', 'liquipedia'] as const;
export const INGEST_LIMITS = { tournaments: 20, matches: 500, match_maps: 2500, players: 1000, player_map_stats: 10000 };

type Row = Record<string, unknown>;
export interface IngestBundle {
  source: (typeof INGEST_SOURCES)[number];
  tournaments: Row[];
  matches: Row[];
  match_maps: Row[];
  players: Row[];
  player_map_stats: Row[];
}

const STATUSES: LiveStatus[] = ['upcoming', 'live', 'finished'];
const isStr = (x: unknown, max = 200): x is string => typeof x === 'string' && x.length > 0 && x.length <= max;
const optStr = (x: unknown, max = 200) => (x == null ? null : typeof x === 'string' && x.length <= max ? x : undefined);
const optNum = (x: unknown, min: number, max: number) => (x == null ? null : typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : undefined);
const optDate = (x: unknown) => (x == null ? null : typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : undefined);
const optTs = (x: unknown) => (x == null ? null : typeof x === 'string' && Number.isFinite(Date.parse(x)) ? new Date(x).toISOString() : undefined);
const slugOk = (x: unknown) => (x == null ? null : typeof x === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(x) ? x : undefined);

function streams(x: unknown) {
  if (x == null) return [];
  if (!Array.isArray(x) || x.length > 10) return undefined;
  const out: { name: string; platform: string; url: string }[] = [];
  for (const s of x) {
    if (!s || typeof s !== 'object') return undefined;
    const { name, platform, url } = s as Row;
    if (!isStr(url, 500) || !/^https:\/\//.test(url)) return undefined;
    out.push({ name: typeof name === 'string' ? name.slice(0, 80) : '', platform: typeof platform === 'string' ? platform.slice(0, 20) : 'other', url });
  }
  return out;
}

/** Picks and checks the allowed columns; returns the cleaned row or an error string. */
function pick(row: unknown, spec: Record<string, (v: unknown) => unknown>, where: string): Row | string {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return `${where}: not an object`;
  const out: Row = {};
  for (const [k, f] of Object.entries(spec)) {
    const v = f((row as Row)[k]);
    if (v === undefined) return `${where}: invalid ${k}`;
    out[k] = v;
  }
  return out;
}

const req = (max = 200) => (x: unknown) => (isStr(x, max) ? x : undefined);
const status = (x: unknown) => (STATUSES.includes(x as LiveStatus) ? x : undefined);

const SPEC = {
  tournaments: {
    slug: (x: unknown) => (typeof x === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(x) ? x : undefined),
    name: req(200), region: (x: unknown) => optStr(x, 40), tier: (x: unknown) => optStr(x, 40),
    start_date: optDate, end_date: optDate, status, source_id: req(80), bracket: (x: unknown) => (x === undefined ? null : x),
  },
  matches: {
    _tournament_source_id: (x: unknown) => (x == null || x === '' ? '' : isStr(x, 80) ? x : undefined),
    round_label: (x: unknown) => optStr(x, 80), bracket_side: (x: unknown) => (x == null ? null : ['upper', 'middle', 'lower', 'final'].includes(x as string) ? x : undefined),
    best_of: (x: unknown) => (x == null ? null : [1, 3, 5].includes(x as number) ? x : undefined),
    team1_slug: slugOk, team2_slug: slugOk, team1_name: (x: unknown) => optStr(x, 80), team2_name: (x: unknown) => optStr(x, 80),
    score1: (x: unknown) => optNum(x, 0, 99), score2: (x: unknown) => optNum(x, 0, 99), status, start_time: optTs, stream_urls: streams, source_id: req(80),
  },
  match_maps: {
    _match_source_id: req(80), map_order: (x: unknown) => (Number.isInteger(x) && (x as number) >= 1 && (x as number) <= 5 ? x : undefined),
    map_name: (x: unknown) => optStr(x, 40), score1: (x: unknown) => optNum(x, 0, 99), score2: (x: unknown) => optNum(x, 0, 99),
    picked_by: (x: unknown) => optStr(x, 80), status,
  },
  players: { ign: req(40), country: (x: unknown) => optStr(x, 40), team_slug: slugOk, source_id: req(80) },
  player_map_stats: {
    _match_source_id: req(80), _map_order: (x: unknown) => (Number.isInteger(x) && (x as number) >= 1 && (x as number) <= 5 ? x : undefined), _player_source_id: req(80),
    team_slug: slugOk, agent: (x: unknown) => optStr(x, 30), rating: (x: unknown) => optNum(x, 0, 5), acs: (x: unknown) => optNum(x, 0, 1000),
    kills: (x: unknown) => optNum(x, 0, 200), deaths: (x: unknown) => optNum(x, 0, 200), assists: (x: unknown) => optNum(x, 0, 200),
    kd_diff: (x: unknown) => optNum(x, -200, 200), kast: (x: unknown) => optNum(x, 0, 100), adr: (x: unknown) => optNum(x, 0, 1000),
    hs_pct: (x: unknown) => optNum(x, 0, 100), first_kills: (x: unknown) => optNum(x, 0, 100), first_deaths: (x: unknown) => optNum(x, 0, 100),
  },
} satisfies Record<keyof typeof INGEST_LIMITS, Record<string, (v: unknown) => unknown>>;

export function validateBundle(body: unknown): { ok: true; bundle: IngestBundle } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'body must be a JSON object' };
  const b = body as Row;
  const source = b.source as IngestBundle['source'];
  if (!INGEST_SOURCES.includes(source)) return { ok: false, error: `source must be one of ${INGEST_SOURCES.join(', ')}` };
  const out = { source } as IngestBundle;
  for (const table of Object.keys(INGEST_LIMITS) as (keyof typeof INGEST_LIMITS)[]) {
    const list = b[table] ?? [];
    if (!Array.isArray(list)) return { ok: false, error: `${table} must be an array` };
    if (list.length > INGEST_LIMITS[table]) return { ok: false, error: `${table}: at most ${INGEST_LIMITS[table]} rows` };
    const rows: Row[] = [];
    for (let i = 0; i < list.length; i++) {
      const r = pick(list[i], SPEC[table], `${table}[${i}]`);
      if (typeof r === 'string') return { ok: false, error: r };
      rows.push(r);
    }
    out[table] = rows;
  }
  return { ok: true, bundle: out };
}
