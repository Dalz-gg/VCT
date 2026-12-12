import 'server-only';
// Community data for /community (public, ISR) and /me (the viewer's own row, with their session).
// Never throws: without Supabase, before supabase/setup-0009.sql is applied, or on a read error the pages show an
// empty state instead. DEV_COMMUNITY_FIXTURE (next dev only) serves lib/community/fixture.ts.
import type { Viewer } from '../auth';
import { createPublicSupabase, createServerSupabase } from '../supabase/server';
import { communityFixture, communityFixtureMode, FIXTURE_DEV_PROFILE } from './fixture';
import { pickGuild, type RankMember } from './ranking';
import { GUILD_COLS, MEMBER_COLS, RANKING_COLS, type GuildRow, type MemberRow, type RankingRow } from './types';

type PgError = { code?: string; message?: string } | null;

/** "relation does not exist" / not in PostgREST's schema cache / missing column → migration 0009 not applied. */
export function isMissingRelation(e: PgError): boolean {
  if (!e) return false;
  if (['42P01', '42703', 'PGRST205', 'PGRST204', 'PGRST200'].includes(e.code || '')) return true;
  return /does not exist|schema cache/i.test(e.message || '');
}

/** off: no Supabase · missing: 0009 not applied · error: read failed · empty: no public members · ok */
export type CommunityState = 'off' | 'missing' | 'error' | 'empty' | 'ok';

export interface CommunityBoard {
  state: CommunityState;
  fixture: boolean;
  guild: GuildRow | null;
  members: (RankMember & RankingRow)[];
}

const preferredGuild = () => (process.env.COMMUNITY_GUILD_ID || '').trim() || null;
const MAX_ROWS = 5000;

export const toRankMember = (r: RankingRow): RankMember & RankingRow => ({ ...r, key: r.profile_id });

type Sb = NonNullable<ReturnType<typeof createPublicSupabase>>;

/** The guild shown on the site (COMMUNITY_GUILD_ID, else the most recently synced one). */
export async function loadShownGuild(sb: Sb): Promise<{ guild: GuildRow | null; error: PgError }> {
  const g = await sb.from('community_guilds').select(GUILD_COLS).order('synced_at', { ascending: false }).limit(20);
  if (g.error) return { guild: null, error: g.error };
  return { guild: pickGuild((g.data || []) as GuildRow[], preferredGuild()), error: null };
}

async function loadGuildAndRanking(sb: Sb): Promise<Omit<CommunityBoard, 'fixture'>> {
  const g = await loadShownGuild(sb);
  if (g.error) return { state: isMissingRelation(g.error) ? 'missing' : 'error', guild: null, members: [] };
  const guild = g.guild;
  if (!guild) return { state: 'empty', guild: null, members: [] };
  const r = await sb.from('community_ranking').select(RANKING_COLS).eq('guild_id', guild.guild_id).limit(MAX_ROWS);
  if (r.error) return { state: isMissingRelation(r.error) ? 'missing' : 'error', guild, members: [] };
  const members = ((r.data || []) as RankingRow[]).map(toRankMember);
  return { state: members.length ? 'ok' : 'empty', guild, members };
}

/** /community: public ranking (opted-in members only, via the community_ranking view). */
export async function getCommunityBoard(): Promise<CommunityBoard> {
  const mode = communityFixtureMode();
  if (mode) {
    const f = communityFixture(mode);
    if (f.missing) return { state: 'missing', fixture: true, guild: null, members: [] };
    return { state: f.ranking.length ? 'ok' : 'empty', fixture: true, guild: f.guild, members: f.ranking.map(toRankMember) };
  }
  const sb = createPublicSupabase();
  if (!sb) return { state: 'off', fixture: false, guild: null, members: [] };
  try {
    return { ...(await loadGuildAndRanking(sb)), fixture: false };
  } catch (e) {
    console.warn(`! コミュニティのデータを読めませんでした: ${(e as Error).message}`);
    return { state: 'error', fixture: false, guild: null, members: [] };
  }
}

export interface MyCommunity extends CommunityBoard {
  /** the viewer's own row in the shown guild (null: not in the bot's data) */
  self: MemberRow | null;
  /** profiles.show_in_ranking (null: column missing / unknown) */
  visible: boolean | null;
  /** profile id used to match the viewer in the public list */
  selfKey: string | null;
}

/** /me: the viewer's own stats (RLS lets a signed-in user read only their own community_members row). */
export async function getMyCommunity(v: Viewer): Promise<MyCommunity> {
  const mode = communityFixtureMode();
  if (mode) {
    const f = communityFixture(mode);
    const self = v.dev ? f.self : null;
    if (f.missing) return { state: 'missing', fixture: true, guild: null, members: [], self: null, visible: null, selfKey: null };
    return {
      state: f.ranking.length ? 'ok' : 'empty', fixture: true, guild: f.guild, members: f.ranking.map(toRankMember),
      self, visible: v.dev ? f.selfVisible : null, selfKey: FIXTURE_DEV_PROFILE,
    };
  }
  const none: MyCommunity = { state: 'off', fixture: false, guild: null, members: [], self: null, visible: null, selfKey: v.id };
  if (!v.id) return none;
  const sb = await createServerSupabase();
  if (!sb) return none;
  try {
    const [board, vis] = await Promise.all([
      loadGuildAndRanking(sb),
      sb.from('profiles').select('show_in_ranking').eq('id', v.id).maybeSingle<{ show_in_ranking: boolean }>(),
    ]);
    const visible = vis.error ? null : vis.data ? vis.data.show_in_ranking !== false : null;
    let self: MemberRow | null = null;
    if (board.guild && v.discordId && board.state !== 'missing') {
      const s = await sb.from('community_members').select(MEMBER_COLS).eq('guild_id', board.guild.guild_id).eq('discord_id', v.discordId).maybeSingle<MemberRow>();
      if (!s.error && s.data) self = { ...s.data, achievements: Array.isArray(s.data.achievements) ? s.data.achievements : [] };
    }
    return { ...board, fixture: false, self, visible, selfKey: v.id };
  } catch (e) {
    console.warn(`! マイページのコミュニティデータを読めませんでした: ${(e as Error).message}`);
    return { ...none, state: 'error' };
  }
}

/** The viewer's own row as a RankMember (for rankOf). */
export const selfRankMember = (m: MemberRow, key: string): RankMember => ({
  key, name: m.name, avatar_url: m.avatar_url, title: m.title, level: m.level, xp: m.xp, dp: m.dp,
  pred_total: m.pred_total, pred_correct: m.pred_correct, pred_current_streak: m.pred_current_streak,
  pred_best_streak: m.pred_best_streak, pred_profit: m.pred_profit,
});
