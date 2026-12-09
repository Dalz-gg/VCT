// Past VALORANT Champions winners (the year-end world championship), newest first.
// Results, dates, venues, prize money and rosters checked against the VLR.gg event pages (2026-12-09).
// Photos: provided by the site owner (Riot Games photos), assets/img/champions/<year>-<team>-<width>.webp.
import type { ImageCredit } from './types';

export type Region = 'Americas' | 'EMEA' | 'Pacific' | 'China';
export const REGION_JA: Record<Region, string> = { Americas: 'アメリカス', EMEA: 'EMEA', Pacific: 'Pacific', China: '中国' };

export interface ChampionYear {
  year: number;
  /** 開催地 (city, country) */
  place: string;
  /** venue note shown under the place, if any */
  venue?: string;
  /** month range, e.g. 「8〜9月」 */
  when: string;
  team: string;
  /** team page slug on this site, if there is one */
  slug?: string;
  country: string;
  region: Region;
  runnerUp: string;
  runnerUpRegion: Region;
  score: [number, number];
  roster: string[];
  prizePool: string;
  winnerPrize: string;
  vlr: string;
  img: { file: string; widths: number[]; alt: string };
}

const img = (key: string, widths: number[], alt: string) => ({ file: `assets/img/champions/${key}`, widths, alt });

export const CHAMPIONS: ChampionYear[] = [
  {
    year: 2026, place: '上海(中国)', when: '9〜10月', team: 'LOUD', country: 'ブラジル', region: 'Americas',
    runnerUp: 'Team Vitality', runnerUpRegion: 'EMEA', score: [3, 1], roster: ['Darker', 'DaviH', 'lukxo', 'erde', 'tkzin'],
    prizePool: '$2,250,000', winnerPrize: '$1,000,000', vlr: 'https://www.vlr.gg/event/2766/valorant-champions-2026',
    img: img('2026-loud', [640, 1024], 'トロフィーを掲げる LOUD の選手たち(Champions 2026)'),
  },
  {
    year: 2025, place: 'パリ(フランス)', venue: 'Accor Arena', when: '9〜10月', team: 'NRG', country: 'アメリカ', region: 'Americas',
    runnerUp: 'FNATIC', runnerUpRegion: 'EMEA', score: [3, 2], roster: ['brawk', 's0m', 'mada', 'skuba', 'Ethan'],
    prizePool: '$2,250,000', winnerPrize: '$1,000,000', vlr: 'https://www.vlr.gg/event/2283/valorant-champions-2025',
    img: img('2025-nrg', [640, 1280], 'トロフィーを掲げる NRG の選手たち(Champions 2025)'),
  },
  {
    year: 2024, place: '韓国', venue: '決勝：仁川 INSPIRE Arena', when: '8月', team: 'EDward Gaming', slug: undefined, country: '中国', region: 'China',
    runnerUp: 'Team Heretics', runnerUpRegion: 'EMEA', score: [3, 2], roster: ['ZmjjKK', 'nobody', 'Smoggy', 'CHICHOO', 'S1Mon'],
    prizePool: '$2,250,000', winnerPrize: '$1,000,000', vlr: 'https://www.vlr.gg/event/2097/valorant-champions-2024',
    img: img('2024-edg', [640, 1280], 'トロフィーを囲む EDward Gaming の選手たち(Champions 2024)'),
  },
  {
    year: 2023, place: 'ロサンゼルス(アメリカ)', when: '8月', team: 'Evil Geniuses', country: 'アメリカ', region: 'Americas',
    runnerUp: 'Paper Rex', runnerUpRegion: 'Pacific', score: [3, 1], roster: ['Boostio', 'C0M', 'jawgemo', 'Ethan', 'Demon1'],
    prizePool: '$2,250,000', winnerPrize: '$1,000,000', vlr: 'https://www.vlr.gg/event/1657/valorant-champions-2023',
    img: img('2023-eg', [640, 678], 'トロフィーを掲げる Evil Geniuses の選手たち(Champions 2023)'),
  },
  {
    year: 2022, place: 'イスタンブール(トルコ)', when: '8〜9月', team: 'LOUD', country: 'ブラジル', region: 'Americas',
    runnerUp: 'OpTic Gaming', runnerUpRegion: 'Americas', score: [3, 1], roster: ['aspas', 'Less', 'Sacy', 'pANcada', 'saadhak'],
    prizePool: '$1,000,000', winnerPrize: '$300,000', vlr: 'https://www.vlr.gg/event/1015/valorant-champions-2022',
    img: img('2022-loud', [640, 1280], 'トロフィーを持つ LOUD の選手たち(Champions 2022)'),
  },
  {
    year: 2021, place: 'ベルリン(ドイツ)', when: '12月', team: 'Acend', country: 'ヨーロッパ', region: 'EMEA',
    runnerUp: 'Gambit Esports', runnerUpRegion: 'EMEA', score: [3, 2], roster: ['cNed', 'starxo', 'Kiles', 'BONECOLD', 'zeek'],
    prizePool: '$1,000,000', winnerPrize: '$350,000', vlr: 'https://www.vlr.gg/event/449/valorant-champions-2021',
    img: img('2021-acend', [640, 1280], 'トロフィーを持つ Acend の選手たち(Champions 2021)'),
  },
];

/** credit entry for the drawer (owner-provided photo) */
export const championCredit = (c: ChampionYear): ImageCredit => ({
  title: `Champions ${c.year} 優勝 ${c.team}`,
  author: 'Riot Games',
  provided_by_owner: true,
});

/** titles per region, in a fixed order */
export function titlesByRegion(list = CHAMPIONS): { region: Region; n: number; years: number[] }[] {
  return (['Americas', 'EMEA', 'China', 'Pacific'] as Region[]).map((region) => {
    const ys = list.filter((c) => c.region === region).map((c) => c.year).sort();
    return { region, n: ys.length, years: ys };
  });
}
