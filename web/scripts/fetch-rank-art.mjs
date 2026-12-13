// Downloads the competitive rank icons (Iron 1 … Radiant, Unranked) from valorant-api.com — the same unofficial mirror of
// the in-game assets as scripts/fetch-valorant-art.mjs — and saves small webp copies into assets/img/ranks/<key>.webp
// (iron1, gold2, radiant, unranked …), where lib/live/art.ts (rankArt) picks them up. Run again when Riot changes ranks:
//   node scripts/fetch-rank-art.mjs && node scripts/sync-static.mjs
// Riot's fan-content policy allows these assets on a fan site with the "not endorsed" notice (content/SPEC.md).
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const API = 'https://valorant-api.com/v1/competitivetiers';
const MEDIA = 'media.valorant-api.com';
const TIERS = ['iron', 'bronze', 'silver', 'gold', 'platinum', 'diamond', 'ascendant', 'immortal', 'radiant', 'unranked'];

const r = await fetch(API);
if (!r.ok) throw new Error(`${API}: HTTP ${r.status}`);
const episodes = (await r.json()).data;
const latest = episodes[episodes.length - 1]; // the current act's tiers
await mkdir(path.join(ROOT, 'assets/img/ranks'), { recursive: true });
let n = 0;
for (const t of latest.tiers) {
  // "IRON 1" → iron1, "RADIANT" → radiant, "UNRANKED" → unranked (skip the unused placeholder tiers)
  const key = String(t.tierName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!TIERS.some((x) => key === x || new RegExp(`^${x}[1-3]$`).test(key)) || !t.largeIcon) continue;
  const u = new URL(t.largeIcon);
  if (u.protocol !== 'https:' || u.hostname !== MEDIA) throw new Error(`unexpected image host: ${t.largeIcon}`);
  const img = await fetch(u);
  if (!img.ok || !/^image\//.test(img.headers.get('content-type') || '')) throw new Error(`${u}: HTTP ${img.status}`);
  // shown at 20–48px, so 96px covers 2x screens
  const webp = await sharp(Buffer.from(await img.arrayBuffer())).resize({ width: 96, height: 96, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 85 }).toBuffer();
  await writeFile(path.join(ROOT, 'assets/img/ranks', `${key}.webp`), webp);
  console.log(`ranks/${key}.webp ${(webp.length / 1024).toFixed(1)}KB`);
  n++;
}
console.log(`${n} rank icons (${latest.assetObjectName})`);
