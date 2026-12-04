// POST /api/comments/<id>/good  {good: boolean}
import { toggleGood } from '@/lib/engagement/votes';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return toggleGood(req, (await params).id);
}
