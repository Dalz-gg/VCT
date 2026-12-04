/**
 * VLR.gg source: fetch + parse event match lists and match pages.
 *
 * IMPORTANT: read ../../SOURCES.md first. VLR.gg's Terms of Service prohibit
 * automated access / building a database from their content without written
 * permission. This module is a prototype; do not schedule it in production until
 * permission has been obtained from VLR.gg (community@vlr.gg).
 *
 * Parsing functions are pure (HTML in, typed objects out) so they can be tested
 * against saved fixtures without network access.
 */
import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";
import { politeFetch, type FetchOptions } from "../http.ts";
import { monthIndex, zonedToUtcIso } from "../time.ts";

export const VLR_BASE = "https://www.vlr.gg";

/**
 * `data-utc-ts` on match pages is NOT UTC: observed 2026-12-04 it is US Eastern wall-clock
 * (a 16:00 JST match carries "2026-12-04 02:00:00"; the page renders "1:00 AM CST").
 */
const VLR_TS_TZ = process.env.VLR_TS_TZ ?? "America/New_York";
/** Server-rendered times on event match lists (no tz marker; observed America/Chicago from this sandbox). */
const VLR_LIST_TZ = process.env.VLR_LIST_TZ ?? "America/Chicago";

export type Status = "upcoming" | "live" | "finished";

export interface VlrEventInfo {
  vlrEventId: string;
  slug: string | null;
  name: string;
  region: string | null;
  dateText: string | null;
  startDate: string | null; // YYYY-MM-DD
  endDate: string | null;
  stages: { seriesId: string; name: string }[];
}

export interface VlrEventMatchItem {
  vlrMatchId: string;
  url: string;
  team1Name: string;
  team2Name: string;
  score1: number | null;
  score2: number | null;
  winner: 1 | 2 | null;
  status: Status;
  roundLabel: string;
  stageLabel: string;
  dateLabel: string;
  timeLabel: string;
  /** Approximate: computed from the list's server-rendered time (VLR_LIST_TZ). Match pages are authoritative. */
  startTimeApprox: string | null;
  hasStats: boolean;
}

export interface VlrStream {
  name: string;
  platform: string;
  url: string;
  official: boolean;
}

export interface VlrPlayerStat {
  teamIndex: 1 | 2;
  vlrPlayerId: string | null;
  ign: string;
  teamTag: string | null;
  country: string | null;
  agent: string | null;
  rating: number | null;
  acs: number | null;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  kdDiff: number | null;
  kast: number | null;
  adr: number | null;
  hsPct: number | null;
  firstKills: number | null;
  firstDeaths: number | null;
}

export interface VlrMap {
  vlrGameId: string;
  order: number;
  mapName: string;
  score1: number | null;
  score2: number | null;
  pickedBy: 1 | 2 | "decider" | null;
  status: Status;
  duration: string | null;
  players: VlrPlayerStat[];
}

export interface VlrTeamRef {
  vlrTeamId: string | null;
  name: string;
  tag: string | null;
}

export interface VlrMatch {
  vlrMatchId: string;
  url: string;
  event: { vlrEventId: string | null; slug: string | null; name: string; stage: string | null; round: string | null };
  startTime: string | null; // UTC ISO
  patch: string | null;
  team1: VlrTeamRef;
  team2: VlrTeamRef;
  score1: number | null;
  score2: number | null;
  status: Status;
  bestOf: number | null;
  vetoNote: string | null;
  streams: VlrStream[];
  vods: { label: string; url: string }[];
  maps: VlrMap[];
}

// ---------------------------------------------------------------- helpers

const clean = (s: string | undefined | null) => (s ?? "").replace(/\s+/g, " ").trim();

function num(s: string | undefined | null): number | null {
  const t = clean(s).replace(/%$/, "").replace(/^\+/, "");
  if (t === "" || t === "-" || t === "–") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Accepts "795959", "/795959/slug", "https://www.vlr.gg/795959/slug". */
export function parseMatchId(input: string): string {
  const m = input.match(/(?:vlr\.gg)?\/?(\d{3,})(?:\/|$|\?)/);
  if (!m) throw new Error(`cannot find a VLR match id in "${input}"`);
  return m[1]!;
}

/** Accepts "3210", ".../event/3210/...", ".../event/matches/3210/...". */
export function parseEventId(input: string): string {
  const m = input.match(/event\/(?:matches\/)?(\d+)/) ?? input.match(/^(\d+)$/);
  if (!m) throw new Error(`cannot find a VLR event id in "${input}"`);
  return m[1]!;
}

function parseDateRange(text: string): { start: string | null; end: string | null } {
  // "Nov 21 – Dec 12, 2026" | "Nov 21, 2026 – Jan 3, 2027" | "Dec 1 – 12, 2026"
  const m = text.match(/([A-Za-z]{3})\w*\s+(\d{1,2})(?:,\s*(\d{4}))?\s*[–-]\s*(?:([A-Za-z]{3})\w*\s+)?(\d{1,2}),\s*(\d{4})/);
  if (!m) return { start: null, end: null };
  const [, m1, d1, y1, m2, d2, y2] = m;
  const pad = (n: number) => String(n).padStart(2, "0");
  const endMonth = monthIndex(m2 ?? m1!)!;
  const startMonth = monthIndex(m1!)!;
  const endYear = Number(y2);
  const startYear = y1 ? Number(y1) : startMonth > endMonth ? endYear - 1 : endYear;
  return {
    start: `${startYear}-${pad(startMonth)}-${pad(Number(d1))}`,
    end: `${endYear}-${pad(endMonth)}-${pad(Number(d2))}`,
  };
}

function listTimeToUtc(dateLabel: string, timeLabel: string): string | null {
  const d = dateLabel.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
  const t = timeLabel.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!d || !t) return null;
  let h = Number(t[1]) % 12;
  if (t[3]!.toUpperCase() === "PM") h += 12;
  return zonedToUtcIso(Number(d[3]), monthIndex(d[1]!)!, Number(d[2]), h, Number(t[2]), 0, VLR_LIST_TZ);
}

function vlrTsToUtc(ts: string | undefined): string | null {
  const m = ts?.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number) as number[];
  return zonedToUtcIso(y!, mo!, d!, h!, mi!, s!, VLR_TS_TZ);
}

function statusFromText(cls: string, text: string): Status {
  const t = `${cls} ${text}`.toLowerCase();
  if (/\blive\b/.test(t)) return "live";
  if (/completed|final/.test(t)) return "finished";
  return "upcoming";
}

// ---------------------------------------------------------------- event list

export function parseEventMatches(html: string): { event: VlrEventInfo; matches: VlrEventMatchItem[] } {
  const $ = cheerio.load(html);
  const canonical = $('link[rel="canonical"]').attr("href") ?? "";
  const idSlug = canonical.match(/\/event\/(?:matches\/)?(\d+)\/([^/?#]+)/);
  const dateText = clean(
    $(".event-header-main-meta .label")
      .filter((_, el) => clean($(el).text()) === "Dates")
      .first()
      .next(".value")
      .text(),
  ) || null;
  const range = dateText ? parseDateRange(dateText) : { start: null, end: null };

  const stages: VlrEventInfo["stages"] = [];
  const seen = new Set<string>();
  $('a.opt[href*="series_id="]').each((_, a) => {
    const id = ($(a).attr("href") ?? "").match(/series_id=(\d+)/)?.[1];
    if (id && !seen.has(id)) {
      seen.add(id);
      stages.push({ seriesId: id, name: clean($(a).text()) });
    }
  });

  const event: VlrEventInfo = {
    vlrEventId: idSlug?.[1] ?? "",
    slug: idSlug?.[2] ?? null,
    name: clean($("h1.event-header-main-title").text()),
    region: clean($('a[href^="/vct/?region="]').first().text()) || null,
    dateText,
    startDate: range.start,
    endDate: range.end,
    stages,
  };

  const matches: VlrEventMatchItem[] = [];
  $("a.match-item").each((_, a) => {
    const $a = $(a);
    const href = $a.attr("href") ?? "";
    const id = href.match(/^\/(\d+)\//)?.[1];
    if (!id) return;
    const teams = $a.find(".match-item-vs-team").toArray();
    const team = (i: number) => {
      const t = $(teams[i]!);
      return {
        name: clean(t.find(".match-item-vs-team-name .text-of").text()),
        score: num(t.find(".match-item-vs-team-score").text()),
        winner: t.hasClass("mod-winner"),
      };
    };
    const t1 = team(0);
    const t2 = team(1);
    const ml = $a.find(".match-item-eta .ml");
    const evt = $a.find(".match-item-event").clone();
    const round = clean(evt.find(".match-item-event-series").text());
    evt.find(".match-item-event-series").remove();
    const dateLabel = clean($a.closest(".wf-card").prevAll(".wf-label").first().text());
    const timeLabel = clean($a.find(".match-item-time").text());
    const statsText = clean($a.find(".match-item-vod").first().text());
    matches.push({
      vlrMatchId: id,
      url: VLR_BASE + href,
      team1Name: t1.name,
      team2Name: t2.name,
      score1: t1.score,
      score2: t2.score,
      winner: t1.winner ? 1 : t2.winner ? 2 : null,
      status: statusFromText(ml.attr("class") ?? "", ml.find(".ml-status").text()),
      roundLabel: round,
      stageLabel: clean(evt.text()),
      dateLabel,
      timeLabel,
      startTimeApprox: listTimeToUtc(dateLabel, timeLabel),
      hasStats: /Map|Player/.test(statsText),
    });
  });
  return { event, matches };
}

// ---------------------------------------------------------------- match page

function parseStatRow($: cheerio.CheerioAPI, row: AnyNode, teamIndex: 1 | 2): VlrPlayerStat {
  const $r = $(row);
  const both = (col: string) => num($r.find(`[data-col="${col}"] .side.mod-both`).first().text());
  const link = $r.find(".ovw-player a").attr("href") ?? "";
  const agentImg = $r.find(".ovw-agents img").first();
  return {
    teamIndex,
    vlrPlayerId: link.match(/\/player\/(\d+)/)?.[1] ?? null,
    ign: clean($r.find(".ovw-player-name").text()),
    teamTag: clean($r.find(".ovw-player-tag").text()) || null,
    country: $r.find(".ovw-player .flag").attr("title") ?? null,
    agent: agentImg.attr("title") ?? agentImg.attr("alt") ?? null,
    rating: num($r.find('[data-col^="rating"] .side.mod-both').first().text()),
    acs: both("acs"),
    kills: both("kills"),
    deaths: both("deaths"),
    assists: both("assists"),
    kdDiff: both("kd-diff"),
    kast: both("kast"),
    adr: both("adr"),
    hsPct: both("hsp"),
    firstKills: both("fb"),
    firstDeaths: both("fd"),
  };
}

/** Legacy layout (table.wf-table-inset.mod-overview), kept as a fallback in case VLR rolls back. */
function parseLegacyTable($: cheerio.CheerioAPI, table: AnyNode, teamIndex: 1 | 2): VlrPlayerStat[] {
  const out: VlrPlayerStat[] = [];
  $(table).find("tbody tr").each((_, tr) => {
    const tds = $(tr).find("td").toArray();
    const cell = (i: number) => num($(tds[i]!).find(".mod-both").first().text() || $(tds[i]!).text());
    const link = $(tr).find("td.mod-player a").attr("href") ?? "";
    out.push({
      teamIndex,
      vlrPlayerId: link.match(/\/player\/(\d+)/)?.[1] ?? null,
      ign: clean($(tr).find("td.mod-player .text-of").first().text()),
      teamTag: clean($(tr).find("td.mod-player .ge-text-light").text()) || null,
      country: $(tr).find(".flag").attr("title") ?? null,
      agent: $(tr).find("td.mod-agents img").attr("title") ?? null,
      rating: cell(2), acs: cell(3), kills: cell(4), deaths: cell(5), assists: cell(6),
      kdDiff: cell(7), kast: cell(8), adr: cell(9), hsPct: cell(10), firstKills: cell(11), firstDeaths: cell(12),
    });
  });
  return out;
}

export function parseMatch(html: string): VlrMatch {
  const $ = cheerio.load(html);
  const canonical = $('link[rel="canonical"]').attr("href") ?? "";
  const vlrMatchId = canonical.match(/vlr\.gg\/(\d+)/)?.[1]
    ?? $(".vm-stats").attr("data-url")?.match(/^\/(\d+)\//)?.[1]
    ?? "";

  // Event / round
  const evLink = $("a.match-header-event");
  const evHref = evLink.attr("href") ?? "";
  const seriesText = clean(evLink.find(".match-header-event-series").text()); // "Playoffs: Upper Quarterfinals"
  const [stage, ...roundParts] = seriesText.split(":");
  const event = {
    vlrEventId: evHref.match(/\/event\/(\d+)/)?.[1] ?? null,
    slug: evHref.match(/\/event\/\d+\/([^/?#]+)/)?.[1] ?? null,
    name: clean(evLink.find("div > div").first().text()),
    stage: clean(stage) || null,
    round: clean(roundParts.join(":")) || null,
  };

  const startTime = vlrTsToUtc($(".match-header-date .moment-tz-convert").first().attr("data-utc-ts"));
  const patch = clean($(".match-header-date").text()).match(/Patch\s+([\d.]+)/)?.[1] ?? null;

  // Teams
  const teamRef = (sel: string): VlrTeamRef => {
    const a = $(sel);
    return {
      vlrTeamId: (a.attr("href") ?? "").match(/\/team\/(\d+)/)?.[1] ?? null,
      name: clean(a.find(".wf-title-med").text()),
      tag: null,
    };
  };
  const team1 = teamRef("a.match-header-link.mod-1");
  const team2 = teamRef("a.match-header-link.mod-2");
  const tags = $(".vlr-rounds-tag").toArray().slice(0, 2).map((el) => clean($(el).text()));
  team1.tag = tags[0] ?? null;
  team2.tag = tags[1] ?? null;

  // Header score / status / best-of
  const vs = $(".match-header-vs-score").first();
  const scoreSpans = vs.find(".sp-hide > span").not(".match-header-vs-score-colon").toArray();
  const score1 = num($(scoreSpans[0]!).text());
  const score2 = num($(scoreSpans[1]!).text());
  const notes = vs.find(".match-header-vs-note").toArray().map((el) => ({
    cls: $(el).attr("class") ?? "",
    text: clean($(el).text()),
    live: $(el).is(".mod-live") || $(el).find(".mod-live").length > 0,
  }));
  let status: Status = "upcoming";
  if (notes.some((n) => n.live)) status = "live";
  else if (notes.some((n) => /^final$/i.test(n.text))) status = "finished";
  const bo = notes.map((n) => n.text.match(/Bo(\d)/i)?.[1]).find(Boolean);
  const bestOf = bo ? Number(bo) : null;
  const vetoNote = clean($(".match-header-note").text()) || null;

  // Streams & VODs
  const streams: VlrStream[] = [];
  $(".sm-pane-streams .sm-btn").each((_, el) => {
    const url = $(el).find("a.sm-ext").attr("href");
    if (!url) return;
    streams.push({
      name: clean($(el).find(".sm-name").text()),
      platform: $(el).attr("data-site") ?? "other",
      url,
      official: $(el).attr("data-type") === "broadcast",
    });
  });
  const vods: VlrMatch["vods"] = [];
  $(".sm-pane-vods .sm-vod").each((_, el) => {
    const url = $(el).find("a.sm-ext").attr("href");
    if (!url) return;
    const n = clean($(el).find(".sm-vod-num").text());
    const name = clean($(el).find(".sm-vod-name").text());
    vods.push({ label: n ? `Map ${n}${name ? ` ${name}` : ""}` : clean($(el).find(".sm-body").text()), url });
  });

  // Maps: the games nav gives order, name, live/disabled flags; each played/known game has a .vm-stats-game block.
  const nav = new Map<string, { order: number; live: boolean; disabled: boolean; name: string }>();
  $(".vm-stats-gamesnav-item").each((_, el) => {
    const id = $(el).attr("data-game-id");
    if (!id || id === "all") return;
    const orderText = clean($(el).find("span").first().text());
    const name = clean($(el).text()).replace(/^\d+\s*/, "");
    nav.set(id, {
      order: Number(orderText) || nav.size + 1,
      live: $(el).hasClass("mod-live"),
      disabled: $(el).attr("data-disabled") === "1" || $(el).hasClass("mod-disabled"),
      name,
    });
  });

  const maps: VlrMap[] = [];
  $(".vm-stats-game").each((idx, el) => {
    const gameId = $(el).attr("data-game-id");
    if (!gameId || gameId === "all") return;
    const header = $(el).find(".vm-stats-game-header");
    const teamsH = header.find(".team").toArray();
    const sc = (i: number) => $(teamsH[i]!).find(".score");
    const s1 = num(sc(0).text());
    const s2 = num(sc(1).text());
    const won1 = sc(0).hasClass("mod-win");
    const won2 = sc(1).hasClass("mod-win");
    const mapNameEl = header.find(".map-name").clone();
    const picked = mapNameEl.find(".picked");
    const pickedBy: VlrMap["pickedBy"] = picked.hasClass("mod-1") ? 1 : picked.hasClass("mod-2") ? 2 : null;
    mapNameEl.find(".picked").remove();
    const navInfo = nav.get(gameId);
    const mapName = clean(mapNameEl.text()) || navInfo?.name || "";
    const duration = clean(header.find(".map-duration").text());

    let mapStatus: Status;
    if (won1 || won2) mapStatus = "finished";
    else if (navInfo?.live) mapStatus = "live";
    else if (status === "finished") mapStatus = "finished";
    else mapStatus = "upcoming";

    // Player tables: new layout (.ovw-table, one per team) or legacy (table.wf-table-inset.mod-overview)
    let players: VlrPlayerStat[] = [];
    const ovw = $(el).find(".ovw-table").toArray();
    if (ovw.length >= 2) {
      ovw.slice(0, 2).forEach((tbl, ti) => {
        $(tbl).find(".ovw-row").not(".mod-head").each((_, row) => {
          players.push(parseStatRow($, row, (ti + 1) as 1 | 2));
        });
      });
    } else {
      const legacy = $(el).find("table.wf-table-inset.mod-overview").toArray();
      legacy.slice(0, 2).forEach((tbl, ti) => players.push(...parseLegacyTable($, tbl, (ti + 1) as 1 | 2)));
    }
    // Drop placeholder rows (no name) and, for not-yet-played maps, rows with no numbers.
    players = players.filter((p) => p.ign && (mapStatus !== "upcoming" || p.acs !== null));

    maps.push({
      vlrGameId: gameId,
      order: navInfo?.order ?? idx + 1,
      mapName,
      score1: mapStatus === "upcoming" ? null : s1,
      score2: mapStatus === "upcoming" ? null : s2,
      pickedBy,
      status: mapStatus,
      duration: duration && duration !== "-" ? duration : null,
      players,
    });
  });

  // Decider: a played map nobody picked, when the veto note says "<map> remains".
  const remains = vetoNote?.match(/([A-Za-z]+) remains/)?.[1];
  for (const m of maps) if (m.pickedBy === null && remains && m.mapName === remains) m.pickedBy = "decider";
  maps.sort((a, b) => a.order - b.order);

  return {
    vlrMatchId,
    url: canonical || `${VLR_BASE}/${vlrMatchId}`,
    event,
    startTime,
    patch,
    team1,
    team2,
    score1,
    score2,
    status,
    bestOf,
    vetoNote,
    streams,
    vods,
    maps,
  };
}

// ---------------------------------------------------------------- fetchers

/** Cache TTLs: live data goes stale fast, finished matches basically never change. */
export const TTL = { eventList: 10 * 60, matchLive: 60, matchUpcoming: 15 * 60, matchFinished: 7 * 24 * 3600 };

export async function fetchEventMatches(
  eventInput: string,
  opts: Partial<FetchOptions> = {},
): Promise<{ event: VlrEventInfo; matches: VlrEventMatchItem[] }> {
  const id = parseEventId(eventInput);
  const slug = eventInput.match(/event\/(?:matches\/)?\d+\/([^/?#]+)/)?.[1];
  const url = `${VLR_BASE}/event/matches/${id}/${slug ? slug + "/" : ""}?series_id=all`;
  const { body } = await politeFetch(url, { ttlSeconds: TTL.eventList, ...opts });
  const parsed = parseEventMatches(body);
  if (!parsed.event.vlrEventId) parsed.event.vlrEventId = id;
  return parsed;
}

export async function fetchMatch(
  matchInput: string,
  opts: Partial<FetchOptions> & { knownStatus?: Status } = {},
): Promise<VlrMatch> {
  const id = parseMatchId(matchInput);
  const ttl =
    opts.knownStatus === "finished" ? TTL.matchFinished
    : opts.knownStatus === "live" ? TTL.matchLive
    : TTL.matchUpcoming;
  const { body } = await politeFetch(`${VLR_BASE}/${id}`, { ttlSeconds: ttl, ...opts });
  const m = parseMatch(body);
  if (!m.vlrMatchId) m.vlrMatchId = id;
  return m;
}
