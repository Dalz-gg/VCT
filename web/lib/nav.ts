// Site map (header sub-nav, menu overlay, footer, tab bar). Ported from scripts/build.mjs MENU.
// items: [route, menu label, short sub-nav label, one-line description]
// series: true → 「02 / 05」 progress + prev/next pager (Japan).
// chapters: in-page chapters [id, label, description, EN] of the group's first page (Format).

export type NavItem = [href: string, label: string, short: string, desc: string];
export type Chapter = [id: string, label: string, desc: string, en: string];
export type SectionKey = 'home' | 'format' | 'live' | 'teams' | 'japan' | 'news' | 'community';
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
  ['season', 'シーズンマップ', '予選→地域大会→世界大会。押すと日程・出場・ポイント', 'Season'],
  ['points', 'ポイント', 'Championship Pointsのしくみと配点、Championsへの道', 'Points'],
  ['events', '大会の種類', 'Open・Kickoff・Cup・Masters・Champions', 'Events'],
  ['rules', 'ルール・用語', '出場ルート、支援金、用語集とFAQ', 'Rules'],
];

export const MENU: NavGroup[] = [
  { key: 'home', en: 'Home', jp: 'ホーム', href: '/', items: [['/', 'ホーム', 'ホーム', 'VCTってなに？ から最新ニュースまで']] },
  {
    key: 'format', en: 'Format', jp: '大会システム', href: '/format', chapters: FORMAT_CHAPTERS,
    items: [
      ['/format', '大会システム', '大会システム', '5つの章で、VCT 2027のしくみを1ページに'],
      ['/champions', '歴代チャンピオン', '歴代チャンピオン', '2021年からの世界大会 Champions の優勝チーム'],
    ],
  },
  {
    key: 'live', en: 'Live', jp: 'LIVE', href: '/live',
    items: [
      ['/live', 'LIVE・次の試合', 'LIVE', 'いま配信中の試合と、次の試合'],
      ['/live/schedule', '日程', '日程', 'これからの試合(日本時間)。日付と大会で絞り込み'],
      ['/live/results', '結果', '結果', '終わった試合のスコアとアーカイブ'],
      ['/live/tournaments', '大会・トーナメント表', '大会', '大会ごとのトーナメント表・日程・結果'],
    ],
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
      ['/japan', '日本の今', '日本の今', '日本勢の現在地、日本語での観戦、挑戦の条件'],
      ['/japan/history', '日本シーンの歴史', '歴史', '2020年から、日本のVALORANTの歩み'],
    ],
  },
  { key: 'news', en: 'News', jp: 'ニュース', href: '/news', items: [['/news', 'ニュース一覧', '一覧', '公式発表・移籍・大会のニュース']] },
  {
    key: 'community', en: 'Community', jp: 'コミュニティ', href: '/community',
    items: [
      ['/community', 'コミュニティランキング', 'ランキング', 'Discord サーバーのレベル・FP・試合予想の順位'],
      ['/recruit', 'ランク募集', '募集', 'Discord で募集中の VALORANT ランク。ログインすると参加して VC へ'],
      ['/me', 'マイページ', 'マイページ', '自分のプロフィールカード・デイリー報酬・レベルと、表示の設定'],
      ['/me/shop', 'ショップ', 'ショップ', 'FP で背景・フォント・称号・テーマカラーを買う(試着できます)'],
      ['/me/customize', '着せ替え', '着せ替え', '持っているアイテムでプロフィールカードを着せ替え、自己紹介を書く'],
      ['/me/achievements', '実績', '実績', 'カテゴリーごとの実績の解除状況と進み具合'],
      ['/me/data', 'マイデータ', 'データ', 'FP の履歴、30日間の活動グラフ、試合予想'],
      ['/me/blackjack', 'ブラックジャック', 'ゲーム', 'FP を賭けてディーラーと勝負(Discord の /blackjack と同じゲーム)'],
    ],
  },
];

export const HEAD_LINKS: [string, string, SectionKey][] = [
  ['/format', 'しくみ', 'format'],
  ['/live', '試合', 'live'],
  ['/teams', 'チーム', 'teams'],
  ['/japan', '日本', 'japan'],
  ['/news', 'ニュース', 'news'],
  ['/community', 'ランキング', 'community'],
];

// Mobile tab bar: 5 items max. 日本 moved to the menu / header (P3): LIVE is what people open during events,
// and the Japan qualifier pages are about tournaments, so they light up しくみ (TAB_OF).
export const TABS: [SectionKey, string, string][] = [
  ['home', '/', 'ホーム'],
  ['format', '/format', 'しくみ'],
  ['live', '/live', '試合'],
  ['teams', '/teams', 'チーム'],
  ['news', '/news', 'ニュース'],
];
export const TAB_OF: Partial<Record<SectionKey, SectionKey>> = { japan: 'format' };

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
  const chapters = g && g.chapters && idx >= 0 && g.items[idx][0] === g.href && !leaf ? g.chapters : null;
  return { g, here, idx, item: idx >= 0 && g ? g.items[idx] : null, leaf: leaf || '', chapters };
}
