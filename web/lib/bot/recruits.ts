// Rank recruitment (Discord's ランク募集, cogs/valo.py in the bot) as the site sees it. Shared by the server (bot client,
// API routes) and the client components, so no server-only imports here.
// Public list: ranks and counts only. A signed-in server member also gets names / avatars and whether they joined.

export interface RecruitRank {
  tier: string | null; // iron … radiant, unranked
  division: number | null;
  label: string | null; // ゴールド2
}

export interface RecruitSlot {
  kind: 'member' | 'reserved';
  host?: boolean;
  rank?: RecruitRank;
  id?: string;
  name?: string;
  avatar?: string | null;
}

export interface Recruit {
  id: string;
  title: string | null;
  formation: string; // デュオ / トリオ / フルパ
  max_players: number;
  count: number;
  scheduled_time: string | null;
  created_at: number; // unix seconds
  expires_at: number;
  vc: { mode: 'new' | 'current' | 'ingame'; name: string | null };
  slots: RecruitSlot[];
  message_url: string;
  joined: boolean;
}

export interface RecruitList {
  recruits: Recruit[];
  register_url: string | null;
  /** the bot could not be reached (the list is then empty) */
  offline?: boolean;
}

export interface RecruitJoin {
  ok: true;
  vc_url: string | null;
  recruit: Recruit | null;
}

const TIERS = ['iron', 'bronze', 'silver', 'gold', 'platinum', 'diamond', 'ascendant', 'immortal', 'radiant', 'unranked'];
const DISCORD_URL = /^https:\/\/(?:discord\.com|ptb\.discord\.com|canary\.discord\.com)\/channels\/\d{5,25}\/\d{5,25}(?:\/\d{5,25})?$/;

export const isRecruitId = (x: unknown): x is string => typeof x === 'string' && /^\d{5,25}$/.test(x);
/** only Discord channel links are ever opened from the site */
export const discordUrl = (x: unknown): string | null => (typeof x === 'string' && DISCORD_URL.test(x) ? x : null);

const str = (x: unknown) => (typeof x === 'string' && x ? x : null);
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

function normRank(x: unknown): RecruitRank {
  const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const tier = typeof r.tier === 'string' && TIERS.includes(r.tier) ? r.tier : null;
  const division = typeof r.division === 'number' && [1, 2, 3].includes(r.division) ? r.division : null;
  return { tier, division, label: str(r.label) };
}

function normSlot(x: unknown): RecruitSlot {
  const s = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  if (s.kind !== 'member') return { kind: 'reserved' };
  const avatar = str(s.avatar);
  return {
    kind: 'member', host: !!s.host, rank: normRank(s.rank),
    ...(typeof s.id === 'string' ? { id: s.id } : {}),
    ...(typeof s.name === 'string' ? { name: s.name.slice(0, 64) } : {}),
    ...(avatar && /^https:\/\/cdn\.discordapp\.com\//.test(avatar) ? { avatar } : {}),
  };
}

export function normRecruit(x: unknown): Recruit | null {
  const r = (x && typeof x === 'object' ? x : null) as Record<string, unknown> | null;
  if (!r || !isRecruitId(r.id)) return null;
  const vc = (r.vc && typeof r.vc === 'object' ? r.vc : {}) as Record<string, unknown>;
  const mode = vc.mode === 'new' || vc.mode === 'current' ? vc.mode : 'ingame';
  const slots = Array.isArray(r.slots) ? r.slots.map(normSlot).slice(0, 10) : [];
  return {
    id: r.id, title: str(r.title), formation: str(r.formation) || '募集', max_players: num(r.max_players) || slots.length,
    count: num(r.count) || slots.length, scheduled_time: str(r.scheduled_time), created_at: num(r.created_at), expires_at: num(r.expires_at),
    vc: { mode, name: str(vc.name) }, slots, message_url: discordUrl(r.message_url) || '', joined: !!r.joined,
  };
}

export function normRecruitList(x: unknown): RecruitList {
  const d = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const recruits = (Array.isArray(d.recruits) ? d.recruits : []).map(normRecruit).filter((r): r is Recruit => !!r);
  return { recruits, register_url: discordUrl(d.register_url) };
}

/** open spots (reserved slots count as taken) */
export const openSpots = (r: Recruit) => Math.max(0, r.max_players - r.count);

const VC_LABEL = { new: '専用VC', current: 'VC', ingame: 'ゲーム内VC' } as const;
export const vcLabel = (r: Recruit) => (r.vc.name && r.vc.mode !== 'ingame' ? r.vc.name : VC_LABEL[r.vc.mode]);

/** next.js dev sample (DEV_BOT_FIXTURE) — fictional players only */
export function fixtureRecruits(now = Date.now() / 1000, viewer = false): RecruitList {
  const m = (name: string, tier: string, division: number | null, host = false, id = '1'): RecruitSlot => ({
    kind: 'member', host, rank: { tier, division, label: null }, ...(viewer ? { id, name, avatar: null } : {}),
  });
  return {
    register_url: null,
    recruits: [
      {
        id: '900000000000000001', title: 'まったりランク', formation: 'トリオ', max_players: 3, count: 2, scheduled_time: null,
        created_at: now - 600, expires_at: now + 3000, vc: { mode: 'new', name: 'VALORANT 1' }, message_url: '', joined: false,
        slots: [m('サンプル太郎', 'gold', 2, true), m('サンプル花子', 'platinum', 1, false, '2')],
      },
      {
        id: '900000000000000002', title: null, formation: 'フルパ', max_players: 5, count: 3, scheduled_time: '22:00',
        created_at: now - 1500, expires_at: now + 2100, vc: { mode: 'ingame', name: null }, message_url: '', joined: false,
        slots: [m('サンプル次郎', 'diamond', 3, true), { kind: 'reserved' }, m('サンプル三郎', 'ascendant', 1, false, '3')],
      },
    ],
  };
}

/** rank icon in public/assets/img/ranks (scripts/fetch-rank-art.mjs); without a division, the tier's first icon */
export function rankIcon(rank: RecruitRank | undefined): string | null {
  const t = rank?.tier;
  if (!t) return null;
  return `/assets/img/ranks/${t === 'radiant' || t === 'unranked' ? t : `${t}${rank.division || 1}`}.webp`;
}

export const TIER_JA: Record<string, string> = {
  iron: 'アイアン', bronze: 'ブロンズ', silver: 'シルバー', gold: 'ゴールド', platinum: 'プラチナ', diamond: 'ダイヤモンド',
  ascendant: 'アセンダント', immortal: 'イモータル', radiant: 'レディアント', unranked: 'アンランク',
};
export const rankLabel = (r: RecruitRank | undefined) => r?.label || (r?.tier ? `${TIER_JA[r.tier]}${r.tier === 'radiant' || r.tier === 'unranked' ? '' : r.division || ''}` : 'ランク不明');
