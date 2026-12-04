// Cloudflare Turnstile. Used automatically for anonymous comments when both keys are set.
export const turnstileSiteKey = () => (process.env.TURNSTILE_SITE_KEY || '').trim();
export const turnstileEnabled = () => !!(turnstileSiteKey() && (process.env.TURNSTILE_SECRET_KEY || '').trim());

export async function verifyTurnstile(token: unknown, ip: string): Promise<boolean> {
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  const body = new URLSearchParams({ secret: (process.env.TURNSTILE_SECRET_KEY || '').trim(), response: token });
  if (ip) body.set('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(8000),
    });
    const j = (await r.json()) as { success?: boolean };
    return j.success === true;
  } catch {
    return false;
  }
}
