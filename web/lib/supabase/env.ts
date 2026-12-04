// Supabase / feature env. Every feature checks these and falls back to 「準備中」 when they are missing,
// so `next build` passes with no env at all.
// NEXT_PUBLIC_* are inlined into the browser bundle at build time; the others are server-only.

export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
/** Publishable key (`sb_publishable_…`) or legacy anon JWT. Safe for the browser. */
export const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

/** URL + publishable key present: public reads, login. */
export const hasSupabase = () => !!(SUPABASE_URL && SUPABASE_ANON_KEY && /^https?:\/\//.test(SUPABASE_URL));

/** Secret key (`sb_secret_…` or legacy service_role JWT). Server only — never import from client code. */
export const serviceKey = () => (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

/** Writes through the server (comments, likes, admin) need the secret key too. */
export const hasSupabaseAdmin = () => hasSupabase() && !!serviceKey();

/** Public Storage URL of an object in the news-images bucket. */
export function storagePublicUrl(path: string, bucket = 'news-images'): string | null {
  if (!SUPABASE_URL || !path) return null;
  const clean = path.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  return `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${clean}`;
}

/**
 * Dev-only admin bypass for screenshots / local work without Discord.
 * Impossible in production: `next build` / `next start` / Vercel always run with NODE_ENV=production.
 */
export const devAdminBypass = () => process.env.NODE_ENV !== 'production' && process.env.DEV_ADMIN_BYPASS === '1';
