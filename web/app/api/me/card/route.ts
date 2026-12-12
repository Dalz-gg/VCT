// GET /api/me/card[?try_kind=K&try_item=ID] — the signed-in viewer's own profile card (PNG rendered by the bot).
// try_* = try-on preview with that shop item (not saved). The Discord ID sent to the bot always comes from the
// session (botContext), never from the request. Bot offline → 503 (the page shows its own notice).
import { getViewer } from '@/lib/auth';
import { botCard, botContext, isBotFail } from '@/lib/bot/client';
import { isItemId, isItemKind } from '@/lib/bot/types';

export const dynamic = 'force-dynamic';

const err = (status: number, error: string) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(req: Request) {
  const ctx = await botContext(await getViewer());
  if (isBotFail(ctx)) return err(ctx.code === 'login' ? 401 : 503, ctx.code);
  const q = new URL(req.url).searchParams;
  const kind = q.get('try_kind');
  const item = q.get('try_item');
  let tryOn = null;
  if (kind || item) {
    if (!isItemKind(kind) || !isItemId(item)) return err(400, 'bad_request');
    tryOn = { kind, item };
  }
  const r = await botCard(ctx, tryOn);
  if (!r.ok) return err(r.kind === 'not_member' ? 404 : r.kind === 'error' ? 502 : 503, r.code);
  return new Response(r.data.body, {
    headers: { 'Content-Type': r.data.type, 'Cache-Control': r.data.cacheControl, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", Vary: 'Cookie' },
  });
}
