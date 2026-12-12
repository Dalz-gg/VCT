import 'server-only';
// Helpers for the engagement Route Handlers (likes, comments, goods, reports).
import { cookies } from 'next/headers';
import { ANON_COOKIE, ANON_COOKIE_MAX_AGE, isValidAnonKey, newAnonKey } from '../moderation/anon';
import { DEFAULT_ANON_NAME } from '../moderation/validate';
import { createServerSupabase } from '../supabase/server';
import type { PublicComment } from './types';

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
export const fail = (error: string, status = 400, extra: Record<string, unknown> = {}) => json({ ok: false, error, ...extra }, status);

/** Rejects cross-site writes: JSON body + same-origin Origin header (when the browser sends one). */
export function badOrigin(req: Request): boolean {
  if (!(req.headers.get('content-type') || '').includes('application/json')) return true;
  const origin = req.headers.get('origin');
  if (!origin) return false;
  try {
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

export async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const t = await req.text();
    if (t.length > 20000) return null;
    const j = JSON.parse(t);
    return j && typeof j === 'object' && !Array.isArray(j) ? j : null;
  } catch {
    return null;
  }
}

/** The device key cookie (httpOnly). Creates one when `create` is set. */
export async function anonKey(create: boolean): Promise<string | null> {
  const store = await cookies();
  const cur = store.get(ANON_COOKIE)?.value;
  if (isValidAnonKey(cur)) return cur;
  if (!create) return null;
  const k = newAnonKey();
  store.set(ANON_COOKIE, k, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: ANON_COOKIE_MAX_AGE,
  });
  return k;
}

/** Logged-in user id. `strict` asks the Auth server (writes); otherwise the verified JWT claims are enough. */
export async function currentUserId(strict: boolean): Promise<string | null> {
  const sb = await createServerSupabase();
  if (!sb) return null;
  try {
    if (strict) return (await sb.auth.getUser()).data.user?.id ?? null;
    const { data } = await sb.auth.getClaims();
    const sub = data?.claims?.sub;
    return typeof sub === 'string' ? sub : null;
  } catch {
    return null;
  }
}

export type CommentRow = {
  id: string;
  parent_id: string | null;
  profile_id: string | null;
  anon_name: string | null;
  body: string;
  good_count: number;
  created_at: string;
  author_name?: string | null;
  author_avatar_url?: string | null;
};

export const COMMENT_COLS = 'id, parent_id, profile_id, anon_name, body, good_count, created_at, author_name, author_avatar_url';

export function toPublic(r: CommentRow): PublicComment {
  const member = !!r.profile_id;
  return {
    id: r.id,
    parent_id: r.parent_id,
    member,
    profile: member ? r.profile_id : null,
    name: (member ? r.author_name : r.anon_name) || (member ? 'Discord ユーザー' : DEFAULT_ANON_NAME),
    avatar: member && r.author_avatar_url && /^https:\/\//.test(r.author_avatar_url) ? r.author_avatar_url : null,
    body: r.body,
    good: r.good_count || 0,
    created_at: r.created_at,
  };
}

/** PostgREST / Postgres "table does not exist" (e.g. 0005 not applied yet). */
export const missingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|Could not find the table/i.test(e.message || ''));
