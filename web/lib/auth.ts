import { cache } from 'react';
import 'server-only';
// Who is viewing (server only). Admin = profiles.role='admin' OR Discord ID in ADMIN_DISCORD_IDS; a listed user
// whose profile is not admin yet is promoted with the service-role client so RLS (is_admin()) also lets them write.
import { notFound } from 'next/navigation';
import { discordIdOf, isAdminIdentity, needsPromotion, parseAdminIds } from './auth-rules';
import { createAdminSupabase } from './supabase/admin';
import { devAdminBypass } from './supabase/env';
import { createServerSupabase } from './supabase/server';

export interface Viewer {
  /** auth.users.id = profiles.id (null for the dev bypass) */
  id: string | null;
  discordId: string | null;
  name: string;
  avatarUrl: string | null;
  role: 'member' | 'admin';
  isAdmin: boolean;
  favTeam: string | null;
  /** dev-only admin bypass (DEV_ADMIN_BYPASS=1, never in production) */
  dev?: boolean;
}

export const DEV_VIEWER: Viewer = {
  id: null, discordId: null, name: '開発用の管理者', avatarUrl: null, role: 'admin', isAdmin: true, favTeam: null, dev: true,
};

type ProfileRow = { id: string; discord_id: string | null; display_name: string | null; avatar_url: string | null; role: string; fav_team_slug: string | null };

/** Per-request memoised: header, page and admin frame share one auth + profile lookup. */
export const getViewer = cache(loadViewer);

async function loadViewer(): Promise<Viewer | null> {
  if (devAdminBypass()) return DEV_VIEWER;
  const sb = await createServerSupabase();
  if (!sb) return null;
  let user;
  try {
    user = (await sb.auth.getUser()).data.user;
  } catch {
    return null;
  }
  if (!user) return null;
  const { data: p } = await sb
    .from('profiles')
    .select('id, discord_id, display_name, avatar_url, role, fav_team_slug')
    .eq('id', user.id)
    .maybeSingle<ProfileRow>();
  const discordId = p?.discord_id || discordIdOf(user);
  const ids = parseAdminIds();
  let role = (p?.role === 'admin' ? 'admin' : 'member') as Viewer['role'];
  if (needsPromotion({ role, discordId }, ids)) {
    const admin = createAdminSupabase();
    if (admin) {
      const { error } = await admin.from('profiles').update({ role: 'admin' }).eq('id', user.id);
      if (!error) role = 'admin';
    }
  }
  const m = (user.user_metadata || {}) as Record<string, unknown>;
  const metaName = [(m.custom_claims as Record<string, unknown> | undefined)?.global_name, m.full_name, m.name, m.user_name]
    .find((x) => typeof x === 'string' && x) as string | undefined;
  return {
    id: user.id,
    discordId,
    name: p?.display_name || metaName || 'Discord ユーザー',
    avatarUrl: p?.avatar_url || (typeof m.avatar_url === 'string' ? m.avatar_url : null),
    role,
    isAdmin: isAdminIdentity({ role, discordId }, ids),
    favTeam: p?.fav_team_slug || null,
  };
}

/** For admin pages / actions: the admin viewer, or 404 (the admin area is not advertised). */
export async function requireAdmin(): Promise<Viewer> {
  const v = await getViewer();
  if (!v?.isAdmin) notFound();
  return v;
}
