// POST /auth/signout — log out and go back to the page (form post from the account menu).
import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

export async function POST(req: Request) {
  const url = new URL(req.url);
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== url.host) return new Response('forbidden', { status: 403 });
  const sb = await createServerSupabase();
  if (sb) await sb.auth.signOut();
  const ref = req.headers.get('referer');
  let to = '/';
  try {
    if (ref && new URL(ref).host === url.host) to = new URL(ref).pathname;
  } catch {
    /* ignore */
  }
  if (to.startsWith('/me') || to.startsWith('/admin')) to = '/';
  return NextResponse.redirect(new URL(to, url.origin), 303);
}
