// GET /api/me/recruits — open rank recruitments for the signed-in viewer: a server member gets names / avatars / joined,
// anyone else the public list (with notMember: true when signed in but not in the Discord server). Never cached.
import { getViewer } from '@/lib/auth';
import { loadRecruits } from '@/lib/bot/client';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(await loadRecruits(await getViewer()), { headers: { 'Cache-Control': 'private, no-store' } });
}
