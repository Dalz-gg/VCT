// Per-device key (httpOnly cookie) and salted IP hash. Pure / Web Crypto only (works in Node and Edge).

export const ANON_COOKIE = 'vf_anon';
export const ANON_COOKIE_MAX_AGE = 60 * 60 * 24 * 400; // ~13 months (browser max)

export const isValidAnonKey = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_-]{22,64}$/.test(s);

/** 32 random bytes, base64url (43 chars). Fits news_likes.anon_key (8..128). */
export function newAnonKey(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** sha256(ip + salt) as hex. Returns null when there is no IP or no salt (then nothing IP-based is stored). */
export async function hashIp(ip: string, salt: string | undefined): Promise<string | null> {
  if (!ip || !salt) return null;
  const data = new TextEncoder().encode(ip + salt);
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return [...d].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Client IP from proxy headers (Vercel sets x-forwarded-for / x-real-ip). */
export function clientIp(h: Headers): string {
  const xff = h.get('x-forwarded-for');
  const first = xff ? xff.split(',')[0].trim() : '';
  return first || (h.get('x-real-ip') || '').trim();
}
