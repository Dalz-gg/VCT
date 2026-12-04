// Admin detection rules (pure). Admin = profiles.role = 'admin' OR the Discord user ID is in ADMIN_DISCORD_IDS.

export function parseAdminIds(raw: string | undefined = process.env.ADMIN_DISCORD_IDS): Set<string> {
  return new Set(
    (raw || '')
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d{5,25}$/.test(s)),
  );
}

type UserLike = {
  user_metadata?: Record<string, unknown> | null;
  identities?: { provider?: string; id?: string; identity_data?: Record<string, unknown> | null }[] | null;
} | null | undefined;

/** Discord user ID of a Supabase auth user (provider_id / sub in metadata, or the discord identity). */
export function discordIdOf(user: UserLike): string | null {
  if (!user) return null;
  const m = user.user_metadata || {};
  const ident = (user.identities || []).find((i) => i?.provider === 'discord');
  const cands = [m.provider_id, m.sub, ident?.identity_data?.provider_id, ident?.identity_data?.sub, ident?.id];
  for (const c of cands) if (typeof c === 'string' && /^\d{5,25}$/.test(c)) return c;
  return null;
}

export function isAdminIdentity(p: { role?: string | null; discordId?: string | null }, adminIds: Set<string>): boolean {
  if (p.role === 'admin') return true;
  return !!p.discordId && adminIds.has(p.discordId);
}

/** True when the profile should be promoted to role='admin' (listed in ADMIN_DISCORD_IDS but not yet admin). */
export function needsPromotion(p: { role?: string | null; discordId?: string | null }, adminIds: Set<string>): boolean {
  return p.role !== 'admin' && !!p.discordId && adminIds.has(p.discordId);
}
