#!/usr/bin/env node
// Seed Supabase from the static site's JSON (data/teams/*.json, data/news/*.json, data/x-posts.json).
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node seed/seed.mjs
//   node seed/seed.mjs --dry-run          # validate the mapping, no DB needed
//   node seed/seed.mjs --data-dir ../data # override the data folder
//   node seed/seed.mjs --dry-run --emit-json out.json  # also write the mapped rows (for tests)
//
// Idempotent: upserts by primary key (teams.slug, news.id, x_posts.url).
// Re-running overwrites DB rows with the JSON content (news.status → 'published').
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const dataDirArg = args.indexOf('--data-dir');
const emitArg = args.indexOf('--emit-json');
const here = path.dirname(fileURLToPath(import.meta.url));
const DATA = dataDirArg >= 0 ? path.resolve(args[dataDirArg + 1]) : path.resolve(here, '../../data');

const NEWS_ID_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z0-9][a-z0-9-]*$/;
const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const FACT = new Set(['confirmed', 'reported', 'unverified']);

const errors = [];
const warnings = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);

async function readJsonDir(dir) {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  return Promise.all(files.map(async (f) => ({ file: f, json: JSON.parse(await readFile(path.join(dir, f), 'utf8')) })));
}

function mapTeam({ file, json: j }) {
  const where = `teams/${file}`;
  if (!SLUG_RE.test(j.slug ?? '')) fail(where, `bad slug ${j.slug}`);
  if (`${j.slug}.json` !== file) fail(where, `slug ${j.slug} does not match file name`);
  if (!j.name) fail(where, 'missing name');
  if (j.team_color != null && !COLOR_RE.test(j.team_color)) fail(where, `bad team_color ${j.team_color}`);
  if (j.short != null && (j.short.length < 1 || j.short.length > 12)) fail(where, `bad short ${j.short}`);
  return {
    slug: j.slug,
    name: j.name,
    short: j.short ?? null,
    region: j.region ?? null,
    tier: j.tier ?? (j.partner ? 'partner' : null),
    team_color: j.team_color ?? null,
    data: j,
  };
}

function mapNews({ file, json: j }) {
  const where = `news/${file}`;
  if (!NEWS_ID_RE.test(j.id ?? '')) fail(where, `bad id ${j.id}`);
  if (`${j.id}.json` !== file) fail(where, `id ${j.id} does not match file name`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(j.date ?? '')) fail(where, `bad date ${j.date}`);
  if (!j.title || j.title.length > 200) fail(where, 'missing/too long title');
  if (!Array.isArray(j.body) || j.body.some((p) => typeof p !== 'string')) fail(where, 'body must be string[]');
  if (!Array.isArray(j.sources)) fail(where, 'sources must be an array');
  if (j.x_image != null && (typeof j.x_image !== 'object' || Array.isArray(j.x_image))) fail(where, 'x_image must be an object');
  let fact = j.status;
  if (!FACT.has(fact)) {
    warnings.push(`${where}: status "${fact}" is not a fact_status, using 'unverified'`);
    fact = 'unverified';
  }
  const image = typeof j.image === 'string' ? j.image : (j.image?.path ?? j.image?.src ?? null);
  if (image) warnings.push(`${where}: image "${image}" stored as image_path — upload it to the news-images bucket`);
  return {
    id: j.id,
    status: 'published',
    title: j.title,
    summary: j.summary ?? null,
    body: j.body ?? [],
    category: j.category ?? null,
    regions: j.regions ?? [],
    teams: j.teams ?? [],
    fact_status: fact,
    sources: j.sources ?? [],
    x_posts: j.x_posts ?? [],
    x_image: j.x_image ?? null,
    image_path: image,
    image_credit: j.image_credit ?? null,
    published_at: `${j.date}T00:00:00+09:00`, // JST midnight of the article date
    created_by: 'admin',
  };
}

function mapXPosts(json) {
  const posts = json?.posts ?? {};
  return Object.entries(posts).map(([url, p]) => {
    const date = (d) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
    if (!/^https:\/\/(x|twitter)\.com\//.test(url)) fail('x-posts.json', `unexpected url ${url}`);
    return {
      url,
      post_id: p.id ?? null,
      account: p.account ?? null,
      name: p.name ?? null,
      posted_on: date(p.date),
      text: p.text ?? null,
      fetched_at: date(p.fetched_at),
    };
  });
}

async function upsert(supabase, table, rows, onConflict) {
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await supabase.from(table).upsert(rows.slice(i, i + 100), { onConflict });
    if (error) throw new Error(`${table} upsert failed: ${error.message}`);
  }
  const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true });
  if (error) throw new Error(`${table} count failed: ${error.message}`);
  return count;
}

async function main() {
  console.log(`data dir: ${DATA}${DRY ? '  (dry run)' : ''}`);
  const teams = (await readJsonDir(path.join(DATA, 'teams'))).map(mapTeam);
  const news = (await readJsonDir(path.join(DATA, 'news'))).map(mapNews);
  let xPosts = [];
  try {
    xPosts = mapXPosts(JSON.parse(await readFile(path.join(DATA, 'x-posts.json'), 'utf8')));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    warnings.push('x-posts.json not found, skipping');
  }

  // Cross checks
  const slugs = new Set(teams.map((t) => t.slug));
  const dupes = (arr, key) => arr.map((r) => r[key]).filter((v, i, a) => a.indexOf(v) !== i);
  for (const d of dupes(teams, 'slug')) fail('teams', `duplicate slug ${d}`);
  for (const d of dupes(news, 'id')) fail('news', `duplicate id ${d}`);
  const unknownTeams = new Set(news.flatMap((n) => n.teams.filter((s) => !slugs.has(s))));
  if (unknownTeams.size) warnings.push(`news mention teams without a teams row (ok, no FK): ${[...unknownTeams].join(', ')}`);
  const xKnown = new Set(xPosts.map((x) => x.url));
  const xMissing = news.flatMap((n) => n.x_posts).filter((u) => !xKnown.has(u));
  if (xMissing.length) warnings.push(`${xMissing.length} news x_posts have no fallback text in x-posts.json`);

  for (const w of warnings) console.warn(`warn  ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`error ${e}`);
    console.error(`${errors.length} validation error(s); nothing written.`);
    process.exit(1);
  }

  console.log(`mapped: teams=${teams.length} news=${news.length} x_posts=${xPosts.length}`);
  if (DRY) {
    console.log('sample team:', JSON.stringify({ ...teams[0], data: `{${Object.keys(teams[0]?.data ?? {}).length} keys}` }));
    console.log('sample news:', JSON.stringify({ ...news[0], body: `[${news[0]?.body.length} paragraphs]` }));
    if (emitArg >= 0) {
      await writeFile(path.resolve(args[emitArg + 1]), JSON.stringify({ teams, news, x_posts: xPosts }));
      console.log(`wrote mapped rows to ${args[emitArg + 1]}`);
    }
    console.log('dry run OK — no database calls made.');
    return;
  }

  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('Set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY, or use --dry-run.');
    process.exit(1);
  }
  const { createClient } = await import('@supabase/supabase-js');
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const teamCount = await upsert(supabase, 'teams', teams, 'slug');
  const newsCount = await upsert(supabase, 'news', news, 'id');
  const xCount = xPosts.length ? await upsert(supabase, 'x_posts', xPosts, 'url') : 0;
  console.log(`upserted: teams=${teams.length} news=${news.length} x_posts=${xPosts.length}`);
  console.log(`rows in DB now: teams=${teamCount} news=${newsCount} x_posts=${xCount}`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
