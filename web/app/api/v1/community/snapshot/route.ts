// POST /api/v1/community/snapshot — the community Discord bot pushes its stats (levels / XP, FP, achievements,
// prediction records) every few minutes. Contract: lib/community/validate.ts (validateSnapshot) and the PR / README.
//   Auth: `Authorization: Bearer $COMMUNITY_SYNC_SECRET` (constant-time). Secret unset → 503, nothing written.
//   Writes with the service role: community_guilds (one row per guild) and community_members upserted on
//   (guild_id, discord_id), all stamped with the same synced_at; members of that guild missing from the snapshot
//   are DELETED (the snapshot is the full member list). A snapshot older than the stored one → 409.
// Who appears on the public ranking is decided by the community_ranking view (opted-in site users only).
import { revalidatePath } from 'next/cache';
import { bearerMatches, syncSecret } from '@/lib/community/auth';
import { isMissingRelation } from '@/lib/community/data';
import { memberRows, SNAPSHOT_LIMITS, validateSnapshot } from '@/lib/community/validate';
import { createAdminSupabase } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const CHUNK = 1000;
const json = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const NOT_READY = 'database not ready: run supabase/setup-0009.sql';

export async function POST(req: Request) {
  const secret = syncSecret(process.env.COMMUNITY_SYNC_SECRET);
  if (!secret) return json({ ok: false, error: 'sync disabled (COMMUNITY_SYNC_SECRET is not set)' }, 503);
  if (!bearerMatches(req.headers.get('authorization'), secret)) return json({ ok: false, error: 'unauthorized' }, 401);
  if (!/^application\/json\b/i.test(req.headers.get('content-type') || '')) return json({ ok: false, error: 'Content-Type must be application/json' }, 415);
  if (Number(req.headers.get('content-length') || 0) > SNAPSHOT_LIMITS.bodyBytes) return json({ ok: false, error: `body too large (max ${SNAPSHOT_LIMITS.bodyBytes} bytes)` }, 413);

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return json({ ok: false, error: 'could not read body' }, 400);
  }
  if (Buffer.byteLength(raw, 'utf8') > SNAPSHOT_LIMITS.bodyBytes) return json({ ok: false, error: `body too large (max ${SNAPSHOT_LIMITS.bodyBytes} bytes)` }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: 'invalid JSON' }, 400);
  }
  const v = validateSnapshot(body);
  if (!v.ok) return json({ ok: false, error: v.error, path: v.path }, 400);
  const s = v.snapshot;

  const sb = createAdminSupabase();
  if (!sb) return json({ ok: false, error: 'supabase not configured' }, 503);
  const fail = (step: string, e: { code?: string; message: string }) =>
    isMissingRelation(e) ? json({ ok: false, error: NOT_READY }, 503) : json({ ok: false, error: `${step}: ${e.message}` }, 500);

  // Reject an older snapshot arriving late (e.g. a retry after a newer one went through).
  const prev = await sb.from('community_guilds').select('generated_at').eq('guild_id', s.guild.id).maybeSingle<{ generated_at: string | null }>();
  if (prev.error) return fail('community_guilds', prev.error);
  if (prev.data?.generated_at && Date.parse(prev.data.generated_at) > Date.parse(s.generated_at)) {
    return json({ ok: false, error: 'stale snapshot (older than the stored one)', stored_generated_at: prev.data.generated_at }, 409);
  }

  const syncedAt = new Date().toISOString();
  const g = await sb.from('community_guilds').upsert(
    { guild_id: s.guild.id, name: s.guild.name, icon_url: s.guild.icon, member_count: s.members.length, generated_at: s.generated_at, synced_at: syncedAt },
    { onConflict: 'guild_id' },
  );
  if (g.error) return fail('community_guilds', g.error);

  const rows = memberRows(s, syncedAt);
  for (let i = 0; i < rows.length; i += CHUNK) {
    const r = await sb.from('community_members').upsert(rows.slice(i, i + CHUNK), { onConflict: 'guild_id,discord_id' });
    if (r.error) return fail('community_members', r.error);
  }
  // Everyone of this guild not in this snapshot (left the server / removed by the bot).
  const del = await sb.from('community_members').delete({ count: 'exact' }).eq('guild_id', s.guild.id).lt('synced_at', syncedAt);
  if (del.error) return fail('community_members cleanup', del.error);

  revalidatePath('/community');
  return json({ ok: true, guild_id: s.guild.id, members: rows.length, removed: del.count ?? 0, generated_at: s.generated_at, synced_at: syncedAt });
}
