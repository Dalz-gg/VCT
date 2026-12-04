import 'server-only';
// Server Supabase clients.
//   createServerSupabase(): the visitor's session (cookies) — Route Handlers, Server Actions, dynamic pages.
//   createPublicSupabase(): no cookies, anon role — data reads for statically generated / ISR pages
//                           (calling cookies() would make those pages dynamic).
// Both return null when the env vars are missing.
import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { hasSupabase, SUPABASE_ANON_KEY, SUPABASE_URL } from './env';

/** fetch with a timeout, so an unreachable project never hangs a build or a render. */
export const timeoutFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(8000) });

export async function createServerSupabase(): Promise<SupabaseClient | null> {
  if (!hasSupabase()) return null;
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { fetch: timeoutFetch },
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component: cookies are read-only there. proxy.ts refreshes the session.
        }
      },
    },
  });
}

export function createPublicSupabase(): SupabaseClient | null {
  if (!hasSupabase()) return null;
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: timeoutFetch },
  });
}
