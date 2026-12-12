// GET /api/u/[id]/card — a public member's profile card (PNG rendered by the bot) for /u/[id]. The member must keep
// 「ランキングに表示する」 on: checked against the public ranking on every request before the bot is asked
// (publicCardTarget). Anyone else → 404. The Discord ID and the bot secret stay on the server.
import { botMemberCard } from '@/lib/bot/client';
import { publicCardTarget } from '@/lib/community/profile';

export const dynamic = 'force-dynamic';

const err = (status: number, error: string) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const target = await publicCardTarget(id);
  if (!target) return err(404, 'not_found');
  const f = target.fixture;
  const r = await botMemberCard(target.discordId, f ? { name: f.name, title: f.title, level: f.level, dp: f.dp, daily_streak: f.daily_streak, xp_in_level: f.xp_in_level, xp_needed: f.xp_needed } : undefined);
  if (!r.ok) return err(r.kind === 'not_member' ? 404 : r.kind === 'error' ? 502 : 503, r.code);
  return new Response(r.data.body, {
    headers: { 'Content-Type': r.data.type, 'Cache-Control': r.data.cacheControl, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'X-Robots-Tag': 'noindex' },
  });
}
