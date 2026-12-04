import 'server-only';
// Comment posting pipeline (POST /api/news/<id>/comments). Order:
//   origin → honeypot → validation (length, links, NG words) → article is public → who (session / device)
//   → Turnstile (anonymous, when configured) or min. time on form → ip block → rate limit → parent check → insert.
// The insert uses the service-role client; ip_hash is written but never returned.
import { createAdminSupabase } from '../supabase/admin';
import { createPublicSupabase } from '../supabase/server';
import { clientIp, hashIp } from '../moderation/anon';
import { checkRate, lookbackSec, rateRules, retryMessage } from '../moderation/ratelimit';
import { turnstileEnabled, verifyTurnstile } from '../moderation/turnstile';
import { DEFAULT_ANON_NAME, validateComment } from '../moderation/validate';
import { anonKey, badOrigin, COMMENT_COLS, currentUserId, fail, json, missingTable, readJson, toPublic, type CommentRow } from './server';
import { NEWS_ID_RE } from './types';

/** Minimum time between opening the form and posting, when Turnstile is not configured (bots post instantly). */
export const MIN_FORM_MS = 3000;

export async function postComment(req: Request, newsId: string): Promise<Response> {
  if (badOrigin(req)) return fail('不正なリクエストです。', 403);
  const admin = createAdminSupabase();
  const pub = createPublicSupabase();
  if (!admin || !pub) return fail('コメントは準備中です。', 503);
  if (!NEWS_ID_RE.test(newsId)) return fail('記事が見つかりません。', 404);
  const input = await readJson(req);
  if (!input) return fail('送信内容を読み取れませんでした。');

  // honeypot: hidden field humans never fill
  if (typeof input.website === 'string' && input.website.trim()) return fail('投稿できませんでした。');

  const v = validateComment({ body: input.body, name: input.name, parentId: input.parentId });
  if (!v.ok) return fail(v.error, 400, { field: v.field });

  const { data: news } = await pub.from('news').select('id').eq('id', newsId).maybeSingle();
  if (!news) return fail('記事が見つかりません。', 404);

  const uid = await currentUserId(true);
  const ip = clientIp(req.headers);
  const salt = process.env.IP_HASH_SALT;
  const ipHash = await hashIp(ip, salt);
  if (!uid) {
    if (!salt) return fail('ログインなしのコメントは準備中です(Discordでログインすると投稿できます)。', 503);
    await anonKey(true); // make sure the device has a key (likes / グッド / reports use it)
    if (turnstileEnabled()) {
      if (!(await verifyTurnstile(input.turnstileToken, ip))) return fail('ボット確認に失敗しました。もう一度お試しください。', 400, { field: 'turnstile' });
    } else {
      const elapsed = Number(input.elapsedMs);
      if (!Number.isFinite(elapsed) || elapsed < MIN_FORM_MS) return fail('少し時間をおいてから送信してください。', 429, { retryAfterSec: 3 });
    }
  }

  // temporary IP blocks (supabase/migrations/0005_moderation.sql; ignored until it is applied)
  if (ipHash) {
    const { data: blocks, error } = await admin
      .from('comment_blocks')
      .select('expires_at')
      .eq('ip_hash', ipHash)
      .gt('expires_at', new Date().toISOString())
      .limit(1);
    if (error && !missingTable(error)) return fail('投稿できませんでした。', 500);
    if (blocks?.length) return fail('現在この接続元からはコメントできません。', 403);
  }

  // rate limit from the poster's recent comments (by profile, and by ip_hash)
  const rules = rateRules({ loggedIn: !!uid, turnstile: turnstileEnabled() });
  const since = new Date(Date.now() - lookbackSec(rules) * 1000).toISOString();
  const ors = [uid ? `profile_id.eq.${uid}` : null, ipHash ? `ip_hash.eq.${ipHash}` : null].filter(Boolean).join(',');
  if (ors) {
    const { data: recent, error } = await admin.from('comments').select('created_at').or(ors).gte('created_at', since).limit(100);
    if (error) return fail('投稿できませんでした。', 500);
    const r = checkRate((recent || []).map((x: { created_at: string }) => x.created_at), rules);
    if (!r.ok) return fail(retryMessage(r.retryAfterSec), 429, { retryAfterSec: r.retryAfterSec });
  }

  // replies are one level deep: a reply to a reply goes under its top-level comment
  let parentId = v.parentId;
  if (parentId) {
    const { data: parent } = await pub.from('comments').select('id, parent_id, news_id').eq('id', parentId).maybeSingle<{ id: string; parent_id: string | null; news_id: string }>();
    if (!parent || parent.news_id !== newsId) return fail('返信先のコメントが見つかりません。', 404);
    parentId = parent.parent_id || parent.id;
  }

  const { data: row, error } = await admin
    .from('comments')
    .insert({
      news_id: newsId,
      parent_id: parentId,
      profile_id: uid,
      anon_name: uid ? null : v.name || DEFAULT_ANON_NAME,
      body: v.body,
      ip_hash: ipHash,
    })
    .select('id')
    .single<{ id: string }>();
  if (error || !row) return fail('投稿できませんでした。時間をおいてもう一度お試しください。', 500);

  const { data: shown } = await admin.from('comments_public').select(COMMENT_COLS).eq('id', row.id).single<CommentRow>();
  return json({ ok: true, comment: shown ? toPublic(shown) : null }, 201);
}
