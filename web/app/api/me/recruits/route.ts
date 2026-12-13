// GET /api/me/recruits — open rank recruitments for the signed-in member (with names / avatars / joined). Never cached.
import { getViewer } from '@/lib/auth';
import { botContext, botRecruits, isBotFail } from '@/lib/bot/client';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await botContext(await getViewer());
  const r = isBotFail(ctx) ? await botRecruits(null) : await botRecruits(ctx);
  const body = r.ok ? { ...r.data, member: !isBotFail(ctx) } : { recruits: [], register_url: null, offline: true, member: false };
  return Response.json(body, { headers: { 'Cache-Control': 'private, no-store' } });
}
