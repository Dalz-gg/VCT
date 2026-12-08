// Downloads the agent icons and the competitive map splashes from valorant-api.com (an unofficial mirror of the
// in-game assets) and saves small webp copies into assets/img/agents/<key>.webp and assets/img/maps/<key>.webp,
// where lib/live/art.ts picks them up. Run it again when a new agent or map comes out:
//   node scripts/fetch-valorant-art.mjs && node scripts/sync-static.mjs
// Riot's fan-content policy allows these assets on a fan site with the "not endorsed" notice (content/SPEC.md).
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const API = 'https://valorant-api.com/v1';
const MEDIA = 'media.valorant-api.com';
const key = (s) => s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, ''); // same as artKey()

async function json(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return (await r.json()).data;
}
async function image(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.hostname !== MEDIA) throw new Error(`unexpected image host: ${url}`);
  const r = await fetch(u);
  if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) throw new Error(`${url}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
async function save(dir, name, buf, resize, quality) {
  const k = key(name);
  if (!/^[a-z0-9]{2,24}$/.test(k)) throw new Error(`bad name: ${name}`);
  const out = path.join(ROOT, 'assets/img', dir, `${k}.webp`);
  const webp = await sharp(buf).resize(resize).webp({ quality }).toBuffer();
  await writeFile(out, webp);
  return `${dir}/${k}.webp ${(webp.length / 1024).toFixed(1)}KB`;
}

await mkdir(path.join(ROOT, 'assets/img/agents'), { recursive: true });
await mkdir(path.join(ROOT, 'assets/img/maps'), { recursive: true });

const agents = await json(`${API}/agents?isPlayableCharacter=true`);
for (const a of agents) {
  // square portrait; shown at 28px, so 96px covers 3x screens
  console.log(await save('agents', a.displayName, await image(a.displayIcon), { width: 96, height: 96 }, 82));
}

// competitive maps only (they are the ones with a tactical description)
const maps = (await json(`${API}/maps`)).filter((m) => m.tacticalDescription && m.splash);
for (const m of maps) {
  // used as a dimmed banner behind the map header, so a modest size is plenty
  console.log(await save('maps', m.displayName, await image(m.splash), { width: 1280, withoutEnlargement: true }, 68));
}
console.log(`${agents.length} agents, ${maps.length} maps`);
