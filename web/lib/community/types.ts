// Community stats pushed by the Discord bot (POST /api/v1/community/snapshot) and the rows stored in Supabase
// (supabase/migrations/0009_community.sql). Pure types: safe to import from tests and client code.

export interface SnapshotAchievement {
  id: string;
  name: string;
  category: string;
}

export interface SnapshotPredictions {
  total: number;
  correct: number;
  current_streak: number;
  best_streak: number;
  profit: number;
}

export interface SnapshotMember {
  discord_id: string;
  name: string;
  avatar: string | null;
  level: number;
  xp: number;
  xp_in_level: number;
  xp_needed: number;
  dp: number;
  messages: number;
  vc_seconds: number;
  daily_streak: number;
  title: string | null;
  achievements: SnapshotAchievement[];
  predictions: SnapshotPredictions;
}

export interface Snapshot {
  guild: { id: string; name: string; icon: string | null };
  generated_at: string;
  members: SnapshotMember[];
}

/** community_guilds row */
export interface GuildRow {
  guild_id: string;
  name: string;
  icon_url: string | null;
  member_count: number;
  generated_at: string | null;
  synced_at: string;
}

/** community_members row (only the service role and the member themself can read it) */
export interface MemberRow {
  guild_id: string;
  discord_id: string;
  name: string;
  avatar_url: string | null;
  level: number;
  xp: number;
  xp_in_level: number;
  xp_needed: number;
  dp: number;
  messages: number;
  vc_seconds: number;
  daily_streak: number;
  title: string | null;
  achievements: SnapshotAchievement[];
  pred_total: number;
  pred_correct: number;
  pred_current_streak: number;
  pred_best_streak: number;
  pred_profit: number;
  synced_at: string;
}

/** community_ranking view row: opted-in members only, no discord_id, no achievement list. */
export interface RankingRow {
  guild_id: string;
  profile_id: string;
  name: string;
  avatar_url: string | null;
  level: number;
  xp: number;
  xp_in_level: number;
  xp_needed: number;
  dp: number;
  messages: number;
  vc_seconds: number;
  daily_streak: number;
  title: string | null;
  achievement_count: number;
  pred_total: number;
  pred_correct: number;
  pred_current_streak: number;
  pred_best_streak: number;
  pred_profit: number;
  synced_at: string;
}

export const GUILD_COLS = 'guild_id, name, icon_url, member_count, generated_at, synced_at';
export const MEMBER_COLS =
  'guild_id, discord_id, name, avatar_url, level, xp, xp_in_level, xp_needed, dp, messages, vc_seconds, daily_streak, title, achievements, pred_total, pred_correct, pred_current_streak, pred_best_streak, pred_profit, synced_at';
export const RANKING_COLS =
  'guild_id, profile_id, name, avatar_url, level, xp, xp_in_level, xp_needed, dp, messages, vc_seconds, daily_streak, title, achievement_count, pred_total, pred_correct, pred_current_streak, pred_best_streak, pred_profit, synced_at';
