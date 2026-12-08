// HOME helpers (pure): key dates of the season from data/japan.json + data/format.json, the next one,
// and the operator-provided home images (files in assets/img/home, credits for the 画像クレジット drawer).
import type { FactStatus, Format, Japan, Source } from './types';

export interface KeyDate {
  id: string;
  /** 「日本予選 Finals」 */
  label: string;
  /** EN kicker 「Japan Qualifier」 */
  en: string;
  /** 「シアターGロッソ」「Bangkok」 */
  place: string;
  /** JST, YYYY-MM-DD */
  start: string;
  end: string;
  /** first match time (ISO) when the data says it, else the start date 00:00 JST */
  startIso: string;
  status: FactStatus;
  kind: 'japan' | 'lan' | 'intl';
  href: string;
  sources?: Source[];
}

const PLACE_JP: Record<string, string> = {
  Bangkok: 'バンコク', Seoul: 'ソウル', Manila: 'マニラ', Valencia: 'バレンシア', Tokyo: '東京', Austin: 'オースティン',
};
const EVENT_LABEL: Record<string, { label: string; en: string }> = {
  Kickoff: { label: 'Pacific Kickoff', en: 'VCT Pacific' },
  'Cup 1': { label: 'Pacific Cup 1', en: 'VCT Pacific' },
  'Cup 2': { label: 'Pacific Cup 2', en: 'VCT Pacific' },
  Masters: { label: 'Masters', en: 'International' },
  Champions: { label: 'Champions', en: 'International' },
};

const p2 = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${p2(m)}-${p2(d)}`;
const jstIso = (day: string, hh = 0) => new Date(Date.parse(`${day}T${p2(hh)}:00:00+09:00`)).toISOString();

/** 「2026年12月11日(金)〜12日(土)」→ [2026-12-11, 2026-12-12] */
export function parseJpRange(s: string): [string, string] | null {
  const m = String(s || '').match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const start = ymd(y, mo, Number(m[3]));
  const rest = String(s).slice((m.index || 0) + m[0].length);
  const e = rest.match(/^[^〜~]*[〜~]\s*(?:(\d{4})年)?(?:(\d{1,2})月)?(\d{1,2})日/);
  if (!e) return [start, start];
  const ey = e[1] ? Number(e[1]) : y;
  const em = e[2] ? Number(e[2]) : mo;
  return [start, ymd(ey + (!e[1] && em < mo ? 1 : 0), em, Number(e[3]))];
}

/** 「1/11〜1/31」 (season year) → [2027-01-11, 2027-01-31] */
export function parseSlashRange(s: string, year: number): [string, string] | null {
  const m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\s*(?:[〜~]\s*(\d{1,2})\/(\d{1,2}))?/);
  if (!m) return null;
  const start = ymd(year, Number(m[1]), Number(m[2]));
  return [start, m[3] ? ymd(year, Number(m[3]), Number(m[4])) : start];
}

/** 「12月11日13時から」 → 13 (first time on the start day) */
function startHour(text: string, start: string): number {
  const [, mo, d] = start.split('-').map(Number);
  const m = String(text || '').match(new RegExp(`${mo}月${d}日(\\d{1,2})時から`));
  return m ? Number(m[1]) : 0;
}

const FALLBACK: KeyDate[] = [
  { id: 'jp-finals', label: '日本予選 Finals', en: 'Japan Qualifier', place: 'シアターGロッソ', start: '2026-12-11', end: '2026-12-12', startIso: jstIso('2026-12-11', 13), status: 'confirmed', kind: 'japan', href: '/japan' },
  { id: 'kickoff', label: 'Pacific Kickoff', en: 'VCT Pacific', place: 'バンコク', start: '2027-01-11', end: '2027-01-31', startIso: jstIso('2027-01-11'), status: 'reported', kind: 'lan', href: '/format#season' },
  { id: 'masters-1', label: 'Masters', en: 'International', place: 'ソウル', start: '2027-02-20', end: '2027-03-07', startIso: jstIso('2027-02-20'), status: 'unverified', kind: 'intl', href: '/format#season' },
];

/** The season's key dates in order: 日本予選 Finals, then Kickoff / Masters / Cup / Champions from format.json. */
export function keyDates(japan: Japan | null | undefined, fmt: Format | null | undefined, season = 2027): KeyDate[] {
  const out: KeyDate[] = [];
  const fin = (japan?.path || []).find((s) => /Finals/i.test(s.step || ''));
  const fr = fin ? parseJpRange(fin.dates || '') : null;
  if (fin && fr) {
    out.push({
      id: 'jp-finals', label: '日本予選 Finals', en: 'Japan Qualifier',
      place: /シアターGロッソ/.test(fin.text || '') ? 'シアターGロッソ' : '東京',
      start: fr[0], end: fr[1], startIso: jstIso(fr[0], startHour(fin.text || '', fr[0])),
      status: (fin.status as FactStatus) || 'confirmed', kind: 'japan', href: '/japan', sources: fin.sources,
    });
  }
  let masters = 0;
  for (const c of fmt?.cycles || []) {
    for (const st of c.steps || []) {
      if (st.kind === 'online') continue;
      const r = parseSlashRange(st.dates, season);
      if (!r) continue;
      const base = EVENT_LABEL[st.event] || { label: st.event, en: st.kind === 'intl' ? 'International' : 'VCT Pacific' };
      const id = st.event === 'Masters' ? `masters-${++masters}` : st.event.toLowerCase().replace(/\s+/g, '-');
      out.push({
        id, label: base.label, en: base.en, place: PLACE_JP[st.city] || st.city,
        start: r[0], end: r[1], startIso: jstIso(r[0]),
        status: (st.status as FactStatus) || 'confirmed', kind: st.kind === 'intl' ? 'intl' : 'lan', href: '/format#season',
        sources: fmt?.date_sources,
      });
    }
  }
  const list = out.length > 1 ? out : FALLBACK;
  return list.sort((a, b) => a.start.localeCompare(b.start));
}

/** JST day of a timestamp, YYYY-MM-DD */
export const jstToday = (now: number) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);

/** First key date that has not ended yet (JST). */
export const nextKeyDate = (list: KeyDate[], now: number) => list.find((k) => k.end >= jstToday(now)) || null;

/** 「12.11–12」「1.11–31」「2.20–3.7」 */
export function shortRange(k: Pick<KeyDate, 'start' | 'end'>): string {
  const [, m1, d1] = k.start.split('-').map(Number);
  const [, m2, d2] = k.end.split('-').map(Number);
  if (k.start === k.end) return `${m1}.${d1}`;
  return m1 === m2 ? `${m1}.${d1}–${d2}` : `${m1}.${d1}–${m2}.${d2}`;
}

// ---------------------------------------------------------------- operator-provided images (assets/img/home)
export interface HomeImage {
  src: string;
  /** srcset widths available as <name>-<w>.webp */
  srcSet?: string;
  w: number;
  h: number;
  alt: string;
  credit: string;
  portrait?: { src: string; w: number; h: number };
}

/** Japan images supplied by the operator: the VCT27 JAPAN key visual and 9 moments (cut out of one collage). */
export const JAPAN_IMG = {
  kv: {
    src: '/assets/img/japan/vct27-japan-kv-1200.webp',
    srcSet: '/assets/img/japan/vct27-japan-kv-800.webp 800w, /assets/img/japan/vct27-japan-kv-1200.webp 1200w',
    w: 1200, h: 675,
    alt: 'VCT27 JAPAN のキービジュアル「反撃開始」(yatsuka・SugarZ3ro・Dep・Meiy・Misaya・Caedye)',
    credit: 'VCT27 JAPAN キービジュアル「反撃開始」 — Riot Games(運営提供)',
  },
  /** 1-9 = the collage left→right, top→bottom (5 = the Champions trophy) */
  moments: [
    { n: 1, alt: 'ステージで喜ぶ日本のチーム' },
    { n: 2, alt: 'ハートを作る日本の選手たち' },
    { n: 3, alt: '抱き合って勝利を喜ぶ ZETA DIVISION' },
    { n: 4, alt: 'ステージ上の日本の選手たち' },
    { n: 5, alt: 'Champions のトロフィー' },
    { n: 6, alt: 'ガッツポーズをする ZETA DIVISION の選手' },
    { n: 7, alt: '緑の光に包まれたアリーナ' },
    { n: 8, alt: '大きなスクリーンと満員の観客' },
    { n: 9, alt: '観客席から見た選手のブース' },
  ].map((m) => ({ ...m, src: `/assets/img/japan/moment-${m.n}.webp`, w: 198, h: 159 })),
  momentsCredit: '日本の選手・会場の写真(9枚を切り出して使用) — 写真：Riot Games ほか(運営提供)',
};

export const HOME_IMG = {
  /** default top image (replaceable from /admin/site) */
  trophy: {
    src: '/assets/img/home/trophy-1280.webp',
    srcSet: '/assets/img/home/trophy-960.webp 960w, /assets/img/home/trophy-1280.webp 1280w, /assets/img/home/trophy-1600.webp 1600w',
    w: 1600, h: 900,
    portrait: { src: '/assets/img/home/trophy-portrait-675.webp', w: 675, h: 900 },
    alt: 'VALORANT Champions のトロフィー',
    credit: 'VALORANT Champions のトロフィー — 写真：Riot Games(運営提供)',
  },
  mastersLift: {
    src: '/assets/img/home/masters-trophy-lift-678.webp',
    w: 678, h: 452,
    alt: 'Masters のトロフィーを掲げる選手たち',
    credit: 'Masters のトロフィーを掲げる選手たち — 写真：Riot Games(運営提供)',
  },
  loudTrophy: {
    src: '/assets/img/home/loud-trophy-968.webp',
    srcSet: '/assets/img/home/loud-trophy-640.webp 640w, /assets/img/home/loud-trophy-968.webp 968w',
    w: 968, h: 544,
    alt: 'Champions のトロフィーを掲げる LOUD の選手たち',
    credit: 'Champions Shanghai 2026 でトロフィーを掲げる LOUD — 写真：Riot Games(運営提供)',
  },
  zetaHuddle: {
    src: '/assets/img/home/zeta-huddle-800.webp',
    w: 800, h: 545,
    alt: 'ステージ上で円陣を組む ZETA DIVISION',
    credit: 'ステージで円陣を組む ZETA DIVISION — 写真：Riot Games(運営提供)',
  },
  zetaTeam: {
    src: '/assets/img/home/zeta-team-1280.webp',
    srcSet: '/assets/img/home/zeta-team-640.webp 640w, /assets/img/home/zeta-team-1280.webp 1280w',
    w: 1280, h: 844,
    alt: 'ガッツポーズをする ZETA DIVISION の選手とスタッフ',
    credit: 'ZETA DIVISION の集合写真 — 写真：ファミ通.com(運営提供)',
  },
  championsLogo: {
    src: '/assets/img/home/champions-logo.png',
    w: 560, h: 413,
    alt: 'VALORANT Champions',
    credit: 'VALORANT Champions のロゴ — Riot Games(運営提供)',
  },
  vMark: {
    src: '/assets/img/home/v-mark.png',
    w: 160, h: 133,
    alt: '',
    credit: 'VALORANT のロゴマーク(装飾として使用) — Riot Games(運営提供)',
  },
} satisfies Record<string, HomeImage>;
