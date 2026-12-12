// Dev-only SAMPLE community data (screenshots / UI work without Supabase or the bot).
// Enabled only when NODE_ENV !== 'production' AND DEV_COMMUNITY_FIXTURE is set — never in a build / on Vercel.
// Every name is made up and prefixed 「サンプル」; nothing here may be published.
//   DEV_COMMUNITY_FIXTURE=1       → ranking with sample members; with DEV_ADMIN_BYPASS=1 the dev viewer is in it
//   DEV_COMMUNITY_FIXTURE=hidden  → same, but the dev viewer has 「ランキングに表示する」 off
//   DEV_COMMUNITY_FIXTURE=outside → ranking, but the dev viewer is not in the server data
//   DEV_COMMUNITY_FIXTURE=empty   → tables exist but nobody is public yet
//   DEV_COMMUNITY_FIXTURE=missing → migration 0009 not applied
import type { GuildRow, MemberRow, RankingRow } from './types.ts';

const MODES = ['1', 'hidden', 'outside', 'empty', 'missing'] as const;
export type CommunityFixtureMode = (typeof MODES)[number];

export const communityFixtureMode = (): CommunityFixtureMode | null =>
  process.env.NODE_ENV !== 'production' && (MODES as readonly string[]).includes(process.env.DEV_COMMUNITY_FIXTURE || '')
    ? (process.env.DEV_COMMUNITY_FIXTURE as CommunityFixtureMode)
    : null;

const NAMES = [
  'サンプル あかね', 'サンプル ゆう', 'sample_kai', 'サンプル みなと', 'sample_rin', 'サンプル そら', 'sample_hina',
  'サンプル れん', 'sample_mio', 'サンプル はると', 'sample_nagi', 'サンプル つむぎ', 'sample_sora2', 'サンプル いぶき',
  'sample_koharu', 'サンプル たいが', 'sample_yui', 'サンプル しずく', 'sample_asahi', 'サンプル ひびき',
];
const TITLES = ['常連', '予想師', null, 'ボイスの主', null, '新人', null];

/** deterministic pseudo-random numbers (same screenshots every run) */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const xpFor = (lv: number) => 5 * lv * lv + 50 * lv + 100;

export const FIXTURE_GUILD = (now: number): GuildRow => ({
  guild_id: '100000000000000001',
  name: 'サンプルサーバー',
  icon_url: null,
  member_count: 248,
  generated_at: new Date(now - 4 * 60_000).toISOString(),
  synced_at: new Date(now - 3 * 60_000).toISOString(),
});

export const FIXTURE_DEV_PROFILE = '00000000-0000-0000-0000-00000000de01';

// category = the bot's category key (as the real snapshot sends it); '' → その他
const ACH = [
  ['chat_1', 'はじめの一言', 'chat'], ['chat_100', 'おしゃべり 100', 'chat'], ['chat_1000', 'おしゃべり 1000', 'chat'],
  ['vc_1h', 'ボイス 1時間', 'voice'], ['vc_10h', 'ボイス 10時間', 'voice'],
  ['pred_1', 'はじめての予想', 'economy'], ['pred_hit5', '5連続的中', 'economy'], ['pred_50', '予想 50回', 'economy'],
  ['daily_7', '7日連続', 'daily'], ['lv_10', 'レベル 10', 'level'], ['lv_20', 'レベル 20', 'level'],
  ['event_1', 'イベント参加', ''],
] as const;

function members(now: number): MemberRow[] {
  const r = rng(7);
  const synced = new Date(now - 3 * 60_000).toISOString();
  const rows: MemberRow[] = NAMES.map((name, i) => {
    const level = Math.max(1, Math.round(34 - i * 1.6 + r() * 3));
    const need = xpFor(level);
    const inLv = Math.floor(r() * need);
    const total = Math.floor(r() * 60) + (i % 5 === 4 ? 0 : 3);
    const correct = Math.min(total, Math.floor(total * (0.35 + r() * 0.4)));
    const best = Math.min(correct, Math.floor(r() * 9));
    return {
      guild_id: '100000000000000001', discord_id: String(200000000000000000 + i * 1000), name, avatar_url: null,
      level, xp: Array.from({ length: level }, (_, k) => xpFor(k)).reduce((a, b) => a + b, 0) + inLv, xp_in_level: inLv, xp_needed: need,
      dp: Math.floor(r() * 9000) + 200, messages: Math.floor(r() * 5000), vc_seconds: Math.floor(r() * 400_000), daily_streak: Math.floor(r() * 30),
      title: TITLES[i % TITLES.length], achievements: ACH.slice(0, 2 + (i % 8)).map(([id, n, c]) => ({ id, name: n, category: c })),
      pred_total: total, pred_correct: correct, pred_current_streak: Math.min(best, Math.floor(r() * 4)), pred_best_streak: best,
      pred_profit: Math.floor((r() - 0.4) * 3000), synced_at: synced,
    };
  });
  // the dev viewer (DEV_ADMIN_BYPASS=1)
  rows.push({
    guild_id: '100000000000000001', discord_id: '299999999999999999', name: 'サンプル 開発者', avatar_url: null,
    level: 23, xp: 52340, xp_in_level: 1240, xp_needed: 3895, dp: 4820, messages: 2381, vc_seconds: 187_200, daily_streak: 12,
    title: '予想師', achievements: ACH.map(([id, n, c]) => ({ id, name: n, category: c })),
    pred_total: 48, pred_correct: 31, pred_current_streak: 3, pred_best_streak: 7, pred_profit: 1250, synced_at: synced,
  });
  return rows;
}

export interface CommunityFixture {
  missing: boolean;
  guild: GuildRow | null;
  /** public rows (community_ranking) */
  ranking: RankingRow[];
  /** the dev viewer's own row, if they are in the server data */
  self: MemberRow | null;
  /** the dev viewer's 「ランキングに表示する」 */
  selfVisible: boolean;
  /** server rows of the public members by profile id (public profile /u/[id]) */
  byProfile: Map<string, MemberRow>;
}

export function communityFixture(mode: CommunityFixtureMode, now = Date.now()): CommunityFixture {
  if (mode === 'missing') return { missing: true, guild: null, ranking: [], self: null, selfVisible: true, byProfile: new Map() };
  const guild = FIXTURE_GUILD(now);
  const all = members(now);
  const dev = all[all.length - 1];
  const others = all.slice(0, -1);
  const selfVisible = mode !== 'hidden';
  const inData = mode !== 'outside';
  const pub = mode === 'empty' ? [] : [...others, ...(inData && selfVisible ? [dev] : [])];
  const pid = (m: MemberRow) => (m === dev ? FIXTURE_DEV_PROFILE : `00000000-0000-0000-0000-${String(others.indexOf(m) + 1).padStart(12, '0')}`);
  const ranking: RankingRow[] = pub.map((m) => ({
    guild_id: m.guild_id, profile_id: pid(m),
    name: m.name, avatar_url: m.avatar_url, level: m.level, xp: m.xp, xp_in_level: m.xp_in_level, xp_needed: m.xp_needed, dp: m.dp,
    messages: m.messages, vc_seconds: m.vc_seconds, daily_streak: m.daily_streak, title: m.title, achievement_count: m.achievements.length,
    pred_total: m.pred_total, pred_correct: m.pred_correct, pred_current_streak: m.pred_current_streak, pred_best_streak: m.pred_best_streak,
    pred_profit: m.pred_profit, synced_at: m.synced_at,
  }));
  return {
    missing: false, guild, ranking, self: inData && mode !== 'empty' ? dev : null, selfVisible, byProfile: new Map(pub.map((m) => [pid(m), m])),
  };
}
