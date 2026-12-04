// Session refresh for proxy.ts (Next 16's name for middleware). Keeps the Supabase auth cookies fresh
// so Server Components (which cannot set cookies) always see a valid session.
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { hasSupabase, SUPABASE_ANON_KEY, SUPABASE_URL } from './env';

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  // No env, or no Supabase auth cookie at all (most visitors): nothing to refresh.
  if (!hasSupabase() || !request.cookies.getAll().some((c) => c.name.startsWith('sb-'))) return response;

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers || {})) response.headers.set(k, v);
      },
    },
  });
  try {
    // getClaims() validates the JWT and refreshes an expired session (writes cookies via setAll).
    await supabase.auth.getClaims();
  } catch {
    /* network error: serve the page anyway */
  }
  return response;
}
