// POST /api/comments/<id>/report  {reason: spam|abuse|offtopic|privacy|other, text?}
import { report } from '@/lib/engagement/votes';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return report(req, (await params).id);
}
