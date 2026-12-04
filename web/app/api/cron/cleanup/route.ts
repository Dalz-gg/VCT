// GET /api/cron/cleanup — nightly (web/vercel.json). Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
//   * comments.ip_hash older than 30 days → NULL (privacy policy: hashed IPs are kept 30 days)
//   * expired comment_blocks rows are deleted (when 0005_moderation.sql is applied)
import { timingSafeEqual } from 'node:crypto';
import { missingTable } from '@/lib/engagement/server';
import { createAdminSupabase } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';
const IP_HASH_RETENTION_DAYS = 30;

function authorized(req: Request): boolean {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (!secret) return false;
  const got = Buffer.from(req.headers.get('authorization') || '');
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const admin = createAdminSupabase();
  if (!admin) return Response.json({ ok: false, error: 'supabase not configured' }, { status: 503 });

  const cutoff = new Date(Date.now() - IP_HASH_RETENTION_DAYS * 86400 * 1000).toISOString();
  const ip = await admin.from('comments').update({ ip_hash: null }, { count: 'exact' }).lt('created_at', cutoff).not('ip_hash', 'is', null);
  if (ip.error) return Response.json({ ok: false, error: ip.error.message }, { status: 500 });

  const bl = await admin.from('comment_blocks').delete({ count: 'exact' }).lt('expires_at', new Date().toISOString());
  const blocks = bl.error ? (missingTable(bl.error) ? 'table missing (run supabase/setup-0005.sql)' : bl.error.message) : bl.count ?? 0;

  return Response.json({ ok: true, ipHashesCleared: ip.count ?? 0, expiredBlocksDeleted: blocks, cutoff });
}
