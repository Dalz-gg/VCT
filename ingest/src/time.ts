/** Convert a wall-clock time in an IANA zone to a UTC ISO string (DST aware, no deps). */
export function zonedToUtcIso(
  y: number, mo: number, d: number, h: number, mi: number, s: number, timeZone: string,
): string {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const offset = tzOffsetMs(guess, timeZone);
  let ts = guess - offset;
  // Second pass handles the rare case where the offset differs at the corrected instant.
  const offset2 = tzOffsetMs(ts, timeZone);
  if (offset2 !== offset) ts = guess - offset2;
  return new Date(ts).toISOString();
}

function tzOffsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const g = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute"), g("second"));
  return asUtc - utcMs;
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export function monthIndex(name: string): number | undefined {
  return MONTHS[name.slice(0, 3).toLowerCase()];
}
