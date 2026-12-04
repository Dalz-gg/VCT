// GET /auth/callback?code=…&next=/path — Discord OAuth (PKCE) code exchange, then back to `next`.
// Users listed in ADMIN_DISCORD_IDS are promoted to profiles.role='admin' here (see lib/auth.ts).
import { NextResponse } from 'next/server';
import { getViewer } from '@/lib/auth';
import { createServerSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Only same-site paths (no //host, no scheme). */
function safeNext(n: string | null): string {
  return n && /^\/(?![/\\])[\w\-./?=&#%~+:@]*$/.test(n) ? n : '/';
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get('next'));
  const code = url.searchParams.get('code');
  const back = (q = '') => NextResponse.redirect(new URL(next + q, url.origin));
  const sb = await createServerSupabase();
  if (!sb || !code) return back(url.searchParams.get('error') ? '#login-error' : '');
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) return back('#login-error');
  await getViewer(); // creates nothing; promotes listed admins
  return back();
}
