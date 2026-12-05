// JST date / time formatting for the LIVE pages. Pure.
const DOW = ['日', '月', '火', '水', '木', '金', '土'];

const jst = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t + 9 * 3600e3) : null;
};

/** "2026-12-05" (JST) */
export const jstDay = (iso: string | null | undefined) => jst(iso)?.toISOString().slice(0, 10) ?? '';

/** "12月5日(土)" */
export function dayLabel(iso: string | null | undefined, withYear = false): string {
  const d = jst(iso);
  if (!d) return '日程未定';
  return `${withYear ? `${d.getUTCFullYear()}年` : ''}${d.getUTCMonth() + 1}月${d.getUTCDate()}日(${DOW[d.getUTCDay()]})`;
}

/** "16:00" */
export function hm(iso: string | null | undefined): string {
  const d = jst(iso);
  return d ? `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}` : '';
}

/** "12/5 16:00" / "12/5 時間未定" */
export function shortWhen(iso: string | null | undefined, tbd = false): string {
  const d = jst(iso);
  if (!d) return '日程未定';
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${tbd ? '時間未定' : hm(iso)}`;
}

/** "あと2時間15分" / "あと3日" / "まもなく" */
export function countdown(iso: string | null | undefined, now: number): string {
  if (!iso) return '';
  const s = Math.floor((Date.parse(iso) - now) / 1000);
  if (!Number.isFinite(s)) return '';
  if (s <= 0) return 'まもなく';
  if (s < 3600) return `あと${Math.max(1, Math.floor(s / 60))}分`;
  if (s < 86400) return `あと${Math.floor(s / 3600)}時間${Math.floor((s % 3600) / 60)}分`;
  return `あと${Math.floor(s / 86400)}日`;
}

/** "2026年11月22日〜12月12日" */
export function dateRange(a: string | null, b: string | null): string {
  const f = (s: string, y: boolean) => {
    const [yy, mm, dd] = s.split('-').map(Number);
    return `${y ? `${yy}年` : ''}${mm}月${dd}日`;
  };
  if (!a && !b) return '日程未定';
  if (a && b) return `${f(a, true)}〜${f(b, a.slice(0, 4) !== b.slice(0, 4))}`;
  return f((a || b)!, true);
}

/** datetime-local value (JST) ⇄ ISO. */
export function isoToJstInput(iso: string | null | undefined): string {
  const d = jst(iso);
  return d ? d.toISOString().slice(0, 16) : '';
}
export function jstInputToIso(v: string): string | null {
  const m = String(v || '').match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/);
  if (!m) return null;
  const t = Date.parse(`${m[1]}T${m[2] || '00:00'}:00+09:00`);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}
