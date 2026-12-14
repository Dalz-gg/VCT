// Row shapes of the match tables (supabase/migrations/0001_init.sql + 0007_live.sql). Pure types.

export type LiveStatus = 'upcoming' | 'live' | 'finished';
export type BracketSide = 'upper' | 'middle' | 'lower' | 'final';
export type StageFormat = 'triple_elim' | 'double_elim' | 'single_elim' | 'group' | 'swiss' | 'list';

export interface Stream {
  name: string;
  platform: 'twitch' | 'youtube' | 'other' | string;
  url: string;
}

export interface StageDef {
  key: string;
  label: string;
  format: StageFormat;
}

export interface Tournament {
  id: number;
  slug: string;
  name: string;
  name_ja: string | null;
  short_name: string | null;
  region: string | null;
  tier: string | null;
  start_date: string | null;
  end_date: string | null;
  status: LiveStatus;
  location: string | null;
  summary: string | null;
  stages: StageDef[];
  stream_urls: Stream[];
  display_order: number;
  is_featured: boolean;
  source: string | null;
  source_id: string | null;
}

export interface MatchMap {
  id: number;
  match_id: number;
  map_order: number;
  map_name: string | null;
  score1: number | null;
  score2: number | null;
  picked_by: string | null;
  status: LiveStatus;
}

export interface Match {
  id: number;
  tournament_id: number | null;
  stage: string | null;
  round_label: string | null;
  bracket_side: BracketSide | null;
  bracket_round: number | null;
  bracket_slot: number | null;
  match_number: number | null;
  best_of: number | null;
  team1_slug: string | null;
  team2_slug: string | null;
  team1_name: string | null;
  team2_name: string | null;
  score1: number | null;
  score2: number | null;
  status: LiveStatus;
  start_time: string | null;
  time_tbd: boolean;
  stream_urls: Stream[];
  vod_urls: Stream[];
  next_match_id: number | null;
  next_match_slot: number | null;
  loser_next_match_id: number | null;
  loser_next_match_slot: number | null;
  note: string | null;
  source: string | null;
  source_id: string | null;
  updated_at?: string | null;
  maps?: MatchMap[];
}

export interface Player {
  id: number;
  ign: string;
  name: string | null;
  country: string | null;
  team_slug: string | null;
  role: string | null;
  photo_path: string | null;
  source_id: string | null;
}

export interface PlayerTeam {
  id: number;
  player_id: number;
  team_slug: string | null;
  team_name: string | null;
  joined_on: string | null;
  left_on: string | null;
  role: string | null;
  note: string | null;
}

export interface StatRow {
  id?: number;
  match_map_id: number;
  player_id: number;
  team_slug: string | null;
  agent: string | null;
  rating: number | null;
  acs: number | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  kd_diff: number | null;
  kast: number | null;
  adr: number | null;
  hs_pct: number | null;
  first_kills: number | null;
  first_deaths: number | null;
}

// ---- post-match details (supabase/migrations/0008_match_details.sql)

/** how a round ended */
export type RoundHow = 'elim' | 'boom' | 'defuse' | 'time';
/** one round; w = winner (1 = team1 of the match), side = the winner's side */
export interface Round {
  w: 1 | 2;
  side: 'atk' | 'def' | null;
  how: RoundHow | null;
  /** filled in from the final score (the source had no record of this round) */
  est?: boolean;
}
export interface SideKDA {
  k: number;
  d: number;
  a: number;
}
/** K/D/A plus the rate stats where the source has them (VLR.gg) */
export interface SideLine extends SideKDA {
  rating?: number | null;
  acs?: number | null;
  kast?: number | null;
  adr?: number | null;
  hs?: number | null;
  fk?: number | null;
  fd?: number | null;
}
/** player_map_stats.sides */
export interface StatSides {
  atk?: SideLine | null;
  def?: SideLine | null;
}
/** match_maps.rounds / vod_url / detail_note (read only on the match page) */
export interface MapDetail {
  id: number;
  rounds: Round[];
  vod_url: string | null;
  detail_note: string | null;
}
export const MAP_DETAIL_COLS = 'id, rounds, vod_url, detail_note';
export const STAT_SIDE_COLS = 'id, sides';

export const TOURNAMENT_COLS =
  'id, slug, name, name_ja, short_name, region, tier, start_date, end_date, status, location, summary, stages, stream_urls, display_order, is_featured, source, source_id';
export const MATCH_COLS =
  'id, tournament_id, stage, round_label, bracket_side, bracket_round, bracket_slot, match_number, best_of, team1_slug, team2_slug, team1_name, team2_name, score1, score2, status, start_time, time_tbd, stream_urls, vod_urls, next_match_id, next_match_slot, loser_next_match_id, loser_next_match_slot, note, source, source_id, updated_at';
export const MAP_COLS = 'id, match_id, map_order, map_name, score1, score2, picked_by, status';
export const PLAYER_COLS = 'id, ign, name, country, team_slug, role, photo_path, source_id';
export const STAT_COLS =
  'id, match_map_id, player_id, team_slug, agent, rating, acs, kills, deaths, assists, kd_diff, kast, adr, hs_pct, first_kills, first_deaths';

export const STATUS_JP: Record<LiveStatus, string> = { upcoming: '予定', live: 'LIVE', finished: '終了' };
export const SIDE_JP: Record<BracketSide, string> = { upper: 'アッパー', middle: 'ミドル', lower: 'ローワー', final: '決勝' };
export const FORMAT_JP: Record<StageFormat, string> = {
  triple_elim: 'トリプルエリミネーション',
  double_elim: 'ダブルエリミネーション',
  single_elim: 'シングルエリミネーション',
  group: 'グループ',
  swiss: 'スイス式',
  list: '試合一覧',
};
