# ingest/: match-data ingestion (prototype, Phase P3 groundwork)

This package fetches tournaments, matches, maps and per-map player stats and maps them onto the
`tournaments / matches / match_maps / players / player_map_stats` tables
(content/BACKEND.md, supabase/migrations/0001_init.sql).

> **Read [SOURCES.md](SOURCES.md) first.** VLR.gg's Terms of Service prohibit automated collection
> into a database without written permission. Do **not** schedule the VLR path until VLR.gg
> (community@vlr.gg) has agreed in writing. For Liquipedia, use the LPDB API with an approved key.

## Layout

```
src/http.ts               polite fetch: User-Agent, per-host spacing, robots/HTML guards, disk cache (.cache/), 429 back-off
src/time.ts               timezone helpers (VLR's data-utc-ts is US Eastern wall clock, not UTC)
src/sources/vlr.ts        parse event match lists and match pages (pure functions + fetchers)
src/sources/liquipedia.ts LPDB match2 client (needs LIQUIPEDIA_API_KEY; otherwise returns "unavailable")
src/normalize.ts          map to table rows; team name/ID -> data/teams slug (team-overrides.json)
src/supabase.ts           PostgREST upsert (service role), resolves natural keys to FK ids
src/cli.ts                command-line entry point
team-overrides.json       VLR team id -> slug, plus name aliases
fixtures/                 trimmed VLR HTML snapshots (2026-12-04) for offline tests
samples/                  normalized output from the 2026-12-04 run
test/                     node:test suites (run through tsx)
scripts/trim-fixture.ts   shrink a saved page into a fixture
```

## Run

Requires Node 22 or newer.

```bash
cd ingest
npm install
npm test                      # offline, uses fixtures/
npm run typecheck

# Behind an HTTPS proxy (e.g. Claude Code cloud), Node's fetch needs NODE_USE_ENV_PROXY=1.
export INGEST_CONTACT="<project contact address or repo issues URL>"   # goes into the User-Agent

# Event: list every match, fetch match pages for live and finished Playoffs matches since 12/2 (JST)
NODE_USE_ENV_PROXY=1 npx tsx src/cli.ts event https://www.vlr.gg/event/3210/vct-2027-pacific-kickoff-japan-qualifier \
  --stage Playoffs --since 2026-12-02 --details live,finished --limit 5 --out out.json

# One match
NODE_USE_ENV_PROXY=1 npx tsx src/cli.ts match 795960 --out out.json

# Re-run from the disk cache only (no network)
npx tsx src/cli.ts match 795960 --offline

# Write to Supabase (skipped with a message if the env vars are missing)
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npx tsx src/cli.ts event 3210 --details live --supabase

# Liquipedia bracket (needs an approved LPDB key)
LIQUIPEDIA_API_KEY=... npx tsx src/cli.ts bracket "VCT/2027/Pacific/Kickoff/Japan"
```

Options for `event`:
- `--stage <name>`: filter by VLR stage, e.g. `Playoffs`.
- `--since` / `--until YYYY-MM-DD`: JST dates.
- `--details <statuses>`: which match pages to fetch (default `live`).
- `--limit N`: maximum number of match pages per run (default 6).
- `--offline`, `--out`, `--supabase`.

Output (`samples/event-3210-playoffs.json`) holds one array per table. Keys that start with `_` are
references (`_tournament_source_id`, `_match_source_id`, `_map_order`, `_player_source_id`).
`supabase.ts` resolves them to FK ids and strips them. `unmatched_teams` lists source names that
did not match a `data/teams` slug. That is expected for teams we do not list. For a team we *do* list,
add an entry to `team-overrides.json`.

Environment variables:
- `INGEST_CONTACT` or `INGEST_USER_AGENT`
- `VLR_MIN_INTERVAL_MS` (default 5000; use 10000 or more in production)
- `LIQUIPEDIA_MIN_INTERVAL_MS` (4000)
- `VLR_TS_TZ` (America/New_York)
- `VLR_LIST_TZ` (America/Chicago)
- `INGEST_CACHE_DIR`
- `SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `LIQUIPEDIA_API_KEY`

## Scheduling (once the sources allow it)

A cadence that keeps request volume tiny:

| When | What | Requests per run |
|---|---|---|
| During a live match (status `live` in the DB, or a scheduled `start_time` within the last 4 h) | `event <id> --details live` every **3–5 min** | 1 list + 1–2 match pages |
| When a match turns finished | one final `match <id>` (then cached for 7 days) | 1 |
| Otherwise, on event days | `event <id> --details live` **3–4×/day** | 1 |
| Brackets (Liquipedia LPDB) | after each match ends, plus 2×/day | 1 |

There are two ways to run it. Pick one; do not run both.

1. **GitHub Actions (recommended for the scraper itself).** A `schedule:` workflow (`*/5 * * * *` is the minimum; GitHub may delay runs) runs
   `npx tsx src/cli.ts event … --supabase` with `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` / `INGEST_CONTACT` as repo secrets.
   A cheap first step queries Supabase for "is anything live or starting within 30 min?" and exits early otherwise, so the 5-minute cron costs nothing on quiet days.
   Keep `.cache/` between runs with `actions/cache` so finished matches are never refetched.
2. **Vercel Cron → protected route.** `web/app/api/cron/ingest/route.ts` checks `Authorization: Bearer ${CRON_SECRET}` and calls the same functions (import from `ingest/src`). Note that Vercel Hobby cron runs at most **once per day**, (at the time of writing), so live updates would need Pro or an external pinger. The serverless filesystem is ephemeral, so the DB has to act as the cache.

The LIVE page reads only from Supabase (Realtime on `matches` / `match_maps`), never from VLR or Liquipedia directly. Every page that shows ingested data links back to the source match page.

## Risks

- **Terms:** VLR.gg's ToS forbid scraping and building a database without written permission. This is the main blocker for "automatic player data". Liquipedia permits only API access, with attribution, and LPDB needs an approved key. If either says no, fall back to manual entry in the admin page.
- **Markup drift:** VLR changed its stats markup in 2026 (from `wf-table-inset` to the `ovw-table` layout seen here). The parsers have a legacy fallback, and the fixtures and tests catch regressions. Re-save fixtures with `scripts/trim-fixture.ts` when the markup changes.
- **Time zones:** VLR's `data-utc-ts` is Eastern time, and list times are server-rendered without a zone. Match-page times are authoritative. The list time is only approximate (`startTimeApprox`).
- **Blocking:** shared egress IPs (CI runners, this sandbox) can already be rate-limited (Liquipedia returned 429 here). The client backs off once and then stops. It must never rotate IPs.
- **Data quality:** live maps have player rows with empty stats until the map ends. Player `name` (real name) is never scraped. Team matching relies on `team-overrides.json` for listed teams.
- **Fixtures** contain trimmed third-party HTML. Keep them minimal, or drop them from the public repo if VLR asks.
