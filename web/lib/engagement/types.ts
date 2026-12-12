// Shapes shared by the engagement API (app/api/…) and the client component (NewsEngagement).
export interface PublicComment {
  id: string;
  parent_id: string | null;
  /** true when written by a logged-in (Discord) user */
  member: boolean;
  /** the author's VCT FAN profile id (member comments only) → public profile /u/[id] (shows 「非公開」 unless the
   *  author keeps 「ランキングに表示する」 on) */
  profile?: string | null;
  name: string;
  avatar: string | null;
  body: string;
  good: number;
  created_at: string;
}

export interface EngagementData {
  /** false → 「準備中」 */
  configured: boolean;
  /** posting / likes need the server secret key too */
  canWrite: boolean;
  likeCount: number;
  liked: boolean;
  comments: PublicComment[];
  myGoods: string[];
  me: { name: string; avatar: string | null } | null;
  turnstileSiteKey: string | null;
  /** dev fixture data (never in production) */
  fixture?: boolean;
}

/** news.id = <YYYY-MM-DD>-<slug> */
export const NEWS_ID_RE = /^\d{4}-\d{2}-\d{2}-[a-z0-9][a-z0-9-]*$/;

/** /api/news/counts — per-article like (l) and visible comment (c) counts for the list cards. */
export interface NewsCounts {
  configured: boolean;
  counts: Record<string, { l: number; c: number }>;
}
