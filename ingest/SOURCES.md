# Match-data sources: what is allowed, what the scraper must do

Researched 2026-12-04 (for the P3 LIVE page). Re-check before going to production; terms change.

## TL;DR

| | VLR.gg | Liquipedia |
|---|---|---|
| robots.txt allows the pages we need | Yes (only `/search`, `/rr/`, `/post/` are disallowed for `*`) | n/a: HTML pages must not be fetched by bots at all |
| Terms allow automated collection into our DB | **No, not without written permission** (see quotes) | **Yes, through the API only**, with attribution (CC-BY-SA 3.0) |
| Practical route | Ask VLR.gg for permission first (community@vlr.gg). Until then: manual or very low-volume prototype only | LiquipediaDB (LPDB) API with an approved key. The MediaWiki API is meant for editors |
| Status in this sandbox | 200 OK on every request (10 page fetches total) | MediaWiki API answered once (200), then 429 (shared IP rate-limited). LPDB without a key: 403 `API key "" is not valid.` |

**Recommendation:** use VLR.gg only after getting written permission. Liquipedia LPDB (apply for a key) is the terms-compliant source for brackets, results and schedules. Per-player per-map stats (rating, ACS, KAST, ADR, and so on) are really only available on VLR.gg, so the "automatic player data" decision depends on VLR.gg's answer. If they say no, the fallback is entering stats by hand in the admin page or not showing per-map player stats.

---

## VLR.gg

### robots.txt (https://www.vlr.gg/robots.txt, fetched 2026-12-04)

```
User-agent: *
Disallow: /search
Disallow: /rr/
Disallow: /post/
```
Named AI/SEO crawlers get `Crawl-delay: 10` (ClaudeBot, CCBot, AhrefsBot, …) or `Crawl-delay: 1` (PerplexityBot, …). Several crawlers get `Disallow: /`: GPTBot, Amazonbot, Bytespider, meta-externalagent and others. Event pages (`/event/...`), match pages (`/<id>/...`), team pages and player pages are **not** disallowed for `*`.
→ `src/http.ts` refuses `/search`, `/rr/` and `/post/`. We still keep at least 10 s between requests in production, matching the strictest crawl-delay VLR gives to anyone.

### Terms of Service (https://www.vlr.gg/terms, "Last updated September 16, 2025")

Relevant clauses, quoted:

- "The Content and Marks are provided in or through the Services "AS IS" for your personal, non-commercial use or internal business purpose only."
- "…no part of the Services and no Content or Marks may be copied, reproduced, aggregated, republished, … publicly displayed, … or otherwise exploited for any commercial purpose whatsoever, without our express prior written permission."
- User representation: "(5) you will not access the Services through automated or non-human means, whether through a bot, script or otherwise".
- Prohibited activities: "Systematically retrieve data or other content from the Services to create or compile, directly or indirectly, a collection, compilation, database, or directory without written permission from us."
- "Engage in any automated use of the system, such as … using any data mining, robots, or similar data gathering and extraction tools."
- "Except as may be the result of standard search engine or Internet browser usage, use, launch, develop, or distribute any automated system, including without limitation, any spider, robot, cheat utility, scraper, or offline reader that accesses the Services…"
- Contact for permission: "please address your request to: community@vlr.gg. If we ever grant you the permission to … publicly display any part of our Services or Content, you must identify us as the owners or licensors…"

**Reading:** robots.txt technically lets generic bots in, but the ToS forbids exactly what we want to do: scheduled scraping into a Supabase DB that is shown publicly. The site being non-commercial does not fix this, because the "systematically retrieve … to create … a database" and "automated means" clauses do not depend on commercial use. **Before production we need written permission from VLR.gg** (community@vlr.gg). The email should explain: a non-commercial Japanese fan site, low request rate, a few Japan/Pacific events, attribution with a link to every VLR match page, and a contact address. Keep the reply on file. Until then this code is a prototype. Do not schedule it, and do not publish data from it.

### Page structure (verified 2026-12-04 on event 3210)

**Event match list:** `https://www.vlr.gg/event/matches/<eventId>/<slug>/?series_id=all`
- Header: `h1.event-header-main-title` holds the event name. Under `.event-header-main-meta`, the `.label` "Dates" is followed by `.value` ("Nov 21 – Dec 12, 2026"). Region comes from `a[href^="/vct/?region="]`.
- Stage filter: `a.opt[href*="series_id=NNNN"]` gives the stage name and id (Playoffs = 6147, Open Qualifier = 6148). `&group=upcoming|completed` filters by status.
- Days: `.wf-label.mod-large` ("Wed, December 2, 2026"), followed by a `.wf-card` that contains the `a.match-item` entries.
- `a.match-item[href="/<matchId>/<slug>"]` contains:
  - `.match-item-time`: server-rendered time with **no timezone marker** (observed as US Central from this sandbox; treat it as approximate)
  - `.match-item-vs-team` ×2 with `.match-item-vs-team-name .text-of` and `.match-item-vs-team-score`; the winner has `.mod-winner`
  - `.match-item-eta .ml.mod-completed|mod-live` and `.ml-status` ("Completed" / "LIVE"); an upcoming match shows an ETA instead
  - `.match-item-event-series` (round, e.g. "Upper Quarterfinals"); the remaining text of `.match-item-event` is the stage ("Playoffs")
  - `.match-item-vod`: "Stats: Map Player" when stats exist
- iCal feed: `https://www.vlr.gg/event/ical/<eventId>`. This is a lighter way to get the schedule and is worth asking VLR about.

**Match page:** `https://www.vlr.gg/<matchId>/<slug>` (the slug is optional)
- `a.match-header-event` links to the event (`/event/<id>/<slug>/<stage>`). `.match-header-event-series` holds "Playoffs: Upper Quarterfinals".
- `.match-header-date .moment-tz-convert[data-utc-ts]`. **Despite the name, this is US Eastern wall-clock time, not UTC.** Example: a 16:00 JST match carries `2026-12-04 02:00:00`, and the page renders "1:00 AM CST". The `VLR_TS_TZ` setting handles this. Patch: "Patch 13.10".
- Teams: `a.match-header-link.mod-1|mod-2[href="/team/<teamId>/<slug>"]`, with the name in `.wf-title-med`. Short tags are in `.vlr-rounds-tag` (AMHR, RC, DFM…).
- Score and status: `.match-header-vs-score .sp-hide > span` (winner/loser spans, plus `.match-header-vs-score-colon`). The `.match-header-vs-note` text is "final", "live" (as `span.mod-live`) or an ETA; another note holds "Bo3".
- Veto line: `.match-header-note` ("AMHR ban Corrode; …; Summit remains").
- Streams: `.sm-pane-streams .sm-btn[data-type=broadcast|watchparty][data-site=twitch|youtube…]`, with `.sm-name`, `a.sm-ext[href]`, and `.sm-viewers` while live. VODs: `.sm-pane-vods .sm-vod` (`.sm-vod-num`, `.sm-vod-name`, `a.sm-ext`).
- Maps: `.vm-stats-gamesnav-item[data-game-id]` gives the order number and map name. `mod-live` marks the map being played now; `data-disabled="1"` marks a map that was not played (for example map 3 of a 2-0).
- One `.vm-stats-game[data-game-id]` per map (plus `data-game-id="all"`, the totals):
  - `.vm-stats-game-header .team .score` (the winner's score has `.mod-win`). `.map-name` holds the map plus `span.picked.mod-1|mod-2` for the team that picked it. `.map-duration` gives the length.
  - **Player tables (new 2026 layout):** two `.ovw-table` blocks, one per team (team 1 first). Each `.ovw-row:not(.mod-head)` contains `.ovw-player a[href="/player/<id>/<slug>"]`, `.ovw-player-name`, `.ovw-player-tag`, `.flag[title=Country]`, and `.ovw-agents img[title=Agent]`. Stat cells are `[data-col=rating2|acs|kills|deaths|assists|kd-diff|kast|adr|hsp|fb|fd|fk-diff]`, each with `.side.mod-both` / `.mod-t` / `.mod-ct` values (both sides / attack / defense).
  - The older layout (`table.wf-table-inset.mod-overview`, positional `td`s) is kept as a fallback parser.
- Live indicators: list `.ml.mod-live`; header `span.match-header-vs-note.mod-live`; games-nav `.vm-stats-gamesnav-item.mod-live`. While a map is live, the player rows exist but the stats are empty, and the viewer count shows in `.sm-viewers`.
- IDs: match id comes from the URL path; event id from `/event/<id>`; team id from `/team/<id>`; player id from `/player/<id>`; per-map game id from `data-game-id`. All are stable integers. We store the match id in `matches.source_id` and the player id in `players.source_id`.

### Politeness rules (enforced in `src/http.ts` and `src/sources/vlr.ts`)

1. Send a descriptive `User-Agent` with a contact: `VCT-JP-FanSite-ingest/0.1 (contact: <SET INGEST_CONTACT>)`. Set `INGEST_CONTACT` to a **project** address or the repo's issues URL. Never put the owner's personal email in the code.
2. Make one request at a time. Leave at least `VLR_MIN_INTERVAL_MS` between requests (default 5 s; use ≥ 10 s in production).
3. Never request `/search`, `/rr/` or `/post/` (enforced).
4. Cache everything on disk in `ingest/.cache/` (gitignored) and in the DB. TTLs: live match 60 s, upcoming match 15 min, event list 10 min, finished match 7 days (finished matches are effectively never refetched).
5. Fetch only what changed: the event list (one request), then match pages only for live matches and for matches that just finished. The CLI defaults to `--details live` and `--limit 6`.
6. On 429/503, honour `Retry-After` once (≤ 120 s), then stop the run. Never rotate IPs or spoof browsers.
7. On every page that shows the data, attribute "Data: VLR.gg" with a link to the match page.

---

## Liquipedia

### API Terms of Use (https://liquipedia.net/api-terms-of-use, fetched 2026-12-04)

- "Re-use / cache your API results for as long as possible - do not issue repeated requests which return the same data."
- "Liquipedia content is licensed under CC-BY-SA 3.0, which requires that you attribute Liquipedia as the source of your data."
- "**Automated access to non-API endpoints (i.e., generated HTML pages) is not permitted.**"
- LiquipediaDB API: "Upon approved request Liquipedia grants access to the information in our wikis through the LiquipediaDB API for use in your own projects." "Keep all your requests within the rate limit your plan provides." "Do not share your API Keys with third parties."
- MediaWiki API: "is designed for users who are creating / editing pages and fetching machine-readable page data to support this process. **Use of the API for non-editing purposes is not supported** - please see our data API if you are interested in using data from Liquipedia for other purposes."
- MediaWiki API rules:
  - "Rate limit all HTTP requests to no more than 1 request per 2 seconds. API "action=parse" requests should not exceed 1 request per 30 seconds."
  - "Use a custom HTTP "User-Agent" header … that identifies your project / use of the API, and includes contact information." (Generic agents like node-fetch "are likely to be blocked".)
  - Clients must support gzip.
  - Reuse connections.
  - Make unauthenticated calls when possible.
  - Use a single IP address.
  - "Violations … can result in automated temporary IP bans … repeated triggering of temporary bans may result in them becoming permanent."

### API Usage Guidelines (https://liquipedia.net/commons/Liquipedia:API_Usage_Guidelines)

The page could not be read: it returned **HTTP 429 "Rate Limited"** on 2026-12-04. The block page says: "Scrapers and similar tools are not permitted to access Liquipedia - please see the Liquipedia API terms of use…" and offers a CAPTCHA unblock. This sandbox's egress IP is shared, so the block is probably not ours. One MediaWiki API call (`meta=siteinfo`) returned 200 a few minutes later. The next call (`list=search`) got 429 again, so we stopped. **TODO:** read the guidelines page from a normal browser and add anything new here.

### LPDB / match2 for brackets

- Endpoint: `https://api.liquipedia.net/api/v3/match?wiki=valorant&conditions=[[pagename::<Page>]]` with the header `Authorization: Apikey <key>`. Without a key it returns `403 {"error":["API key \"\" is not valid."]}` (verified).
- match2 records include `match2id`, `match2bracketid`, `match2bracketdata` (round/header and bracket edges), `match2opponents` (names, scores), `match2games` (maps), `date`, `dateexact`, `bestof`, `finished`, `winner` and `stream`. That is enough for bracket rendering plus results and schedule. Per-player ACS/ADR/KAST are **not** in LPDB.
- Japan qualifier page (from our existing sources): `VCT/2027/Pacific/Kickoff/Japan` (the Playoffs may sit on a sub-page; confirm in a browser).
- Getting a key: apply through https://liquipedia.net/api. Plans, pricing and rate limits are shown there and in the LPDB dashboard after approval (not verified here because of the 429). Mention in the application that this is a non-commercial fan site.

### Politeness rules for Liquipedia (enforced in `src/http.ts` / `src/sources/liquipedia.ts`)

1. Call the API only. `http.ts` refuses any `liquipedia.net` path other than `/<wiki>/api.php`, and `api.liquipedia.net` is only called with a key.
2. Leave ≥ 4 s between requests (the terms require ≥ 2 s). Never use `action=parse` in a loop.
3. Send the same descriptive User-Agent with a contact, and accept gzip.
4. Cache brackets ≥ 30 min. Brackets only change when a match ends.
5. Show "Source: Liquipedia (CC-BY-SA 3.0)" with a link wherever bracket data appears.
6. If we get a 429, stop. Do not retry from other IPs.
