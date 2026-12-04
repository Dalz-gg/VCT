'use client';
// Discord login (Supabase Auth, PKCE). Comes back through /auth/callback?next=<current page>.
import { getBrowserSupabase } from './client';

export async function loginWithDiscord(next?: string): Promise<string | null> {
  const sb = getBrowserSupabase();
  if (!sb) return 'ログインは準備中です。';
  const n = next ?? `${location.pathname}${location.search}`;
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'discord',
    options: {
      scopes: 'identify email guilds',
      redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(n)}`,
    },
  });
  return error ? 'ログインを開始できませんでした。' : null;
}
