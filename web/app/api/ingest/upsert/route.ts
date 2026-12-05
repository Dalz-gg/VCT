// POST /api/ingest/upsert — lets the ingest CLI (ingest/) push a normalized bundle once a data source allows it.
// Off unless INGEST_ENABLED=1; needs `Authorization: Bearer $CRON_SECRET`. Nothing schedules it.
// Body = ingest/src/normalize.ts NormalizedBundle ({ source, tournaments, matches, match_maps, players, player_map_stats }).
// Upserts on the natural keys (tournaments / matches: source + source_id, match_maps: match_id + map_order,
// players: source_id, player_map_stats: match_map_id + player_id) with the service role, then revalidates the
// LIVE pages. Only the columns ingest produces are written: routing / stage / VODs set in /admin stay as they are.
import { timingSafeEqual } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { validateBundle } from '@/lib/live/ingest';
import { createAdminSupabase } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function authorized(req: Request): boolean {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (!secret) return false;
  const got = Buffer.from(req.headers.get('authorization') || '');
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

type Row = Record<string, unknown>;
const strip = (r: Row) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('_')));

export async function POST(req: Request) {
  if (process.env.INGEST_ENABLED !== '1') return Response.json({ ok: false, error: 'ingest disabled (INGEST_ENABLED!=1)' }, { status: 404 });
  if (!authorized(req)) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const sb = createAdminSupabase();
  if (!sb) return Response.json({ ok: false, error: 'supabase not configured' }, { status: 503 });
  if (Number(req.headers.get('content-length') || 0) > 8 * 1024 * 1024) return Response.json({ ok: false, error: 'body too large' }, { status: 413 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: 'invalid JSON' }, { status: 400 });
  }
  const v = validateBundle(body);
  if (!v.ok) return Response.json({ ok: false, error: v.error }, { status: 400 });
  const b = v.bundle;
  const source = b.source;
  const now = new Date().toISOString();
  const fail = (step: string, e: { message: string }) => Response.json({ ok: false, error: `${step}: ${e.message}` }, { status: 500 });

  // 1. tournaments
  const tRes = b.tournaments.length
    ? await sb.from('tournaments').upsert(b.tournaments.map((t) => ({ ...t, source, updated_at: now })), { onConflict: 'source,source_id' }).select('id, slug, source_id')
    : { data: [], error: null };
  if (tRes.error) return fail('tournaments', tRes.error);
  const tId = new Map(((tRes.data || []) as { id: number; source_id: string }[]).map((r) => [r.source_id, r.id]));
  const missingT = [...new Set(b.matches.map((m) => String(m._tournament_source_id || '')))].filter((s) => s && !tId.has(s));
  if (missingT.length) {
    const { data, error } = await sb.from('tournaments').select('id, source_id').eq('source', source).in('source_id', missingT);
    if (error) return fail('tournaments lookup', error);
    for (const r of (data || []) as { id: number; source_id: string }[]) tId.set(r.source_id, r.id);
  }

  // 2. matches
  const mRes = b.matches.length
    ? await sb
        .from('matches')
        .upsert(b.matches.map((m) => ({ ...strip(m), tournament_id: tId.get(String(m._tournament_source_id || '')) ?? null, source, updated_at: now })), { onConflict: 'source,source_id' })
        .select('id, source_id, tournament_id')
    : { data: [], error: null };
  if (mRes.error) return fail('matches', mRes.error);
  const mRows = (mRes.data || []) as { id: number; source_id: string; tournament_id: number | null }[];
  const mId = new Map(mRows.map((r) => [r.source_id, r.id]));
  const needM = [...new Set([...b.match_maps.map((x) => String(x._match_source_id)), ...b.player_map_stats.map((x) => String(x._match_source_id))])].filter((s) => !mId.has(s));
  if (needM.length) {
    const { data, error } = await sb.from('matches').select('id, source_id').eq('source', source).in('source_id', needM);
    if (error) return fail('matches lookup', error);
    for (const r of (data || []) as { id: number; source_id: string }[]) mId.set(r.source_id, r.id);
  }

  // 3. match_maps
  const maps = b.match_maps.filter((x) => mId.has(String(x._match_source_id))).map((x) => ({ ...strip(x), match_id: mId.get(String(x._match_source_id)), updated_at: now }));
  const mmRes = maps.length ? await sb.from('match_maps').upsert(maps, { onConflict: 'match_id,map_order' }).select('id, match_id, map_order') : { data: [], error: null };
  if (mmRes.error) return fail('match_maps', mmRes.error);
  const mapId = new Map(((mmRes.data || []) as { id: number; match_id: number; map_order: number }[]).map((r) => [`${r.match_id}:${r.map_order}`, r.id]));
  const needMap = b.player_map_stats.map((s) => ({ m: mId.get(String(s._match_source_id)), o: Number(s._map_order) })).filter((x) => x.m && !mapId.has(`${x.m}:${x.o}`));
  if (needMap.length) {
    const { data, error } = await sb.from('match_maps').select('id, match_id, map_order').in('match_id', [...new Set(needMap.map((x) => x.m!))]);
    if (error) return fail('match_maps lookup', error);
    for (const r of (data || []) as { id: number; match_id: number; map_order: number }[]) mapId.set(`${r.match_id}:${r.map_order}`, r.id);
  }

  // 4. players (never touches name / role / photo_path set by hand)
  const pRes = b.players.length ? await sb.from('players').upsert(b.players.map((p) => ({ ...p, updated_at: now })), { onConflict: 'source_id' }).select('id, source_id') : { data: [], error: null };
  if (pRes.error) return fail('players', pRes.error);
  const pId = new Map(((pRes.data || []) as { id: number; source_id: string }[]).map((r) => [r.source_id, r.id]));
  const needP = [...new Set(b.player_map_stats.map((s) => String(s._player_source_id)))].filter((s) => !pId.has(s));
  if (needP.length) {
    const { data, error } = await sb.from('players').select('id, source_id').in('source_id', needP);
    if (error) return fail('players lookup', error);
    for (const r of (data || []) as { id: number; source_id: string }[]) pId.set(r.source_id, r.id);
  }

  // 5. player_map_stats
  const stats = b.player_map_stats.flatMap((s) => {
    const mm = mapId.get(`${mId.get(String(s._match_source_id))}:${s._map_order}`);
    const pid = pId.get(String(s._player_source_id));
    return mm && pid ? [{ ...strip(s), match_map_id: mm, player_id: pid, updated_at: now }] : [];
  });
  const sRes = stats.length ? await sb.from('player_map_stats').upsert(stats, { onConflict: 'match_map_id,player_id' }).select('id') : { data: [], error: null };
  if (sRes.error) return fail('player_map_stats', sRes.error);

  // revalidate LIVE pages
  revalidatePath('/live');
  for (const t of (tRes.data || []) as { slug: string }[]) revalidatePath(`/live/${t.slug}`);
  const touchedT = [...new Set(mRows.map((r) => r.tournament_id).filter((x): x is number => x != null))];
  if (touchedT.length) {
    const { data } = await sb.from('tournaments').select('slug').in('id', touchedT);
    for (const t of (data || []) as { slug: string }[]) revalidatePath(`/live/${t.slug}`);
  }
  for (const id of new Set([...mId.values()])) revalidatePath(`/matches/${id}`);
  for (const id of new Set(stats.map((s) => s.player_id))) revalidatePath(`/players/${id}`);

  return Response.json({
    ok: true,
    tournaments: tRes.data?.length ?? 0,
    matches: mRows.length,
    match_maps: mmRes.data?.length ?? 0,
    players: pRes.data?.length ?? 0,
    player_map_stats: sRes.data?.length ?? 0,
    skipped_stats: b.player_map_stats.length - stats.length,
  });
}
