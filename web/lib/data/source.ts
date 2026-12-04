// Low-level reader for the JSON files in web/data (a synced copy of ../data, see scripts/sync-static.mjs).
// Only lib/data/* imports this. To move to Supabase, replace the callers' bodies (teams.ts, news.ts, ...)
// with queries; the exported function signatures stay the same.
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.join(process.cwd(), 'data');

const memo = new Map<string, unknown>();

/** Reads data/<rel>. Returns null (and warns) when the file is missing or broken. */
export function readJSON<T>(rel: string): T | null {
  if (memo.has(rel)) return memo.get(rel) as T | null;
  const file = path.join(DATA_DIR, rel);
  let value: T | null = null;
  if (fs.existsSync(file)) {
    try {
      value = JSON.parse(fs.readFileSync(file, 'utf8')) as T;
    } catch (e) {
      console.warn(`! data/${rel} を読めませんでした: ${(e as Error).message}`);
    }
  }
  memo.set(rel, value);
  return value;
}

/** Lists data/<dir>/*.json (sorted) as [basename-without-ext, parsed JSON]. */
export function readJSONDir<T>(dir: string): [string, T][] {
  const full = path.join(DATA_DIR, dir);
  if (!fs.existsSync(full)) return [];
  return fs
    .readdirSync(full)
    .filter((n) => n.endsWith('.json'))
    .sort()
    .map((n) => [n.slice(0, -5), readJSON<T>(`${dir}/${n}`)] as [string, T | null])
    .filter((x): x is [string, T] => x[1] != null && typeof x[1] === 'object' && !Array.isArray(x[1]));
}
