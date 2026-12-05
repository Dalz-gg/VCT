'use server';
// Admin LIVE Server Actions: tournaments / matches CRUD, live scoring (maps, series, finish → auto-advance),
// player stats per map (pasted table; players created on the fly). Every action re-checks admin on the server,
// writes with the service-role client and revalidates the public pages that show the data.
import { revalidatePath } from 'next/cache';
import { draftToMatch, draftToTournament, type MatchDraft, type TournamentDraft } from '@/lib/admin/live-form';
import { requireAdmin } from '@/lib/auth';
import { getTeams } from '@/lib/data';
import { advancePlan, isDecided, retractPlan, seriesFromMaps, slotPatch } from '@/lib/live/bracket';
import { normMatch } from '@/lib/live/data';
import { normAgent } from '@/lib/live/stats';
import { MAP_COLS, MATCH_COLS, type LiveStatus, type Match, type MatchMap } from '@/lib/live/types';
import { createAdminSupabase } from '@/lib/supabase/admin';
import type { SupabaseClient } from '@supabase/supabase-js';

export type LiveResult<T = unknown> = ({ ok: true; msg?: string } & T) | { ok: false; error: string };
export interface ScoreState { match: Match; maps: MatchMap[] }

const NOT_READY = { ok: false as const, error: 'Supabase(SUPABASE_SERVICE_ROLE_KEY)が未設定のため保存できません(読み取り専用)。' };

async function ready(): Promise<SupabaseClient | null> {
  await requireAdmin();
  return createAdminSupabase();
}

async function loadState(sb: SupabaseClient, id: number): Promise<ScoreState | null> {
  const [m, maps] = await Promise.all([
    sb.from('matches').select(MATCH_COLS).eq('id', id).maybeSingle<Match>(),
    sb.from('match_maps').select(MAP_COLS).eq('match_id', id).order('map_order'),
  ]);
  if (!m.data) return null;
  return { match: normMatch(m.data), maps: (maps.data || []) as MatchMap[] };
}

/** Public pages showing a match: /live, its tournament, the match, (teams: after results / edits). */
async function revalidateMatches(sb: SupabaseClient, matches: Pick<Match, 'id' | 'tournament_id' | 'team1_slug' | 'team2_slug'>[], teams = false) {
  revalidatePath('/live');
  revalidatePath('/admin/live');
  const tids = [...new Set(matches.map((m) => m.tournament_id).filter((x): x is number => x != null))];
  if (tids.length) {
    const { data } = await sb.from('tournaments').select('slug').in('id', tids);
    for (const t of (data || []) as { slug: string }[]) revalidatePath(`/live/${t.slug}`);
  }
  for (const m of matches) revalidatePath(`/matches/${m.id}`);
  if (teams) for (const s of new Set(matches.flatMap((m) => [m.team1_slug, m.team2_slug]).filter(Boolean) as string[])) revalidatePath(`/teams/${s}`);
}

const okId = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) > 0;

// ------------------------------------------------------------------ tournaments

export async function saveTournament(d: TournamentDraft): Promise<LiveResult<{ id: number }>> {
  const sb = await ready();
  if (!sb) return NOT_READY;
  const r = draftToTournament(d);
  if (!r.ok) return r;
  if (d.id) {
    const { data: old } = await sb.from('tournaments').select('slug').eq('id', d.id).maybeSingle<{ slug: string }>();
    const { error } = await sb.from('tournaments').update(r.row).eq('id', d.id);
    if (error) return { ok: false, error: error.code === '23505' ? `同じスラッグの大会があります：${r.row.slug}` : error.message };
    if (old && old.slug !== r.row.slug) revalidatePath(`/live/${old.slug}`);
    revalidatePath(`/live/${r.row.slug}`);
    revalidatePath('/live');
    revalidatePath('/admin/live');
    return { ok: true, id: d.id, msg: '保存しました。' };
  }
  const { data, error } = await sb.from('tournaments').insert({ ...r.row, source: 'manual', source_id: r.row.slug }).select('id').single<{ id: number }>();
  if (error || !data) return { ok: false, error: error?.code === '23505' ? `同じスラッグの大会があります：${r.row.slug}` : error?.message || '保存できませんでした。' };
  revalidatePath('/live');
  revalidatePath('/admin/live');
  return { ok: true, id: data.id, msg: '大会を作成しました。' };
}

export async function deleteTournament(id: number): Promise<LiveResult> {
  const sb = await ready();
  if (!sb) return NOT_READY;
  if (!okId(id)) return { ok: false, error: '大会が見つかりません。' };
  const { data: t } = await sb.from('tournaments').select('slug').eq('id', id).maybeSingle<{ slug: string }>();
  const { error } = await sb.from('tournaments').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  if (t) revalidatePath(`/live/${t.slug}`);
  revalidatePath('/live');
  revalidatePath('/admin/live');
  return { ok: true, msg: '大会と試合を削除しました。' };
}

// ------------------------------------------------------------------ matches

export async function saveMatch(d: MatchDraft): Promise<LiveResult<{ id: number }>> {
  const sb = await ready();
  if (!sb) return NOT_READY;
  const teams = new Map((await getTeams()).map((t) => [t.slug, t.name]));
  const r = draftToMatch(d, teams);
  if (!r.ok) return r;
  for (const nid of [r.row.next_match_id, r.row.loser_next_match_id]) {
    if (!nid) continue;
    const { data } = await sb.from('matches').select('id, tournament_id').eq('id', nid).maybeSingle<{ id: number; tournament_id: number }>();
    if (!data) return { ok: false, error: `行き先の試合が見つかりません(#${nid})。` };
  }
  let id = d.id;
  let old: Match | null = null;
  if (id) {
    old = (await sb.from('matches').select(MATCH_COLS).eq('id', id).maybeSingle<Match>()).data;
    if (!old) return { ok: false, error: '試合が見つかりません(削除された可能性があります)。' };
    const { error } = await sb.from('matches').update(r.row).eq('id', id);
    if (error) return { ok: false, error: error.message };
  } else {
    const { data, error } = await sb.from('matches').insert({ ...r.row, source: 'manual' }).select('id').single<{ id: number }>();
    if (error || !data) return { ok: false, error: error?.message || '保存できませんでした。' };
    id = data.id;
  }
  await revalidateMatches(sb, [{ id: id!, ...r.row }, ...(old ? [old] : [])], true);
  return { ok: true, id: id!, msg: d.id ? '保存しました。' : '試合を作成しました。' };
}

export async function deleteMatch(id: number): Promise<LiveResult> {
  const sb = await ready();
  if (!sb) return NOT_READY;
  if (!okId(id)) return { ok: false, error: '試合が見つかりません。' };
  const { data: m } = await sb.from('matches').select(MATCH_COLS).eq('id', id).maybeSingle<Match>();
  if (!m) return { ok: false, error: '試合が見つかりません。' };
  const { error } = await sb.from('matches').delete().eq('id', id);
  if (error) return { ok: false, error: error.message };
  await revalidateMatches(sb, [m], true);
  return { ok: true, msg: '試合を削除しました。' };
}

// ------------------------------------------------------------------ live scoring

export interface MapPatch {
  map_name?: string | null;
  score1?: number;
  score2?: number;
  picked_by?: string | null;
  status?: LiveStatus;
}

const score = (x: unknown) => (Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 99 ? (x as number) : null);

/** Recompute the series from finished maps; set LIVE when scoring starts. */
async function syncSeries(sb: SupabaseClient, st: ScoreState, startLive: boolean) {
  const { s1, s2 } = seriesFromMaps(st.maps);
  const patch: Partial<Match> = {};
  if (st.maps.some((x) => x.status === 'finished') && (st.match.score1 !== s1 || st.match.score2 !== s2)) Object.assign(patch, { score1: s1, score2: s2 });
  if (startLive && st.match.status === 'upcoming') Object.assign(patch, { status: 'live', score1: s1, score2: s2 });
  if (Object.keys(patch).length) {
    const { error } = await sb.from('matches').update(patch).eq('id', st.match.id);
    if (error) throw new Error(error.message);
  }
}

export async function scoreMap(matchId: number, mapOrder: number, p: MapPatch): Promise<LiveResult<ScoreState>> {
  const sb = await ready();
  if (!sb) return NOT_READY;
  if (!okId(matchId) || !Number.isInteger(mapOrder) || mapOrder < 1 || mapOrder > 5) return { ok: false, error: 'マップの番号が不正です。' };
  const st = await loadState(sb, matchId);
  if (!st) return { ok: false, error: '試合が見つかりません。' };
  if (st.match.status === 'finished') return { ok: false, error: '終了した試合です。直すときは「試合を再開」を押してください。' };
  if (mapOrder > (st.match.best_of || 5)) return { ok: false, error: `BO${st.match.best_of} の試合です。` };
  const cur = st.maps.find((x) => x.map_order === mapOrder);
  const row: Record<string, unknown> = { match_id: matchId, map_order: mapOrder };
  if (p.map_name !== undefined) row.map_name = p.map_name ? String(p.map_name).trim().slice(0, 40) || null : null;
  if (p.picked_by !== undefined) row.picked_by = p.picked_by ? String(p.picked_by).slice(0, 80) : null;
  if (p.score1 !== undefined) {
    if (score(p.score1) === null) return { ok: false, error: 'スコアが不正です。' };
    row.score1 = p.score1;
  }
  if (p.score2 !== undefined) {
    if (score(p.score2) === null) return { ok: false, error: 'スコアが不正です。' };
    row.score2 = p.score2;
  }
  const s1 = (row.score1 as number | undefined) ?? cur?.score1 ?? null;
  const s2 = (row.score2 as number | undefined) ?? cur?.score2 ?? null;
  let status = p.status ?? cur?.status ?? 'upcoming';
  if (!p.status && (p.score1 !== undefined || p.score2 !== undefined) && status === 'upcoming') status = 'live';
  if (status === 'finished' && (s1 == null || s2 == null || s1 === s2)) return { ok: false, error: 'マップを終えるには、引き分け以外のスコアが必要です。' };
  row.status = status;
  if (status !== 'upcoming') {
    row.score1 = s1 ?? 0;
    row.score2 = s2 ?? 0;
  }
  const { error } = await sb.from('match_maps').upsert(row, { onConflict: 'match_id,map_order' });
  if (error) return { ok: false, error: error.message };
  // only one live map at a time: an earlier live map with a decided score is finished
  if (status === 'live') {
    for (const o of st.maps) {
      if (o.map_order !== mapOrder && o.status === 'live' && o.score1 != null && o.score2 != null && o.score1 !== o.score2) {
        await sb.from('match_maps').update({ status: 'finished' }).eq('id', o.id);
      }
    }
  }
  const after = (await loadState(sb, matchId))!;
  await syncSeries(sb, after, status === 'live' || status === 'finished');
  const fresh = (await loadState(sb, matchId))!;
  await revalidateMatches(sb, [fresh.match]);
  const decided = isDecided(fresh.match.score1, fresh.match.score2, fresh.match.best_of);
  return { ok: true, ...fresh, msg: status === 'finished' ? (decided ? 'マップを終了しました。勝敗が決まりました：「試合終了」で勝者を進めます。' : 'マップを終了しました。') : '保存しました。' };
}

export async function deleteMap(matchId: number, mapOrder: number): Promise<LiveResult<ScoreState>> {
  const sb = await ready();
  if (!sb) return NOT_READY;
  const st = await loadState(sb, matchId);
  if (!st) return { ok: false, error: '試合が見つかりません。' };
  const { error } = await sb.from('match_maps').delete().eq('match_id', matchId).eq('map_order', mapOrder);
  if (error) return { ok: false, error: error.message };
  const after = (await loadState(sb, matchId))!;
  await syncSeries(sb, after, false);
  const fresh = (await loadState(sb, matchId))!;
  await revalidateMatches(sb, [fresh.match]);
  return { ok: true, ...fresh, msg: 'マップを削除しました(スタッツも消えます)。' };
}

/** Series score by hand (results without map details). */
export async function setSeries(matchId: number, s1: number, s2: number): Promise<LiveResult<ScoreState>> {
  const sb = await ready();
  if (!sb) return NOT_READY;
  if (score(s1) === null || score(s2) === null) return { ok: false, error: 'スコアが不正です。' };
  const st = await loadState(sb, matchId);
  if (!st) return { ok: false, error: '試合が見つかりません。' };
  if (st.match.status === 'finished') return { ok: false, error: '終了した試合です。直すときは「試合を再開」を押してください。' };
  const n = Math.floor((st.match.best_of || 3) / 2) + 1;
  if (s1 > n || s2 > n) return { ok: false, error: `BO${st.match.best_of} なので ${n} までです。` };
  const { error } = await sb.from('matches').update({ score1: s1, score2: s2, status: st.match.status === 'upcoming' ? 'live' : st.match.status }).eq('id', matchId);
  if (error) return { ok: false, error: error.message };
  const fresh = (await loadState(sb, matchId))!;
  await revalidateMatches(sb, [fresh.match]);
  return { ok: true, ...fresh, msg: '保存しました。' };
}

export async function setMatchStatus(matchId: number, status: 'upcoming' | 'live'): Promise<LiveResult<ScoreState>> {
  const sb = await ready();
  if (!sb) return NOT_READY;
  const st = await loadState(sb, matchId);
  if (!st) return { ok: false, error: '試合が見つかりません。' };
  if (st.match.status === 'finished') return { ok: false, error: '終了した試合です。「試合を再開」を使ってください。' };
  if (status === 'live' && (!(st.match.team1_name || st.match.team1_slug) || !(st.match.team2_name || st.match.team2_slug))) return { ok: false, error: '両チームが決まっていません。' };
  const { error } = await sb.from('matches').update({ status, ...(status === 'live' && st.match.score1 == null ? { score1: 0, score2: 0 } : {}) }).eq('id', matchId);
  if (error) return { ok: false, error: error.message };
  const fresh = (await loadState(sb, matchId))!;
  await revalidateMatches(sb, [fresh.match]);
  return { ok: true, ...fresh, msg: status === 'live' ? 'LIVE にしました。' : '予定に戻しました。' };
}

/** Finish the series: score from finished maps (or the series score), status finished, winner / loser to the next slots. */
export async function finishMatch(matchId: number): Promise<LiveResult<ScoreState>> {
  const sb = await ready();
  if (!sb) return NOT_READY;
  const st = await loadState(sb, matchId);
  if (!st) return { ok: false, error: '試合が見つかりません。' };
  const m = st.match;
  if (m.status === 'finished') return { ok: false, error: 'すでに終了しています。' };
  const fromMaps = seriesFromMaps(st.maps);
  const useMaps = st.maps.some((x) => x.status === 'finished');
  const s1 = useMaps ? fromMaps.s1 : m.score1 ?? 0;
  const s2 = useMaps ? fromMaps.s2 : m.score2 ?? 0;
  if (s1 === s2) return { ok: false, error: `シリーズが ${s1}-${s2} です。勝敗が決まってから終了してください。` };
  const liveMap = st.maps.find((x) => x.status === 'live');
  if (liveMap) return { ok: false, error: `MAP ${liveMap.map_order} が LIVE のままです。先にマップを終了してください。` };
  const { error } = await sb.from('matches').update({ status: 'finished', score1: s1, score2: s2 }).eq('id', matchId);
  if (error) return { ok: false, error: error.message };
  // unplayed maps of a decided series
  await sb.from('match_maps').delete().eq('match_id', matchId).eq('status', 'upcoming').is('score1', null);
  const plan = advancePlan(m, s1 > s2 ? 1 : 2);
  const moved: string[] = [];
  const touched: Pick<Match, 'id' | 'tournament_id' | 'team1_slug' | 'team2_slug'>[] = [m];
  for (const u of plan) {
    const { data: target, error: e2 } = await sb.from('matches').update(slotPatch(u)).eq('id', u.matchId).neq('status', 'finished').select('id, tournament_id, team1_slug, team2_slug, round_label').maybeSingle<Match>();
    if (e2) return { ok: false, error: `結果は保存しましたが、次の試合に進められませんでした：${e2.message}` };
    if (target) {
      touched.push(target);
      moved.push(`${u.name || u.slug} → ${target.round_label || `#${target.id}`}`);
    }
  }
  await revalidateMatches(sb, touched, true);
  const fresh = (await loadState(sb, matchId))!;
  return { ok: true, ...fresh, msg: `試合を終了しました(${s1}-${s2})。${moved.length ? `進出：${moved.join(' / ')}` : ''}` };
}

/** Re-open a finished match (fix a mistake): status live, and the teams it advanced are taken back out of next matches that have not started. */
export async function reopenMatch(matchId: number): Promise<LiveResult<ScoreState>> {
  const sb = await ready();
  if (!sb) return NOT_READY;
  const st = await loadState(sb, matchId);
  if (!st) return { ok: false, error: '試合が見つかりません。' };
  const m = st.match;
  const ids = [m.next_match_id, m.loser_next_match_id].filter((x): x is number => !!x);
  const { data: targets } = ids.length ? await sb.from('matches').select(MATCH_COLS).in('id', ids) : { data: [] };
  const plan = retractPlan(m, (targets || []) as Match[]);
  for (const u of plan) await sb.from('matches').update(slotPatch(u)).eq('id', u.matchId).eq('status', 'upcoming');
  const { error } = await sb.from('matches').update({ status: 'live' }).eq('id', matchId);
  if (error) return { ok: false, error: error.message };
  await revalidateMatches(sb, [m, ...((targets || []) as Match[])], true);
  const fresh = (await loadState(sb, matchId))!;
  return { ok: true, ...fresh, msg: `試合を再開しました${plan.length ? `(次の試合から ${plan.length} 枠を外しました)` : ''}。` };
}

// ------------------------------------------------------------------ player stats

export interface StatInput {
  ign: string;
  side: 1 | 2;
  agent: string | null;
  rating: number | null;
  acs: number | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  kast: number | null;
  adr: number | null;
  hs_pct: number | null;
  first_kills: number | null;
  first_deaths: number | null;
}

const RANGE: [keyof StatInput, number, number][] = [
  ['rating', 0, 5], ['acs', 0, 1000], ['kills', 0, 200], ['deaths', 0, 200], ['assists', 0, 200], ['kast', 0, 100], ['adr', 0, 1000],
  ['hs_pct', 0, 100], ['first_kills', 0, 100], ['first_deaths', 0, 100],
];

/** Saves one map's scoreboard. Players are matched by IGN (case-insensitive; same team first) or created. replace = delete rows not in the paste. */
export async function saveStats(matchId: number, mapOrder: number, rows: StatInput[], replace: boolean): Promise<LiveResult<{ created: number; saved: number }>> {
  const sb = await ready();
  if (!sb) return NOT_READY;
  if (!Array.isArray(rows) || !rows.length || rows.length > 20) return { ok: false, error: '1〜20人分の行が必要です。' };
  const st = await loadState(sb, matchId);
  if (!st) return { ok: false, error: '試合が見つかりません。' };
  const map = st.maps.find((x) => x.map_order === mapOrder);
  if (!map) return { ok: false, error: `MAP ${mapOrder} がありません。先にスコア入力でマップを作ってください。` };
  const teamOf = (side: 1 | 2) => (side === 1 ? st.match.team1_slug : st.match.team2_slug);
  const seen = new Set<string>();
  for (const r of rows) {
    const ign = String(r.ign || '').replace(/\s+/g, ' ').trim();
    if (!ign || ign.length > 40) return { ok: false, error: 'IGN が空か長すぎる行があります。' };
    if (seen.has(ign.toLowerCase())) return { ok: false, error: `IGN が重複しています：${ign}` };
    seen.add(ign.toLowerCase());
    if (r.side !== 1 && r.side !== 2) return { ok: false, error: `${ign}：チームを選んでください。` };
    for (const [k, min, max] of RANGE) {
      const v = r[k];
      if (v != null && (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max)) return { ok: false, error: `${ign}：${k} が範囲外です。` };
    }
  }
  // resolve players
  // candidates: players of both teams + exact IGN matches anywhere (compared case-insensitively below)
  const igns = rows.map((r) => r.ign.replace(/\s+/g, ' ').trim());
  const teams = [st.match.team1_slug, st.match.team2_slug].filter((x): x is string => !!x);
  const [a, b] = await Promise.all([
    teams.length ? sb.from('players').select('id, ign, team_slug').in('team_slug', teams).limit(200) : Promise.resolve({ data: [], error: null }),
    sb.from('players').select('id, ign, team_slug').in('ign', igns).limit(200),
  ]);
  if (a.error || b.error) return { ok: false, error: (a.error || b.error)!.message };
  const pool = [...((a.data || []) as { id: number; ign: string; team_slug: string | null }[]), ...((b.data || []) as { id: number; ign: string; team_slug: string | null }[])];
  let created = 0;
  const out: Record<string, unknown>[] = [];
  for (const r of rows) {
    const ign = r.ign.replace(/\s+/g, ' ').trim();
    const team = teamOf(r.side);
    const same = pool.filter((p) => p.ign.toLowerCase() === ign.toLowerCase());
    let pid = (same.find((p) => team && p.team_slug === team) || same.find((p) => !p.team_slug) || (team ? null : same[0]))?.id;
    if (!pid) {
      const { data, error } = await sb.from('players').insert({ ign, team_slug: team }).select('id').single<{ id: number }>();
      if (error || !data) return { ok: false, error: `${ign} を選手として登録できませんでした：${error?.message || ''}` };
      pid = data.id;
      created++;
    }
    const k = r.kills ?? null;
    const d = r.deaths ?? null;
    out.push({
      match_map_id: map.id, player_id: pid, team_slug: team, agent: normAgent(r.agent ?? undefined), rating: r.rating, acs: r.acs == null ? null : Math.round(r.acs),
      kills: k, deaths: d, assists: r.assists, kd_diff: k != null && d != null ? k - d : null, kast: r.kast, adr: r.adr, hs_pct: r.hs_pct,
      first_kills: r.first_kills, first_deaths: r.first_deaths,
    });
  }
  const { error } = await sb.from('player_map_stats').upsert(out, { onConflict: 'match_map_id,player_id' });
  if (error) return { ok: false, error: error.message };
  const keep = out.map((x) => x.player_id as number);
  let removed: number[] = [];
  if (replace) {
    const { data: gone } = await sb.from('player_map_stats').delete().eq('match_map_id', map.id).not('player_id', 'in', `(${keep.join(',')})`).select('player_id');
    removed = ((gone || []) as { player_id: number }[]).map((x) => x.player_id);
  }
  await revalidateMatches(sb, [st.match]);
  for (const pid of new Set([...keep, ...removed])) revalidatePath(`/players/${pid}`);
  return { ok: true, created, saved: out.length, msg: `${out.length}人分を保存しました${created ? `(新しい選手 ${created}人を登録)` : ''}。` };
}
