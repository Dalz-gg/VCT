/**
 * Usage:
 *   npx tsx src/cli.ts event <vlr-event-url-or-id> [--stage Playoffs] [--since 2026-12-02] [--until 2026-12-03]
 *                            [--details live,finished] [--limit 4] [--out out.json] [--offline] [--supabase]
 *   npx tsx src/cli.ts match <vlr-match-url-or-id> [--out out.json] [--offline] [--supabase]
 *   npx tsx src/cli.ts bracket <liquipedia-pagename, e.g. VCT/2027/Pacific/Kickoff/Japan>  (needs LIQUIPEDIA_API_KEY)
 *
 *   add --push https://<site> to POST the bundle to the site's /api/ingest/upsert (CRON_SECRET; INGEST_ENABLED=1 on the site)
 *
 * Behind an HTTPS proxy, run with NODE_USE_ENV_PROXY=1.
 */
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { fetchEventMatches, fetchMatch, type Status, type VlrMatch } from "./sources/vlr.ts";
import { bracketFromLpdb, fetchTournamentMatches } from "./sources/liquipedia.ts";
import { normalize, type NormalizedBundle } from "./normalize.ts";
import { supabaseEnv, upsertBundle } from "./supabase.ts";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string" },
    stage: { type: "string" },
    since: { type: "string" },
    until: { type: "string" },
    details: { type: "string", default: "live" },
    limit: { type: "string", default: "6" },
    offline: { type: "boolean", default: false },
    supabase: { type: "boolean", default: false },
    push: { type: "string" },
  },
});

const [cmd, target] = positionals;
const log = (s: string) => process.stderr.write(s + "\n");

async function emit(bundle: NormalizedBundle | unknown) {
  const json = JSON.stringify(bundle, null, 2);
  if (values.out) {
    await writeFile(values.out, json + "\n");
    log(`wrote ${values.out}`);
  } else {
    process.stdout.write(json + "\n");
  }
}

/** --push https://<site>: POST the bundle to the site's /api/ingest/upsert (needs INGEST_ENABLED=1 there + CRON_SECRET). */
async function maybePush(bundle: NormalizedBundle) {
  if (!values.push) return;
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    log("--push given but CRON_SECRET missing: skipped");
    return;
  }
  const res = await fetch(`${values.push.replace(/\/+$/, "")}/api/ingest/upsert`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
    body: JSON.stringify(bundle),
  });
  log(`push ${res.status}: ${await res.text()}`);
}

async function maybeUpsert(bundle: NormalizedBundle) {
  await maybePush(bundle);
  if (!values.supabase) return;
  if (!supabaseEnv()) {
    log("--supabase given but SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing: skipped upsert");
    return;
  }
  log(`supabase upsert: ${JSON.stringify(await upsertBundle(bundle))}`);
}

function summarize(b: NormalizedBundle) {
  log(`tournaments=${b.tournaments.length} matches=${b.matches.length} maps=${b.match_maps.length} ` +
    `players=${b.players.length} player_map_stats=${b.player_map_stats.length}`);
  if (b.unmatched_teams.length) log(`unmatched teams (no data/teams slug): ${b.unmatched_teams.join(", ")}`);
}

async function main() {
  const offline = values.offline;
  if (cmd === "event" && target) {
    const { event, matches } = await fetchEventMatches(target, { offline });
    log(`event ${event.vlrEventId} "${event.name}" ${event.dateText ?? ""}: ${matches.length} matches`);
    const stageMatches = values.stage
      ? matches.filter((m) => m.stageLabel.toLowerCase() === values.stage!.toLowerCase())
      : matches;
    const day = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(0, 10) : ""); // JST date
    const wanted = new Set(values.details.split(",").map((s) => s.trim()) as Status[]);
    const detailTargets = stageMatches
      .filter((m) => wanted.has(m.status))
      .filter((m) => !values.since || day(m.startTimeApprox) >= values.since)
      .filter((m) => !values.until || day(m.startTimeApprox) <= values.until)
      .slice(0, Number(values.limit));
    const pages: VlrMatch[] = [];
    for (const m of detailTargets) {
      log(`  match ${m.vlrMatchId} ${m.team1Name} vs ${m.team2Name} (${m.status})`);
      pages.push(await fetchMatch(m.vlrMatchId, { offline, knownStatus: m.status }));
    }
    const bundle = normalize({ event, eventMatches: stageMatches, matchPages: pages });
    summarize(bundle);
    await emit(bundle);
    await maybeUpsert(bundle);
  } else if (cmd === "match" && target) {
    const page = await fetchMatch(target, { offline });
    const bundle = normalize({ matchPages: [page] });
    summarize(bundle);
    await emit(bundle);
    await maybeUpsert(bundle);
  } else if (cmd === "bracket" && target) {
    const res = await fetchTournamentMatches(target);
    if (!res.available) {
      log(`liquipedia: ${res.reason}`);
      process.exitCode = 2;
      return;
    }
    await emit(bracketFromLpdb(res.data!));
  } else {
    log("usage: cli.ts event <vlr-event-url-or-id> [--stage S] [--since D] [--until D] [--details live,finished] [--limit N] [--out F] [--offline] [--supabase]");
    log("       cli.ts match <vlr-match-url-or-id> [--out F] [--offline] [--supabase]");
    log("       cli.ts bracket <liquipedia-pagename>");
    process.exitCode = 1;
  }
}

main().catch((e) => {
  log(`error: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});
