// Map / agent images for the match result: assets/img/maps/<key>.<ext> and assets/img/agents/<key>.<ext>
// (key = lower-case letters/digits: sunset, kayo). Dropping a file there is enough: scripts/sync-static.mjs lists it in
// lib/generated/assets.json at build. Until then the UI shows a lettered tile, so a missing image never shows as broken.
import { assetSrc } from '../site';

/** 'KAY/O' → 'kayo', 'Sunset' → 'sunset' */
export const artKey = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
const EXT = ['webp', 'png', 'jpg', 'jpeg', 'avif'];
const find = (dir: string, name: string | null | undefined, exts = EXT): string | null => {
  const k = name ? artKey(name) : '';
  if (!k) return null;
  for (const e of exts) {
    const src = assetSrc(`assets/img/${dir}/${k}.${e}`);
    if (src) return src;
  }
  return null;
};
/** URL of the map image, or null */
export const mapArt = (name: string | null | undefined) => find('maps', name);
/** URL of the tournament logo (assets/img/tournaments/<slug letters+digits>.webp|png…), or null */
export const tournamentArt = (slug: string | null | undefined) => find('tournaments', slug);
/** The PNG/JPEG copy of the tournament logo, for the share image (its renderer cannot draw WebP), or null */
export const tournamentArtFlat = (slug: string | null | undefined) => find('tournaments', slug, ['png', 'jpg', 'jpeg']);
/** URL of the agent icon, or null */
export const agentArt = (name: string | null | undefined) => find('agents', name);
/** three letters for the placeholder tile: Sage → SAG, KAY/O → KAY */
export const agentAbbr = (name: string) => artKey(name).slice(0, 3).toUpperCase();

const COUNTRY_JA: Record<string, string> = {
  JP: '日本', KR: '韓国', PH: 'フィリピン', TW: '台湾', CN: '中国', HK: '香港', TH: 'タイ', VN: 'ベトナム', ID: 'インドネシア', MY: 'マレーシア',
  SG: 'シンガポール', IN: 'インド', AU: 'オーストラリア', NZ: 'ニュージーランド', US: 'アメリカ', CA: 'カナダ', BR: 'ブラジル', GB: 'イギリス', FR: 'フランス',
  DE: 'ドイツ', RU: 'ロシア', TR: 'トルコ', ES: 'スペイン', MN: 'モンゴル', KH: 'カンボジア',
};
/** 'JP' → { flag: '🇯🇵', name: '日本' } */
export function countryOf(code: string | null | undefined): { flag: string; name: string; src: string | null } | null {
  const c = (code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return null;
  const flag = String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
  return { flag, name: COUNTRY_JA[c] || c, src: assetSrc(`assets/img/flags/${c.toLowerCase()}.svg`) };
}
