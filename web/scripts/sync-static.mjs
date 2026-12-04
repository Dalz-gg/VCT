#!/usr/bin/env node
// Copies the static site's sources of truth into web/ so the Next.js app builds on its own
// (Vercel: Root Directory = web). Runs before `dev` and `build`.
//
//   ../data/**            → web/data/**              (JSON read by lib/data/* at build time)
//   ../assets/img/**      → web/public/assets/img/** (same URL paths as the static site)
//   ../assets/css/site.css→ web/app/styles/site.css  (global stylesheet, unchanged)
//
// If ../data is not there (e.g. only web/ was uploaded), the committed copies in web/ are used as-is.
// Always writes lib/generated/assets.json = the list of files under public/assets (so the app can
// tell whether an optional image such as a team logo exists, without touching the filesystem at runtime).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(WEB, '..');

function copyDir(from, to) {
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
}

const pairs = [
  [path.join(ROOT, 'data'), path.join(WEB, 'data'), 'dir'],
  [path.join(ROOT, 'assets', 'img'), path.join(WEB, 'public', 'assets', 'img'), 'dir'],
  [path.join(ROOT, 'assets', 'css', 'site.css'), path.join(WEB, 'app', 'styles', 'site.css'), 'file'],
];
if (fs.existsSync(path.join(ROOT, 'data')) && fs.existsSync(path.join(ROOT, 'assets'))) {
  for (const [from, to, kind] of pairs) {
    if (!fs.existsSync(from)) { console.warn(`sync-static: ${path.relative(ROOT, from)} not found, skipped`); continue; }
    if (kind === 'dir') copyDir(from, to);
    else { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); }
    console.log(`sync-static: ${path.relative(ROOT, from)} → web/${path.relative(WEB, to)}`);
  }
} else {
  console.log('sync-static: ../data not found — using the copies already in web/');
}

// asset manifest
const pub = path.join(WEB, 'public');
const files = [];
(function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else files.push(path.relative(pub, full).split(path.sep).join('/'));
  }
})(path.join(pub, 'assets'));
files.sort();
fs.mkdirSync(path.join(WEB, 'lib', 'generated'), { recursive: true });
fs.writeFileSync(path.join(WEB, 'lib', 'generated', 'assets.json'), JSON.stringify(files, null, 1) + '\n');
console.log(`sync-static: ${files.length} asset file(s) listed in lib/generated/assets.json`);
