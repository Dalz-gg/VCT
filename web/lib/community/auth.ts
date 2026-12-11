// Bearer-token check for the bot's sync endpoint. Pure (node:crypto only): unit-tested.
import { createHash, timingSafeEqual } from 'node:crypto';

/** Minimum secret length: a short secret is treated as "not configured". */
export const MIN_SECRET_LENGTH = 16;

/** The configured secret, or null when unset / too short (the endpoint then answers 503 and writes nothing). */
export function syncSecret(raw: string | undefined): string | null {
  const s = (raw || '').trim();
  return s.length >= MIN_SECRET_LENGTH ? s : null;
}

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest();

/**
 * `Authorization: Bearer <secret>` in constant time. Both sides are hashed first so the comparison takes the same
 * time whatever the length of the header.
 */
export function bearerMatches(header: string | null | undefined, secret: string): boolean {
  if (!secret) return false;
  const m = /^Bearer\s+(.+)$/i.exec((header || '').trim());
  const got = m ? m[1].trim() : '';
  const ok = timingSafeEqual(digest(got), digest(secret));
  return ok && got.length > 0;
}
