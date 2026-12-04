import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEventMatches, parseMatch } from "../src/sources/vlr.ts";
import { bracketSide, loadTeamIndex, normalize, resolveTeam } from "../src/normalize.ts";
import { assertAllowed, PolicyError } from "../src/http.ts";
import { zonedToUtcIso } from "../src/time.ts";

const fx = (name: string) =>
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", name), "utf8");

const idx = loadTeamIndex();

test("team matching: ids, names, shorts, aliases, unknowns", () => {
  assert.equal(resolveTeam(idx, "whatever", "104"), "reject");
  assert.equal(resolveTeam(idx, "QT DIG∞"), "qt-dig");
  assert.equal(resolveTeam(idx, "QT DIG"), "qt-dig");
  assert.equal(resolveTeam(idx, "amenochihare"), "amenochihare");
  assert.equal(resolveTeam(idx, "Murash Gaming"), "murash-gaming");
  assert.equal(resolveTeam(idx, "SCARZ"), "scarz");
  assert.equal(resolveTeam(idx, "ZETA"), "zeta-division");
  assert.equal(resolveTeam(idx, "TBD"), null);
  assert.equal(resolveTeam(idx, "IcePlanetFuture"), null);
});

test("bracket side from round label", () => {
  assert.equal(bracketSide("Upper Quarterfinals"), "upper");
  assert.equal(bracketSide("Lower Round 1"), "lower");
  assert.equal(bracketSide("Grand Final"), "final");
  assert.equal(bracketSide("Group A"), null);
});

test("normalize event + match pages onto table shapes", () => {
  const { event, matches } = parseEventMatches(fx("vlr-event-3210-matches.html"));
  const po = matches.filter((m) => m.stageLabel === "Playoffs");
  const pages = ["795959", "795960", "795967"].map((id) => parseMatch(fx(`vlr-match-${id}.html`)));
  const b = normalize({ event, eventMatches: po, matchPages: pages, now: new Date("2026-12-04T08:00:00Z") }, idx);

  assert.equal(b.tournaments.length, 1);
  const t = b.tournaments[0]!;
  assert.equal(t.slug, "vct-2027-pacific-kickoff-japan-qualifier");
  assert.equal(t.region, "Japan");
  assert.equal(t.status, "live");
  assert.equal(t.source_id, "3210");

  assert.equal(b.matches.length, 14);
  const m = b.matches.find((x) => x.source_id === "795960")!;
  assert.equal(m.team1_slug, "detonation-focusme");
  assert.equal(m.team2_slug, "murash-gaming");
  assert.equal(m.best_of, 3);
  assert.equal(m.bracket_side, "upper");
  assert.equal(m.status, "finished");
  assert.equal(m._tournament_source_id, "3210");
  const upcoming = b.matches.find((x) => x.source_id === "795966")!;
  assert.deepEqual([upcoming.team1_slug, upcoming.team1_name, upcoming.score1], [null, null, null]);

  const maps = b.match_maps.filter((x) => x._match_source_id === "795960");
  assert.deepEqual(maps.map((x) => x.picked_by), ["murash-gaming", "detonation-focusme", "decider"]);

  // 2 maps + 3 maps of 10 players, + 10 rows (stats pending) for the live map 1
  assert.equal(b.player_map_stats.length, 20 + 30 + 10);
  const row = b.player_map_stats.find((s) => s._match_source_id === "795959" && s._map_order === 1 && s._player_source_id === "50760")!;
  assert.deepEqual(
    [row.team_slug, row.agent, row.rating, row.acs, row.kills, row.deaths, row.assists, row.kd_diff, row.kast, row.adr, row.hs_pct, row.first_kills, row.first_deaths],
    ["amenochihare", "Waylay", 1.13, 176, 14, 12, 4, 2, 70, 105, 22, 2, 2],
  );
  assert.ok(b.players.every((p) => p.source_id && p.ign));
  assert.deepEqual(b.unmatched_teams, []);
});

test("politeness guards", () => {
  assert.throws(() => assertAllowed("https://www.vlr.gg/post/123/x"), PolicyError);
  assert.throws(() => assertAllowed("https://www.vlr.gg/search/?q=x"), PolicyError);
  assert.doesNotThrow(() => assertAllowed("https://www.vlr.gg/795959"));
  assert.throws(() => assertAllowed("https://liquipedia.net/valorant/ZETA_DIVISION"), PolicyError);
  assert.doesNotThrow(() => assertAllowed("https://liquipedia.net/valorant/api.php?action=query"));
});

test("VLR data-utc-ts (US Eastern wall clock) to UTC, DST aware", () => {
  assert.equal(zonedToUtcIso(2026, 12, 4, 2, 0, 0, "America/New_York"), "2026-12-04T07:00:00.000Z");
  assert.equal(zonedToUtcIso(2026, 7, 4, 2, 0, 0, "America/New_York"), "2026-07-04T06:00:00.000Z");
});
