/**
 * Polite HTTP client shared by all sources.
 *
 * - Identifies itself with a descriptive User-Agent (set INGEST_USER_AGENT; the
 *   default carries a contact *placeholder*, never a personal address).
 * - Enforces a minimum interval between requests per host (one request at a
 *   time, no parallelism).
 * - Refuses robots.txt-disallowed paths (static list per host, see SOURCES.md).
 * - Caches every response body on disk (ingest/.cache) with a caller-chosen TTL,
 *   so re-runs and tests do not hit the network.
 * - Backs off on 429/503 and never retries more than once.
 *
 * Node's built-in fetch does not read HTTPS_PROXY by default; behind a proxy run
 * with NODE_USE_ENV_PROXY=1 (Node >= 22.21).
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_USER_AGENT =
  "VCT-JP-FanSite-ingest/0.1 (contact: <SET INGEST_CONTACT>)";

export function userAgent(): string {
  if (process.env.INGEST_USER_AGENT) return process.env.INGEST_USER_AGENT;
  const contact = process.env.INGEST_CONTACT; // e.g. a project address or the repo issues URL
  return contact ? DEFAULT_USER_AGENT.replace("<SET INGEST_CONTACT>", contact) : DEFAULT_USER_AGENT;
}

/** Minimum spacing between requests, per host (ms). */
const MIN_INTERVAL_MS: Record<string, number> = {
  "www.vlr.gg": Number(process.env.VLR_MIN_INTERVAL_MS ?? 5000),
  // Liquipedia API terms: <= 1 request / 2 s; action=parse <= 1 / 30 s. We use more margin.
  "liquipedia.net": Number(process.env.LIQUIPEDIA_MIN_INTERVAL_MS ?? 4000),
};

/** robots.txt Disallow prefixes we must never request (snapshot 2026-12-04, see SOURCES.md). */
const DISALLOW: Record<string, string[]> = {
  "www.vlr.gg": ["/search", "/rr/", "/post/"],
};

/** Liquipedia: automated access to non-API (HTML) endpoints is not permitted. */
const ONLY_ALLOW: Record<string, RegExp> = {
  "liquipedia.net": /^\/[a-z]+\/api\.php$/,
};

const here = dirname(fileURLToPath(import.meta.url));
export const CACHE_DIR = process.env.INGEST_CACHE_DIR ?? join(here, "..", ".cache");

const lastRequestAt = new Map<string, number>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class PolicyError extends Error {}
export class HttpError extends Error {
  constructor(public status: number, public url: string, message?: string) {
    super(message ?? `HTTP ${status} for ${url}`);
  }
}

export interface FetchOptions {
  /** Seconds a cached copy is considered fresh. 0 = always refetch. Infinity = never refetch. */
  ttlSeconds: number;
  /** Only read the cache (used by tests / --offline). */
  offline?: boolean;
  headers?: Record<string, string>;
}

function cachePath(url: string): string {
  const u = new URL(url);
  const h = createHash("sha1").update(url).digest("hex").slice(0, 16);
  const safe = (u.pathname + u.search).replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 80);
  return join(CACHE_DIR, u.host, `${safe}.${h}.txt`);
}

export function assertAllowed(url: string): void {
  const u = new URL(url);
  for (const prefix of DISALLOW[u.host] ?? []) {
    if (u.pathname.startsWith(prefix)) throw new PolicyError(`robots.txt disallows ${u.pathname} on ${u.host}`);
  }
  const only = ONLY_ALLOW[u.host];
  if (only && !only.test(u.pathname)) {
    throw new PolicyError(`${u.host}: only API endpoints may be fetched automatically (${u.pathname})`);
  }
}

export async function politeFetch(url: string, opts: FetchOptions): Promise<{ body: string; fromCache: boolean }> {
  assertAllowed(url);
  const file = cachePath(url);
  try {
    const st = await stat(file);
    const ageS = (Date.now() - st.mtimeMs) / 1000;
    if (opts.offline || ageS < opts.ttlSeconds) {
      return { body: await readFile(file, "utf8"), fromCache: true };
    }
  } catch {
    if (opts.offline) throw new Error(`offline: no cached copy of ${url}`);
  }

  const host = new URL(url).host;
  for (let attempt = 0; attempt < 2; attempt++) {
    const minGap = MIN_INTERVAL_MS[host] ?? 5000;
    const wait = (lastRequestAt.get(host) ?? 0) + minGap - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt.set(host, Date.now());

    const res = await fetch(url, {
      headers: {
        "User-Agent": userAgent(),
        "Accept-Encoding": "gzip, deflate, br",
        Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        ...opts.headers,
      },
      redirect: "follow",
    });
    if (res.status === 429 || res.status === 503) {
      const retryAfter = Number(res.headers.get("retry-after")) || 60;
      if (attempt === 0 && retryAfter <= 120) {
        process.stderr.write(`[http] ${res.status} from ${host}, backing off ${retryAfter}s\n`);
        await sleep(retryAfter * 1000);
        continue;
      }
      throw new HttpError(res.status, url, `${host} is rate-limiting us (HTTP ${res.status}); stop and retry later`);
    }
    if (!res.ok) throw new HttpError(res.status, url);
    const body = await res.text();
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, body);
    return { body, fromCache: false };
  }
  throw new Error("unreachable");
}
