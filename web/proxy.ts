// Next 16 "proxy" (formerly middleware): refreshes the Supabase session cookie.
// Does nothing for visitors without a Supabase auth cookie, or when the env vars are missing.
import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/proxy';

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // everything except static files, images and the cron endpoint
    '/((?!_next/static|_next/image|assets/|api/cron|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|xml)$).*)',
  ],
};
