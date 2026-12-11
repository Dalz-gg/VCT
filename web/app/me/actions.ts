'use server';
// /me: save 推しチーム (profiles.fav_team_slug) with the user's own session — RLS lets users update their row.
import { revalidatePath } from 'next/cache';
import { getTeams } from '@/lib/data';
import { createServerSupabase } from '@/lib/supabase/server';

export type FavState = { ok: boolean; msg: string } | null;

export async function saveFavTeam(_prev: FavState, form: FormData): Promise<FavState> {
  const sb = await createServerSupabase();
  if (!sb) return { ok: false, msg: '準備中です。' };
  const { data } = await sb.auth.getUser();
  if (!data.user) return { ok: false, msg: 'ログインしてください。' };
  const raw = String(form.get('team') || '');
  const slug = raw ? raw.toLowerCase() : null;
  if (slug && !(await getTeams()).some((t) => t.slug === slug)) return { ok: false, msg: 'チームが見つかりません。' };
  const { error } = await sb.from('profiles').update({ fav_team_slug: slug }).eq('id', data.user.id);
  if (error) return { ok: false, msg: '保存できませんでした。' };
  revalidatePath('/me');
  return { ok: true, msg: slug ? '推しチームを保存しました。' : '推しチームを外しました。' };
}

export type VisState = { ok: boolean; msg: string; on: boolean } | null;

/** 「ランキングに表示する」 (profiles.show_in_ranking, 0009). Own row only (RLS). */
export async function saveRankingVisibility(prev: VisState, form: FormData): Promise<VisState> {
  const want = form.get('show') === '1';
  const keep = prev?.on ?? !want;
  const sb = await createServerSupabase();
  if (!sb) return { ok: false, msg: '準備中です。', on: keep };
  const { data } = await sb.auth.getUser();
  if (!data.user) return { ok: false, msg: 'ログインしてください。', on: keep };
  const { error } = await sb.from('profiles').update({ show_in_ranking: want }).eq('id', data.user.id);
  if (error) {
    const missing = /show_in_ranking|schema cache|does not exist/i.test(error.message || '');
    return { ok: false, msg: missing ? 'この設定は準備中です。' : '保存できませんでした。', on: keep };
  }
  revalidatePath('/me');
  revalidatePath('/community');
  return { ok: true, msg: want ? 'ランキングに表示します。' : 'ランキングに表示しないようにしました。', on: want };
}
