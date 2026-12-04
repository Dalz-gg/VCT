import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEventMatches, parseMatch, parseEventId, parseMatchId } from "../src/sources/vlr.ts";

const fx = (name: string) =>
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", name), "utf8");

test("event list: header, stages and Playoffs matches", () => {
  const { event, matches } = parseEventMatches(fx("vlr-event-3210-matches.html"));
  assert.equal(event.vlrEventId, "3210");
  assert.equal(event.slug, "vct-2027-pacific-kickoff-japan-qualifier");
  assert.equal(event.name, "VCT 2027: Pacific Kickoff - Japan Qualifier");
  assert.equal(event.startDate, "2026-11-21");
  assert.equal(event.endDate, "2026-12-12");
  assert.deepEqual(event.stages.map((s) => s.name), ["Playoffs", "Open Qualifier"]);

  const po = matches.filter((m) => m.stageLabel === "Playoffs");
  assert.equal(po.length, 14);
  const ubqf1 = po.find((m) => m.vlrMatchId === "795959")!;
  assert.equal(ubqf1.team1Name, "amenochihare");
  assert.equal(ubqf1.team2Name, "REJECT");
  assert.deepEqual([ubqf1.score1, ubqf1.score2, ubqf1.winner], [0, 2, 2]);
  assert.equal(ubqf1.status, "finished");
  assert.equal(ubqf1.roundLabel, "Upper Quarterfinals");
  assert.equal(ubqf1.startTimeApprox, "2026-12-02T07:00:00.000Z"); // 16:00 JST
  assert.equal(po.find((m) => m.vlrMatchId === "795967")!.status, "live");
  assert.equal(po.find((m) => m.vlrMatchId === "795966")!.roundLabel, "Grand Final");
  assert.equal(po.find((m) => m.vlrMatchId === "795966")!.team1Name, "TBD");
});

test("finished Bo3 2-0: teams, picks, per-player stats", () => {
  const m = parseMatch(fx("vlr-match-795959.html"));
  assert.equal(m.vlrMatchId, "795959");
  assert.equal(m.status, "finished");
  assert.equal(m.bestOf, 3);
  assert.deepEqual([m.score1, m.score2], [0, 2]);
  assert.deepEqual(m.team1, { vlrTeamId: "23648", name: "amenochihare", tag: "AMHR" });
  assert.deepEqual(m.team2, { vlrTeamId: "104", name: "REJECT", tag: "RC" });
  assert.equal(m.startTime, "2026-12-02T07:00:00.000Z");
  assert.equal(m.event.stage, "Playoffs");
  assert.equal(m.event.round, "Upper Quarterfinals");
  assert.equal(m.patch, "13.10");
  assert.ok(m.streams.some((s) => s.url === "https://www.twitch.tv/valorant_jpn" && s.official));
  assert.equal(m.vods.length, 2);

  assert.deepEqual(
    m.maps.map((x) => [x.order, x.mapName, x.score1, x.score2, x.pickedBy, x.status]),
    [
      [1, "Sunset", 7, 13, 1, "finished"],
      [2, "Lotus", 11, 13, 2, "finished"],
    ],
  );
  const map1 = m.maps[0]!;
  assert.equal(map1.players.length, 10);
  assert.equal(map1.players.filter((p) => p.teamIndex === 1).length, 5);
  assert.deepEqual(map1.players[0], {
    teamIndex: 1, vlrPlayerId: "50760", ign: "kellsea", teamTag: "AMHR", country: "Japan", agent: "Waylay",
    rating: 1.13, acs: 176, kills: 14, deaths: 12, assists: 4, kdDiff: 2, kast: 70, adr: 105, hsPct: 22,
    firstKills: 2, firstDeaths: 2,
  });
  assert.ok(map1.players.slice(5).every((p) => p.teamTag === "RC" && p.teamIndex === 2));
});

test("finished Bo3 1-2 with decider map", () => {
  const m = parseMatch(fx("vlr-match-795960.html"));
  assert.deepEqual([m.score1, m.score2], [1, 2]);
  assert.equal(m.startTime, "2026-12-02T09:35:00.000Z");
  assert.deepEqual(m.maps.map((x) => x.pickedBy), [2, 1, "decider"]);
  assert.deepEqual(m.maps.map((x) => x.mapName), ["Sunset", "Abyss", "Lotus"]);
  assert.ok(m.maps.every((x) => x.players.length === 10 && x.status === "finished"));
});

test("live match: live/upcoming map states", () => {
  const m = parseMatch(fx("vlr-match-795967.html"));
  assert.equal(m.status, "live");
  assert.equal(m.bestOf, 3);
  assert.deepEqual(m.maps.map((x) => x.status), ["live", "upcoming", "upcoming"]);
  assert.deepEqual([m.maps[1]!.score1, m.maps[1]!.score2], [null, null]);
  assert.equal(m.maps[2]!.pickedBy, "decider");
  assert.ok(m.streams.length >= 1);
});

test("id parsing", () => {
  assert.equal(parseMatchId("https://www.vlr.gg/795959/amenochihare-vs-reject"), "795959");
  assert.equal(parseMatchId("795959"), "795959");
  assert.equal(parseEventId("https://www.vlr.gg/event/matches/3210/x/?series_id=all"), "3210");
  assert.equal(parseEventId("https://www.vlr.gg/event/3210/vct-2027"), "3210");
  assert.equal(parseEventId("3210"), "3210");
});
