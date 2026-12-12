// After a match: read the Negitaku.org match page(s) and write round history + player stats (K/D/A, per side, agent)
// into Supabase. Not used at request time.
//
//   node scripts/import-negitaku.ts 7=https://www.negitaku.org/tournaments/vct/2027/japan/kickoff-qualifier/matches/m07/ [12=… …]
//        --sql out.sql   write an SQL file for the Supabase SQL Editor (needs 0008 / setup-0008.sql, included at the top)
//        --write         write through the REST API (only where a proxy adds the key, e.g. Claude's cloud session)
//        --vlr 7=<VLR.gg の試合ページ|HTMLファイル>  (repeatable) adds Rating / ACS / KAST / ADR / HS% / FK / FD, all and per side
//   20=vlr:<VLR.gg の試合ページ|HTMLファイル>   VLR.gg only (events without Negitaku match pages, e.g. Red Bull Home Ground).
//        Only when the operator asks for it by hand — never scheduled / automated (VLR.gg terms).
//        (neither)       dry run: print what would be written
//   SOURCE may also be a saved HTML file. Matches / maps are read from Supabase (NEXT_PUBLIC_SUPABASE_URL or SUPABASE_URL).
//
// Checks: team names, map names and map scores must match ours; a map whose source stops short of the final score gets the
// missing round(s) filled in (marked est) with a note. Requests to Negitaku are 3 s apart.
import { readFileSync, writeFileSync } from 'node:fs';
import { buildImport, parseNegitaku, type ImportPlan, type OurMap, type OurMatch } from '../lib/live/negitaku.ts';
import { buildImportFromVlr, mergeVlr, parseVlr } from '../lib/live/vlr.ts';

const SB = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const args = process.argv.slice(2);
const sqlOut = args.includes('--sql') ? args[args.indexOf('--sql') + 1] : null;
const write = args.includes('--write');
const pair = (a: string) => ({ id: Number(a.split('=')[0]), src: a.slice(a.indexOf('=') + 1) });
const vlrArgs = new Map(args.filter((a, i) => args[i - 1] === '--vlr' && /^\d+=/.test(a)).map(pair).map((x) => [x.id, x.src]));
const jobs = args.filter((a, i) => args[i - 1] !== '--vlr' && /^\d+=/.test(a)).map(pair);
if (!jobs.length || !SB) {
  console.error('使い方: NEXT_PUBLIC_SUPABASE_URL=… node scripts/import-negitaku.ts <試合ID>=<NegitakuのURL|HTMLファイル> … [--sql out.sql | --write]');
  process.exit(1);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${SB}/rest/v1/${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers || {}) } });
  const body = await r.text();
  if (!r.ok) throw Object.assign(new Error(`${r.status} ${path}: ${body.slice(0, 300)}`), { body });
  return (body ? JSON.parse(body) : null) as T;
}
let lastFetch = 0;
async function source(src: string): Promise<string> {
  if (!/^https?:\/\//.test(src)) return readFileSync(src, 'utf8');
  const wait = lastFetch + 3000 - Date.now();
  if (wait > 0) await sleep(wait);
  lastFetch = Date.now();
  const r = await fetch(src, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; vct-fan-site importer)' } });
  if (!r.ok) throw new Error(`${r.status} ${src}`);
  return r.text();
}

const sourceOf = (p: ImportPlan) => p.from === 'vlr' ? 'VLR.gg' : (p.maps.some((m) => m.stats.some((s) => s.acs != null)) ? 'Negitaku.org・VLR.gg' : 'Negitaku.org');
const q = (s: string | null | undefined) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const j = (x: unknown) => `${q(JSON.stringify(x))}::jsonb`;

function toSql(p: ImportPlan): string {
  const out: string[] = [`-- match ${p.match_id}${p.flipped ? '(Negitaku とチームの並びが逆。こちらの team1/team2 に合わせ済み)' : ''}`];
  const players = new Map<string, { ign: string; country: string | null; team_slug: string | null }>();
  for (const m of p.maps) for (const s of m.stats) players.set(s.src, s);
  if (players.size) {
    out.push(
      'insert into public.players (ign, country, team_slug, source_id) values\n' +
        [...players].map(([src, x]) => `  (${q(x.ign)}, ${q(x.country)}, ${q(x.team_slug)}, ${q(src)})`).join(',\n') +
        '\non conflict (source_id) do update set ign = excluded.ign, country = coalesce(excluded.country, players.country), team_slug = coalesce(excluded.team_slug, players.team_slug);',
    );
  }
  for (const m of p.maps) {
    out.push(
      `update public.match_maps set rounds = ${j(m.rounds)}, vod_url = ${q(m.vod_url)}, detail_note = ${q(m.detail_note)}\n` +
        ` where match_id = ${p.match_id} and map_order = ${m.map_order} and map_name = ${q(m.map_name)};`,
    );
    if (!m.stats.length) continue;
    out.push(
      'insert into public.player_map_stats (match_map_id, player_id, team_slug, agent, kills, deaths, assists, kd_diff,\n' +
        '  rating, acs, kast, adr, hs_pct, first_kills, first_deaths, sides)\n' +
        'select mm.id, p.id, v.team_slug, v.agent, v.k, v.d, v.a, v.k - v.d,\n' +
        '  v.rating::numeric, v.acs::smallint, v.kast::numeric, v.adr::numeric, v.hs::numeric, v.fk::smallint, v.fd::smallint, v.sides::jsonb\n' +
        'from (values\n' +
        m.stats
          .map(
            (s) =>
              `  (${q(s.src)}, ${q(s.team_slug)}, ${q(s.agent)}, ${s.kills}, ${s.deaths}, ${s.assists}, ` +
              `${[s.rating, s.acs, s.kast, s.adr, s.hs, s.fk, s.fd].map((x) => (x == null ? 'null' : String(x))).join(', ')}, ${q(JSON.stringify(s.sides))})`,
          )
          .join(',\n') +
        `\n) as v(src, team_slug, agent, k, d, a, rating, acs, kast, adr, hs, fk, fd, sides)\n` +
        `join public.match_maps mm on mm.match_id = ${p.match_id} and mm.map_order = ${m.map_order} and mm.map_name = ${q(m.map_name)}\n` +
        'join public.players p on p.source_id = v.src\n' +
        'on conflict (match_map_id, player_id) do update set team_slug = excluded.team_slug, agent = excluded.agent, kills = excluded.kills,\n' +
        '  deaths = excluded.deaths, assists = excluded.assists, kd_diff = excluded.kd_diff, rating = excluded.rating, acs = excluded.acs,\n' +
        '  kast = excluded.kast, adr = excluded.adr, hs_pct = excluded.hs_pct, first_kills = excluded.first_kills, first_deaths = excluded.first_deaths,\n' +
        '  sides = excluded.sides;',
    );
  }
  if (p.maps.length) out.push(`update public.matches set stats_source = ${q(sourceOf(p))} where id = ${p.match_id};`);
  return out.join('\n\n');
}

async function writeRest(p: ImportPlan) {
  const players = new Map<string, { ign: string; country: string | null; team_slug: string | null; source_id: string }>();
  for (const m of p.maps) for (const s of m.stats) players.set(s.src, { ign: s.ign, country: s.country, team_slug: s.team_slug, source_id: s.src });
  const pr = players.size
    ? await rest<{ id: number; source_id: string }[]>('players?on_conflict=source_id&select=id,source_id', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify([...players.values()]),
      })
    : [];
  const pid = new Map(pr.map((x) => [x.source_id, x.id]));
  const maps = await rest<{ id: number; map_order: number }[]>(`match_maps?match_id=eq.${p.match_id}&select=id,map_order`);
  let sidesOk = true;
  for (const m of p.maps) {
    const mid = maps.find((x) => x.map_order === m.map_order)?.id;
    if (!mid) continue;
    if (sidesOk) try {
      await rest(`match_maps?id=eq.${mid}`, { method: 'PATCH', body: JSON.stringify({ rounds: m.rounds, vod_url: m.vod_url, detail_note: m.detail_note }) });
    } catch (e) {
      sidesOk = false;
      console.warn(`  ! ラウンドを書けませんでした(setup-0008.sql 未適用?): ${(e as Error).message.slice(0, 160)}`);
    }
    const rows = m.stats.map((s) => ({
      match_map_id: mid, player_id: pid.get(s.src), team_slug: s.team_slug, agent: s.agent, kills: s.kills, deaths: s.deaths,
      assists: s.assists, kd_diff: s.kills - s.deaths, rating: s.rating ?? null, acs: s.acs ?? null, kast: s.kast ?? null, adr: s.adr ?? null,
      hs_pct: s.hs ?? null, first_kills: s.fk ?? null, first_deaths: s.fd ?? null, ...(sidesOk ? { sides: s.sides } : {}),
    }));
    if (rows.length) {
      await rest('player_map_stats?on_conflict=match_map_id,player_id', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows),
      });
    }
  }
  if (sidesOk && p.maps.length) await rest(`matches?id=eq.${p.match_id}`, { method: 'PATCH', body: JSON.stringify({ stats_source: sourceOf(p) }) });
}

const sql: string[] = [];
let bad = 0;
for (const job of jobs) {
  const [m] = await rest<OurMatch[]>(`matches?id=eq.${job.id}&select=id,team1_name,team2_name,team1_slug,team2_slug`);
  if (!m) {
    console.error(`× 試合 ${job.id} がありません`);
    bad++;
    continue;
  }
  const maps = await rest<OurMap[]>(`match_maps?match_id=eq.${job.id}&select=map_order,map_name,score1,score2&order=map_order`);
  let plan = job.src.startsWith('vlr:')
    ? buildImportFromVlr(parseVlr(await source(job.src.slice(4))), m, maps)
    : buildImport(parseNegitaku(await source(job.src)), m, maps);
  const vs = vlrArgs.get(job.id);
  if (vs) plan = mergeVlr(plan, parseVlr(await source(vs)));
  console.log(`○ 試合 ${job.id} ${m.team1_name} 対 ${m.team2_name}: ${plan.maps.map((x) => `${x.map_name} ${x.rounds.length}R/${x.stats.length}人`).join('、') || 'なし'}`);
  for (const w of plan.warnings) console.log(`  ! ${w}`);
  if (!plan.maps.length) bad++;
  if (sqlOut) sql.push(toSql(plan));
  else if (write) await writeRest(plan);
}
if (sqlOut) {
  const head = readFileSync(new URL('../../supabase/migrations/0008_match_details.sql', import.meta.url), 'utf8');
  writeFileSync(sqlOut, `${head}\n-- ===== data =====\nbegin;\n\n${sql.join('\n\n')}\n\ncommit;\n`);
  console.log(`→ ${sqlOut}`);
}
process.exit(bad ? 2 : 0);
