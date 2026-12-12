// Browser: who is viewing, from GET /api/me (the pages themselves are static). One request per page load,
// shared by the header account button and the home page's マイページ card.
export type Me = { configured: boolean; user: { name: string; avatar: string | null; isAdmin: boolean; dev?: boolean } | null };

const NONE: Me = { configured: false, user: null };
let pending: Promise<Me> | null = null;
let at = 0;

export function fetchMe(): Promise<Me> {
  // reuse for a few seconds (both components mount together); later mounts ask again
  if (!pending || Date.now() - at > 5000) {
    at = Date.now();
    pending = fetch('/api/me', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<Me>) : NONE))
      .catch(() => NONE);
  }
  return pending;
}
