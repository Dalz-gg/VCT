import 'server-only';
// Service-role client (secret key). Bypasses RLS: use ONLY on the server, after validating the request
// (comment posting, likes, votes, reports) or after an is-admin check (admin pages). null without env.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { hasSupabaseAdmin, serviceKey, SUPABASE_URL } from './env';
import { timeoutFetch } from './server';

export function createAdminSupabase(): SupabaseClient | null {
  if (!hasSupabaseAdmin()) return null;
  return createClient(SUPABASE_URL, serviceKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: timeoutFetch },
  });
}
