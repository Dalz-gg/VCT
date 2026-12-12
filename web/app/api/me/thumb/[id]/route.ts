// GET /api/me/thumb/:id — shop item thumbnail (backgrounds / fonts) from the bot, for signed-in viewers only.
import { getViewer } from '@/lib/auth';
import { botContext, botThumb, isBotFail } from '@/lib/bot/client';
import { isItemId } from '@/lib/bot/types';

export const dynamic = 'force-dynamic';

const err = (status: number, error: string) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isItemId(id)) return err(400, 'bad_request');
  const bot = await botContext(await getViewer());
  if (isBotFail(bot)) return err(bot.code === 'login' ? 401 : 503, bot.code);
  const r = await botThumb(bot, id);
  if (!r.ok) return err(r.code === 'not_found' ? 404 : r.kind === 'error' ? 502 : 503, r.code);
  return new Response(r.data.body, {
    headers: { 'Content-Type': r.data.type, 'Cache-Control': r.data.cacheControl, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" },
  });
}
