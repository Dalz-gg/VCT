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
