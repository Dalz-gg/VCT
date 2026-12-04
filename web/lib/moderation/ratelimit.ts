// Posting rate limits, checked against the timestamps of recent comments by the same ip_hash / profile
// (the comments table is the store — no extra table, works on serverless).

export interface RateRule {
  windowSec: number;
  max: number;
}

/**
 * Logged-in (Discord) users: 1 / 20 s, 20 / hour.
 * Anonymous with Turnstile: 1 / 20 s, 10 / hour.
 * Anonymous without Turnstile (keys not set): stricter — 1 / 60 s, 5 / hour.
 */
export function rateRules({ loggedIn, turnstile }: { loggedIn: boolean; turnstile: boolean }): RateRule[] {
  if (loggedIn) return [{ windowSec: 20, max: 1 }, { windowSec: 3600, max: 20 }];
  if (turnstile) return [{ windowSec: 20, max: 1 }, { windowSec: 3600, max: 10 }];
  return [{ windowSec: 60, max: 1 }, { windowSec: 3600, max: 5 }];
}

/** How far back to load timestamps for these rules (seconds). */
export const lookbackSec = (rules: RateRule[]) => Math.max(0, ...rules.map((r) => r.windowSec));

export type RateResult = { ok: true } | { ok: false; retryAfterSec: number };

/** `times` = creation times of the poster's recent comments (any order). */
export function checkRate(times: (string | number | Date)[], rules: RateRule[], now: number = Date.now()): RateResult {
  const ts = times
    .map((t) => (t instanceof Date ? t.getTime() : typeof t === 'number' ? t : Date.parse(t)))
    .filter((t) => Number.isFinite(t) && t <= now + 5000)
    .sort((a, b) => b - a); // newest first
  let wait = 0;
  for (const r of rules) {
    const inWindow = ts.filter((t) => now - t < r.windowSec * 1000);
    if (inWindow.length >= r.max) {
      // the oldest post that still counts must leave the window
      const oldest = inWindow[r.max - 1];
      wait = Math.max(wait, Math.ceil((oldest + r.windowSec * 1000 - now) / 1000));
    }
  }
  return wait > 0 ? { ok: false, retryAfterSec: wait } : { ok: true };
}

export function retryMessage(sec: number): string {
  if (sec < 60) return `連続して投稿できません。${sec}秒ほど待ってからもう一度どうぞ。`;
  return `投稿が多すぎます。${Math.ceil(sec / 60)}分ほど待ってからもう一度どうぞ。`;
}
