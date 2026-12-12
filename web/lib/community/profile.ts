import 'server-only';
// Public member profiles (/u/[id], id = the VCT FAN profile id, the same key as the public ranking rows).
// Privacy: a profile is shown ONLY when the member is in the public community_ranking view (logged in to VCT FAN with
// Discord and keeps 「ランキングに表示する」 on). Everyone else — and unknown ids — get the same 「非公開」 answer.
// The unlocked achievement list and the Discord ID (for the bot's card) are read with the server key, and only after
// that check. The Discord ID never leaves the server.
import { cache } from 'react';
import { createAdminSupabase } from '../supabase/admin';
import { hasSupabaseAdmin } from '../supabase/env';
import { createPublicSupabase } from '../supabase/server';
import { botConfigured } from '../bot/client';
import { botFixtureMode } from '../bot/fixture';
import { getCommunityBoard, loadShownGuild } from './data';
import { communityFixture, communityFixtureMode } from './fixture';
import { PROFILE_ID_RE, profileHref, type RankMember } from './ranking';
import type { GuildRow, MemberRow, RankingRow, SnapshotAchievement } from './types';

export { PROFILE_ID_RE, profileHref };

export interface PublicProfile {
  /** ok · private (not public, or no such member) · off / missing / error: the community data is not available */
  state: 'ok' | 'private' | 'off' | 'missing' | 'error';
  fixture: boolean;
  guild: GuildRow | null;
  row: (RankMember & RankingRow) | null;
  /** all public members (for the ranks) */
  members: (RankMember & RankingRow)[];
  /** unlocked achievements; null when they cannot be read (no server key) */
  achievements: SnapshotAchievement[] | null;
}

export const getPublicProfile = cache(async (id: string): Promise<PublicProfile> => {
  const board = await getCommunityBoard();
  const base = { fixture: board.fixture, guild: board.guild, members: board.members, row: null, achievements: null };
  if (board.state === 'off' || board.state === 'missing' || board.state === 'error') return { ...base, state: board.state };
  const row = PROFILE_ID_RE.test(id) ? board.members.find((m) => m.profile_id === id.toLowerCase()) || null : null;
  if (!row) return { ...base, state: 'private' };
  let achievements: SnapshotAchievement[] | null = null;
  const mode = communityFixtureMode();
  if (mode) {
    achievements = communityFixture(mode).byProfile.get(row.profile_id)?.achievements || [];
  } else {
    const m = await memberOf(row.profile_id, row.guild_id, 'achievements');
    achievements = m ? (Array.isArray(m.achievements) ? m.achievements : []) : null;
  }
  return { ...base, state: 'ok', row, achievements };
});

/** The member's server row (service role), looked up from the profile id. Call only for public members. */
async function memberOf<K extends keyof MemberRow>(profileId: string, guildId: string, cols: K): Promise<Pick<MemberRow, K> | null> {
  const admin = createAdminSupabase();
  if (!admin) return null;
  try {
    const did = await discordIdOf(profileId);
    if (!did) return null;
    const m = await admin.from('community_members').select(cols).eq('guild_id', guildId).eq('discord_id', did).maybeSingle<Pick<MemberRow, K>>();
    return m.error ? null : m.data;
  } catch (e) {
    console.warn(`! 公開プロフィールのデータを読めませんでした: ${(e as Error).message}`);
    return null;
  }
}

/** Can the profile card image be shown at all (server key + bot API, or the dev fixtures)? */
export function profileCardAvailable(): boolean {
  if (communityFixtureMode()) return !!botFixtureMode();
  return hasSupabaseAdmin() && botConfigured();
}

/**
 * Whose card the bot should draw for /api/u/[id]/card — only for a member who is public right now (checked against
 * the community_ranking view on every request). null otherwise.
 */
export async function publicCardTarget(id: string): Promise<{ discordId: string; fixture?: MemberRow } | null> {
  if (!PROFILE_ID_RE.test(id)) return null;
  const pid = id.toLowerCase();
  const mode = communityFixtureMode();
  if (mode) {
    const m = communityFixture(mode).byProfile.get(pid);
    return m ? { discordId: m.discord_id, fixture: m } : null;
  }
  const sb = createPublicSupabase();
  if (!sb) return null;
  try {
    const { guild, error } = await loadShownGuild(sb);
    if (error || !guild) return null;
    const r = await sb.from('community_ranking').select('profile_id').eq('guild_id', guild.guild_id).eq('profile_id', pid).limit(1);
    if (r.error || !r.data?.length) return null;
    const did = await discordIdOf(pid);
    return did ? { discordId: did } : null;
  } catch {
    return null;
  }
}

async function discordIdOf(profileId: string): Promise<string | null> {
  const admin = createAdminSupabase();
  if (!admin) return null;
  const p = await admin.from('profiles').select('discord_id').eq('id', profileId).maybeSingle<{ discord_id: string | null }>();
  const did = p.data?.discord_id;
  return !p.error && did && /^\d{5,25}$/.test(did) ? did : null;
}
