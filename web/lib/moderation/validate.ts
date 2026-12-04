// Comment / report input validation (pure; used by the Route Handlers and unit-tested in tests/).
import { findNgWord, ngWordList } from './ngwords.ts';

export const LIMITS = { bodyMax: 1000, nameMax: 20, linksMax: 3, reportTextMax: 200 } as const;
export const DEFAULT_ANON_NAME = '名無しのファン';

export const REPORT_REASONS = {
  spam: 'スパム・宣伝',
  abuse: '誹謗中傷・攻撃的',
  offtopic: '記事と関係ない・荒らし',
  privacy: '個人情報',
  other: 'その他',
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === 'string' && UUID_RE.test(s);

/** Trim, unify newlines, drop control / zero-width characters, max 2 blank lines in a row. */
export function normalizeText(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F​-‏‪-‮⁠-⁤﻿]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Number of links (http(s)://…, www.…, or bare domain/path like example.com/abc). */
export function countLinks(s: string): number {
  const t = s.normalize('NFKC');
  const urls = t.match(/\b(?:https?:\/\/|www\.)[^\s]+/gi) || [];
  const rest = t.replace(/\b(?:https?:\/\/|www\.)[^\s]+/gi, ' ');
  const bare = rest.match(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|jp|io|gg|me|tv|xyz|co|info|biz|ly|to|app|dev|link|site|top|shop)\b(?:\/[^\s]*)?/gi) || [];
  return urls.length + bare.length;
}

export const charLen = (s: string) => [...s].length;

export type CommentInput = { body?: unknown; name?: unknown; parentId?: unknown };
export type CommentOk = { ok: true; body: string; name: string | null; parentId: string | null };
export type Fail = { ok: false; error: string; field?: string };

export function validateComment(input: CommentInput, ngWords: string[] = ngWordList()): CommentOk | Fail {
  const body = normalizeText(typeof input.body === 'string' ? input.body : '');
  if (!body) return { ok: false, field: 'body', error: 'コメントを入力してください。' };
  if (charLen(body) > LIMITS.bodyMax) return { ok: false, field: 'body', error: `コメントは${LIMITS.bodyMax}文字までです。` };
  if (countLinks(body) > LIMITS.linksMax) return { ok: false, field: 'body', error: `リンクは${LIMITS.linksMax}個までです。` };

  let name: string | null = null;
  if (input.name != null && input.name !== '') {
    if (typeof input.name !== 'string') return { ok: false, field: 'name', error: '名前が正しくありません。' };
    name = normalizeText(input.name).replace(/\n/g, ' ');
    if (charLen(name) > LIMITS.nameMax) return { ok: false, field: 'name', error: `名前は${LIMITS.nameMax}文字までです。` };
    if (countLinks(name) > 0) return { ok: false, field: 'name', error: '名前にリンクは使えません。' };
    if (!name) name = null;
  }

  const ng = findNgWord(`${name || ''}\n${body}`, ngWords);
  if (ng) return { ok: false, field: 'body', error: '使えない言葉が含まれています。表現を変えてください。' };

  let parentId: string | null = null;
  if (input.parentId != null && input.parentId !== '') {
    if (!isUuid(input.parentId)) return { ok: false, error: '返信先が正しくありません。' };
    parentId = input.parentId.toLowerCase();
  }
  return { ok: true, body, name, parentId };
}

export type ReportOk = { ok: true; reason: string };
export function validateReport(input: { reason?: unknown; text?: unknown }): ReportOk | Fail {
  const key = typeof input.reason === 'string' ? input.reason : '';
  if (!(key in REPORT_REASONS)) return { ok: false, field: 'reason', error: '理由を選んでください。' };
  const text = typeof input.text === 'string' ? normalizeText(input.text).replace(/\n+/g, ' ') : '';
  if (charLen(text) > LIMITS.reportTextMax) return { ok: false, field: 'text', error: `補足は${LIMITS.reportTextMax}文字までです。` };
  // stored as "<key>: <label> — <text>" (reports.reason ≤ 500)
  const label = REPORT_REASONS[key as ReportReason];
  return { ok: true, reason: text ? `${key}: ${label} — ${text}` : `${key}: ${label}` };
}
