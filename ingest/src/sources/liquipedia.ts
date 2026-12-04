/**
 * Liquipedia source (brackets / structure). See ../../SOURCES.md.
 *
 * Status (2026-12-04): STUB-WITH-CLIENT.
 *  - The supported route for non-editing use is the LiquipediaDB (LPDB) API, which needs
 *    an approved API key (request via https://liquipedia.net/api, dashboard docs after login).
 *    Without LIQUIPEDIA_API_KEY this module returns { available: false } and does nothing.
 *  - The MediaWiki API (…/valorant/api.php) is intended for editors; Liquipedia's API terms say
 *    "Use of the API for non-editing purposes is not supported". We deliberately do NOT use it
 *    to pull brackets on a schedule.
 *  - Generated HTML pages must never be fetched automatically (http.ts enforces this).
 *  - This sandbox's IP was rate-limited (HTTP 429) on 2026-12-04, so nothing here was exercised
 *    against the live API. TODO once a key exists: verify field names below against the
 *    LPDB v3 docs in the dashboard, then add a fixture + test.
 *
 * Attribution: Liquipedia content is CC-BY-SA 3.0 — any page showing this data must credit
 * Liquipedia with a link to the source page.
 */
import { politeFetch } from "../http.ts";

const LPDB_BASE = "https://api.liquipedia.net/api/v3";
const WIKI = "valorant";

export interface LiquipediaResult<T> {
  available: boolean;
  reason?: string;
  data?: T;
}

/** Subset of LPDB match2 fields we expect to use (TODO: confirm against v3 docs). */
export interface Lpdb2Match {
  match2id: string;
  match2bracketid: string;
  pagename: string;
  date: string;
  dateexact: number | boolean;
  finished: number | boolean;
  bestof: number;
  winner: string;
  section?: string;
  stream?: Record<string, string>;
  match2opponents?: { id: number; name: string; template?: string; score: number | string }[];
  match2games?: { map: string; scores: number[]; winner: string }[];
  match2bracketdata?: Record<string, unknown>;
}

function apiKey(): string | undefined {
  return process.env.LIQUIPEDIA_API_KEY || undefined;
}

/**
 * Fetch all match2 records for one tournament page (e.g. "VCT/2027/Pacific_Kickoff/Japan_Qualifier").
 * The page name must be looked up by a human on Liquipedia once; it is stable afterwards.
 */
export async function fetchTournamentMatches(pagename: string): Promise<LiquipediaResult<Lpdb2Match[]>> {
  const key = apiKey();
  if (!key) {
    return {
      available: false,
      reason: "LIQUIPEDIA_API_KEY not set (LPDB access requires an approved request). Bracket falls back to VLR event list.",
    };
  }
  const params = new URLSearchParams({
    wiki: WIKI,
    conditions: `[[pagename::${pagename.replace(/ /g, "_")}]]`,
    limit: "500",
    order: "date ASC",
  });
  // Brackets change at most a few times per day outside live matches: cache 30 min.
  const { body } = await politeFetch(`${LPDB_BASE}/match?${params}`, {
    ttlSeconds: 30 * 60,
    headers: { Authorization: `Apikey ${key}`, Accept: "application/json" },
  });
  const json = JSON.parse(body) as { result?: Lpdb2Match[]; error?: unknown };
  if (!json.result) return { available: false, reason: `LPDB error: ${JSON.stringify(json.error ?? json).slice(0, 300)}` };
  return { available: true, data: json.result };
}

/** Group match2 records into a renderable bracket (tournaments.bracket jsonb). */
export function bracketFromLpdb(matches: Lpdb2Match[]) {
  const byBracket = new Map<string, Lpdb2Match[]>();
  for (const m of matches) {
    const list = byBracket.get(m.match2bracketid) ?? [];
    list.push(m);
    byBracket.set(m.match2bracketid, list);
  }
  return {
    source: "liquipedia",
    attribution: "Liquipedia (CC-BY-SA 3.0)",
    brackets: [...byBracket].map(([id, ms]) => ({
      id,
      section: ms[0]?.section ?? null,
      matches: ms.map((m) => ({
        id: m.match2id,
        date: m.date,
        bestof: m.bestof,
        finished: Boolean(m.finished),
        winner: m.winner,
        opponents: (m.match2opponents ?? []).map((o) => ({ name: o.name, score: o.score })),
        bracketdata: m.match2bracketdata ?? null,
      })),
    })),
  };
}
