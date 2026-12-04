// Site map (header sub-nav, menu overlay, footer, tab bar). Ported from scripts/build.mjs MENU.
// items: [route, menu label, short sub-nav label, one-line description]
// series: true → 「02 / 05」 progress + prev/next pager (Japan).
// chapters: one page with in-page chapters [id, label, description, EN] (Format).

export type NavItem = [href: string, label: string, short: string, desc: string];
export type Chapter = [id: string, label: string, desc: string, en: string];
export type SectionKey = 'home' | 'format' | 'teams' | 'japan' | 'news';
export interface NavGroup {
  key: SectionKey;
  en: string;
  jp: string;
  href: string;
  items: NavItem[];
  series?: boolean;
  chapters?: Chapter[];
}

export const FORMAT_CHAPTERS: Chapter[] = [
  ['overview', '概要', '2027年に変わること、2026年との違い', 'Overview'],
  ['season', '1年の流れ', '予選→地域大会→世界大会を3回、Pacificの開催地', 'Season'],
  ['events', '大会の種類', 'Open・Kickoff・Cup・Masters・Champions', 'Events'],
  ['rules', 'ルールと支援金', '2つの出場ルートと、チームへの支援金', 'Rules'],
  ['glossary', '用語集・FAQ', 'わからない言葉と、よくある質問', 'Glossary'],
];

export const MENU: NavGroup[] = [
  { key: 'home', en: 'Home', jp: 'ホーム', href: '/', items: [['/', 'ホーム', 'ホーム', 'VCTってなに？ から最新ニュースまで']] },
  {
    key: 'format', en: 'Format', jp: '大会システム', href: '/format', chapters: FORMAT_CHAPTERS,
    items: [['/format', '大会システム', '大会システム', '5つの章で、VCT 2027のしくみを1ページに']],
  },
  {
    key: 'teams', en: 'Teams', jp: 'チーム', href: '/teams',
    items: [
      ['/teams', 'チームトップ', 'トップ', 'Pacific と日本、2つの入口'],
      ['/teams/pacific', 'Pacific パートナー', 'Pacific', 'Pacific リーグで戦う8チーム'],
      ['/teams/japan', '日本チーム', '日本チーム', '日本のチームと2027年のロスター'],
    ],
  },
  {
    key: 'japan', en: 'Japan', jp: '日本', href: '/japan', series: true,
    items: [
      ['/japan', '日本予選', '日本予選', 'Kickoff までの道、日程、招待チーム'],
      ['/japan/history', '日本シーンの歴史', '歴史', '2020年から、日本のVALORANTの歩み'],
    ],
  },
  { key: 'news', en: 'News', jp: 'ニュース', href: '/news', items: [['/news', 'ニュース一覧', '一覧', '公式発表・移籍・大会のニュース']] },
];

export const HEAD_LINKS: [string, string, SectionKey][] = [
  ['/format', '大会', 'format'],
  ['/teams', 'チーム', 'teams'],
  ['/japan', '日本', 'japan'],
  ['/news', 'ニュース', 'news'],
];

export const TABS: [SectionKey, string, string][] = [
  ['home', '/', 'ホーム'],
  ['format', '/format', '大会'],
  ['teams', '/teams', 'チーム'],
  ['japan', '/japan', '日本'],
  ['news', '/news', 'ニュース'],
];

export interface NavState {
  g: NavGroup | null;
  here: string;
  idx: number;
  item: NavItem | null;
  leaf: string;
  chapters: Chapter[] | null;
}

/** Where we are: section, list page (parent) for detail pages, and the leaf label (team / article name). */
export function navState(path: string, current: SectionKey, parent: string | null, leaf: string): NavState {
  const g = MENU.find((x) => x.key === current) || null;
  const here = parent || path;
  const idx = g ? g.items.findIndex(([h]) => h === here) : -1;
  const chapters = g && g.chapters && idx >= 0 && !leaf ? g.chapters : null;
  return { g, here, idx, item: idx >= 0 && g ? g.items[idx] : null, leaf: leaf || '', chapters };
}
