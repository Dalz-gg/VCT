// GET /api/live/status — { live: <number of live matches> } for the red dot on the LIVE nav items.
// Public data; cached by the CDN for 20 s (stale up to 40 s more) so the dot costs ~3 Supabase requests a minute.
import { getLiveCount } from '@/lib/live/data';

export const dynamic = 'force-dynamic';

export async function GET() {
  let body = { configured: false, live: 0 };
  try {
    body = await getLiveCount();
  } catch {
    // unreachable project: no dot
  }
  return Response.json(body, { headers: { 'Cache-Control': 'public, s-maxage=20, stale-while-revalidate=40' } });
}
