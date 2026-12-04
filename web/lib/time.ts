// Relative times in Japanese (comments). Pure.
export function relTime(iso: string | number | Date, now: number = Date.now()): string {
  const t = iso instanceof Date ? iso.getTime() : typeof iso === 'number' ? iso : Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 60) return 'たった今';
  if (s < 3600) return `${Math.floor(s / 60)}分前`;
  if (s < 86400) return `${Math.floor(s / 3600)}時間前`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}日前`;
  const d = new Date(t + 9 * 3600 * 1000); // JST
  const y = d.getUTCFullYear();
  const md = `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`;
  const nowY = new Date(now + 9 * 3600 * 1000).getUTCFullYear();
  return y === nowY ? md : `${y}年${md}`;
}

/** YYYY-MM-DD in JST of a timestamp. */
export function jstDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  return new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 10);
}
