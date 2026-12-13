// GET /api/recruits — the public list of open rank recruitments (ranks and counts only, no names). Never reads the
// viewer, so the CDN may cache it briefly; the signed-in view is /api/me/recruits.
import { botRecruits } from '@/lib/bot/client';

export const dynamic = 'force-dynamic';

export async function GET() {
  const r = await botRecruits(null);
  const body = r.ok ? r.data : { recruits: [], register_url: null, offline: true };
  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=15, stale-while-revalidate=30' } });
}
