// Admin LIVE forms ⇄ rows (tournaments / matches). Pure (unit-tested).
import { streamsFromText, streamsToText } from '../live/streams.ts';
import { isoToJstInput, jstInputToIso } from '../live/time.ts';
import type { LiveStatus, Match, StageDef, StageFormat, Tournament } from '../live/types.ts';

export const LIVE_STATUSES: LiveStatus[] = ['upcoming', 'live', 'finished'];
export const LIVE_STATUS_JP: Record<LiveStatus, string> = { upcoming: '予定', live: 'LIVE', finished: '終了' };
export const STAGE_FORMATS: StageFormat[] = ['double_elim', 'triple_elim', 'single_elim', 'group', 'swiss', 'list'];
export const MAP_POOL = ['Abyss', 'Ascent', 'Bind', 'Breeze', 'Corrode', 'Fracture', 'Haven', 'Icebox', 'Lotus', 'Pearl', 'Split', 'Summit', 'Sunset'];

const s = (x: unknown) => (typeof x === 'string' ? x.trim() : typeof x === 'number' ? String(x) : '');
const nul = (x: unknown) => s(x) || null;
const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function int(x: unknown, min: number, max: number): number | null | 'bad' {
  const t = s(x);
  if (!t) return null;
  if (!/^-?\d+$/.test(t)) return 'bad';
  const n = Number(t);
  return n < min || n > max ? 'bad' : n;
}

// ------------------------------------------------------------------ tournaments

export interface TournamentDraft {
  id: number | null;
  slug: string;
  name: string;
  name_ja: string;
  short_name: string;
  region: string;
  tier: string;
  start_date: string;
  end_date: string;
  status: LiveStatus;
  location: string;
  summary: string;
  stages: StageDef[];
  streams: string;
  display_order: string;
  is_featured: boolean;
}

export const emptyTournament = (): TournamentDraft => ({
  id: null, slug: '', name: '', name_ja: '', short_name: '', region: 'Japan', tier: '', start_date: '', end_date: '', status: 'upcoming',
  location: '', summary: '', stages: [{ key: 'main', label: 'メイン', format: 'double_elim' }], streams: '', display_order: '0', is_featured: false,
});

export function tournamentToDraft(t: Tournament): TournamentDraft {
  return {
    id: t.id, slug: t.slug, name: t.name, name_ja: t.name_ja || '', short_name: t.short_name || '', region: t.region || '', tier: t.tier || '',
    start_date: t.start_date || '', end_date: t.end_date || '', status: t.status, location: t.location || '', summary: t.summary || '',
    stages: Array.isArray(t.stages) ? t.stages : [], streams: streamsToText(t.stream_urls), display_order: String(t.display_order ?? 0), is_featured: !!t.is_featured,
  };
}

export type TournamentRowOut = Omit<Tournament, 'id' | 'source' | 'source_id'> & { source?: string; source_id?: string };

export function draftToTournament(d: TournamentDraft): { ok: true; row: TournamentRowOut } | { ok: false; error: string } {
  const slug = s(d.slug).toLowerCase();
  if (!SLUG.test(slug) || slug.length > 80) return { ok: false, error: 'スラッグは半角英小文字・数字・ハイフンで入力してください(80文字まで)。' };
  if (!s(d.name)) return { ok: false, error: '大会名(英語・正式名)を入力してください。' };
  for (const k of ['start_date', 'end_date'] as const) if (s(d[k]) && !DATE.test(s(d[k]))) return { ok: false, error: '日付は YYYY-MM-DD で入力してください。' };
  if (s(d.start_date) && s(d.end_date) && s(d.end_date) < s(d.start_date)) return { ok: false, error: '終了日が開始日より前です。' };
  if (!LIVE_STATUSES.includes(d.status)) return { ok: false, error: '状態が不正です。' };
  const stages: StageDef[] = [];
  for (const st of d.stages || []) {
    const key = s(st.key).toLowerCase();
    if (!key && !s(st.label)) continue;
    if (!SLUG.test(key)) return { ok: false, error: `ステージのキーは半角英小文字・数字・ハイフンです：${st.key || '(空)'}` };
    if (stages.some((x) => x.key === key)) return { ok: false, error: `ステージのキーが重複しています：${key}` };
    if (!STAGE_FORMATS.includes(st.format)) return { ok: false, error: 'ステージの形式が不正です。' };
    stages.push({ key, label: s(st.label) || key, format: st.format });
  }
  const streams = streamsFromText(d.streams);
  if (!streams.ok) return streams;
  const order = int(d.display_order, -9999, 9999);
  if (order === 'bad') return { ok: false, error: '表示順は整数で入力してください。' };
  return {
    ok: true,
    row: {
      slug, name: s(d.name).slice(0, 200), name_ja: nul(d.name_ja), short_name: nul(d.short_name), region: nul(d.region), tier: nul(d.tier),
      start_date: nul(d.start_date), end_date: nul(d.end_date), status: d.status, location: nul(d.location), summary: nul(d.summary),
      stages, stream_urls: streams.list, display_order: order ?? 0, is_featured: !!d.is_featured,
    },
  };
}

// ------------------------------------------------------------------ matches

export interface MatchDraft {
  id: number | null;
  tournament_id: number | null;
  stage: string;
  round_label: string;
  bracket_side: '' | 'upper' | 'middle' | 'lower' | 'final';
  bracket_round: string;
  bracket_slot: string;
  match_number: string;
  best_of: '1' | '3' | '5';
  team1_slug: string;
  team1_name: string;
  team2_slug: string;
  team2_name: string;
  score1: string;
  score2: string;
  status: LiveStatus;
  start: string; // datetime-local (JST)
  time_tbd: boolean;
  streams: string;
  vods: string;
  next_match_id: string;
  next_match_slot: '' | '1' | '2';
  loser_next_match_id: string;
  loser_next_match_slot: '' | '1' | '2';
  note: string;
}

export const emptyMatch = (tournamentId: number | null, stage = ''): MatchDraft => ({
  id: null, tournament_id: tournamentId, stage, round_label: '', bracket_side: '', bracket_round: '', bracket_slot: '', match_number: '', best_of: '3',
  team1_slug: '', team1_name: '', team2_slug: '', team2_name: '', score1: '', score2: '', status: 'upcoming', start: '', time_tbd: false,
  streams: '', vods: '', next_match_id: '', next_match_slot: '', loser_next_match_id: '', loser_next_match_slot: '', note: '',
});

const str = (n: number | null | undefined) => (n == null ? '' : String(n));

export function matchToDraft(m: Match): MatchDraft {
  return {
    id: m.id, tournament_id: m.tournament_id, stage: m.stage || '', round_label: m.round_label || '', bracket_side: m.bracket_side || '',
    bracket_round: str(m.bracket_round), bracket_slot: str(m.bracket_slot), match_number: str(m.match_number),
    best_of: (['1', '3', '5'].includes(String(m.best_of)) ? String(m.best_of) : '3') as MatchDraft['best_of'],
    team1_slug: m.team1_slug || '', team1_name: m.team1_name || '', team2_slug: m.team2_slug || '', team2_name: m.team2_name || '',
    score1: str(m.score1), score2: str(m.score2), status: m.status, start: isoToJstInput(m.start_time), time_tbd: !!m.time_tbd,
    streams: streamsToText(m.stream_urls), vods: streamsToText(m.vod_urls),
    next_match_id: str(m.next_match_id), next_match_slot: (str(m.next_match_slot) as MatchDraft['next_match_slot']) || '',
    loser_next_match_id: str(m.loser_next_match_id), loser_next_match_slot: (str(m.loser_next_match_slot) as MatchDraft['loser_next_match_slot']) || '',
    note: m.note || '',
  };
}

export type MatchRowOut = Omit<Match, 'id' | 'source' | 'source_id' | 'updated_at' | 'maps'>;

/** teamNames: our team slugs → names (a picked slug fills the name). */
export function draftToMatch(d: MatchDraft, teamNames: Map<string, string>): { ok: true; row: MatchRowOut } | { ok: false; error: string } {
  if (!d.tournament_id) return { ok: false, error: '大会を選んでください。' };
  const num = (x: string, min: number, max: number, label: string) => {
    const v = int(x, min, max);
    if (v === 'bad') throw new Error(`${label}は ${min}〜${max} の整数で入力してください。`);
    return v;
  };
  try {
    const team = (slug: string, name: string) => {
      const sl = s(slug).toLowerCase();
      if (sl && !teamNames.has(sl)) throw new Error(`登録されていないチームです：${sl}`);
      const nm = s(name) || (sl ? teamNames.get(sl)! : '');
      return { slug: sl || null, name: nm ? nm.slice(0, 80) : null };
    };
    const t1 = team(d.team1_slug, d.team1_name);
    const t2 = team(d.team2_slug, d.team2_name);
    if (t1.slug && t1.slug === t2.slug) throw new Error('チーム1とチーム2が同じです。');
    if (!LIVE_STATUSES.includes(d.status)) throw new Error('状態が不正です。');
    if (!['', 'upper', 'middle', 'lower', 'final'].includes(d.bracket_side)) throw new Error('ブラケットの側が不正です。');
    const start = s(d.start) ? jstInputToIso(d.start) : null;
    if (s(d.start) && !start) throw new Error('開始日時が読めません。');
    if (d.status !== 'upcoming' && (!t1.name || !t2.name)) throw new Error('LIVE / 終了にするには両チームが必要です。');
    const streams = streamsFromText(d.streams);
    if (!streams.ok) throw new Error(streams.error);
    const vods = streamsFromText(d.vods);
    if (!vods.ok) throw new Error(vods.error);
    const next = num(d.next_match_id, 1, Number.MAX_SAFE_INTEGER, '勝者の行き先');
    const lnext = num(d.loser_next_match_id, 1, Number.MAX_SAFE_INTEGER, '敗者の行き先');
    if (next && d.id && next === d.id) throw new Error('勝者の行き先に自分自身は選べません。');
    if (lnext && d.id && lnext === d.id) throw new Error('敗者の行き先に自分自身は選べません。');
    if (next && !d.next_match_slot) throw new Error('勝者の行き先の枠(チーム1 / チーム2)を選んでください。');
    if (lnext && !d.loser_next_match_slot) throw new Error('敗者の行き先の枠(チーム1 / チーム2)を選んでください。');
    if (next && lnext && next === lnext && d.next_match_slot === d.loser_next_match_slot) throw new Error('勝者と敗者が同じ枠に入ります。');
    const bo = Number(d.best_of) as 1 | 3 | 5;
    const s1 = num(d.score1, 0, 99, 'スコア');
    const s2 = num(d.score2, 0, 99, 'スコア');
    if (d.status === 'finished' && (s1 == null || s2 == null || s1 === s2)) throw new Error('終了にするにはシリーズのスコア(引き分け以外)が必要です。');
    return {
      ok: true,
      row: {
        tournament_id: d.tournament_id, stage: nul(d.stage), round_label: nul(d.round_label)?.slice(0, 60) ?? null,
        bracket_side: (d.bracket_side || null) as Match['bracket_side'],
        bracket_round: num(d.bracket_round, 1, 20, 'ラウンド'), bracket_slot: num(d.bracket_slot, 1, 64, '枠の位置'), match_number: num(d.match_number, 1, 999, '試合番号'),
        best_of: bo, team1_slug: t1.slug, team1_name: t1.name, team2_slug: t2.slug, team2_name: t2.name, score1: s1, score2: s2, status: d.status,
        start_time: start, time_tbd: !!d.time_tbd, stream_urls: streams.list, vod_urls: vods.list,
        next_match_id: next, next_match_slot: next ? (Number(d.next_match_slot) as 1 | 2) : null,
        loser_next_match_id: lnext, loser_next_match_slot: lnext ? (Number(d.loser_next_match_slot) as 1 | 2) : null,
        note: nul(d.note)?.slice(0, 200) ?? null,
      },
    };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
