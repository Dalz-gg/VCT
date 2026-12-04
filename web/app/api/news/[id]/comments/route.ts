// POST /api/news/<id>/comments  {body, name?, parentId?, website (honeypot), turnstileToken?, elapsedMs}
import { postComment } from '@/lib/engagement/post';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return postComment(req, (await params).id);
}
