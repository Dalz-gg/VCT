/**
 * Upsert a NormalizedBundle into Supabase via PostgREST (no SDK dependency).
 * Requires SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.
 * Relies on the unique constraints in supabase/migrations/0001_init.sql:
 *   tournaments(source, source_id), matches(source, source_id), match_maps(match_id, map_order),
 *   players(source_id), player_map_stats(match_map_id, player_id)
 */
import type { NormalizedBundle } from "./normalize.ts";

export function supabaseEnv(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url: url.replace(/\/$/, ""), key } : null;
}

type Row = Record<string, unknown>;

async function rest(env: { url: string; key: string }, method: string, path: string, body?: unknown): Promise<Row[]> {
  const res = await fetch(`${env.url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: env.key,
      Authorization: `Bearer ${env.key}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Supabase ${method} ${path}: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return text ? (JSON.parse(text) as Row[]) : [];
}

const upsert = (env: { url: string; key: string }, table: string, onConflict: string, rows: Row[]) =>
  rows.length ? rest(env, "POST", `${table}?on_conflict=${onConflict}`, rows) : Promise.resolve([]);

/** Drop loader-only "_" keys and stamp updated_at. */
const strip = (r: object, now: string): Row =>
  Object.fromEntries([...Object.entries(r).filter(([k]) => !k.startsWith("_")), ["updated_at", now]]);

const inList = (vals: string[]) => `in.(${vals.map((v) => `"${v.replace(/"/g, "")}"`).join(",")})`;

export async function upsertBundle(b: NormalizedBundle): Promise<Record<string, number>> {
  const env = supabaseEnv();
  if (!env) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set");
  const now = new Date().toISOString();

  // 1. tournaments
  const tRows = await upsert(env, "tournaments", "source,source_id", b.tournaments.map((t) => strip(t, now)));
  const tournamentId = new Map(tRows.map((r) => [String(r.source_id), r.id]));
  const missingT = [...new Set(b.matches.map((m) => m._tournament_source_id))].filter((s) => s && !tournamentId.has(s));
  if (missingT.length) {
    for (const r of await rest(env, "GET", `tournaments?select=id,source_id&source=eq.vlr&source_id=${inList(missingT)}`)) {
      tournamentId.set(String(r.source_id), r.id);
    }
  }

  // 2. matches
  const mRows = await upsert(env, "matches", "source,source_id",
    b.matches.map((m) => ({ ...strip(m, now), tournament_id: tournamentId.get(m._tournament_source_id) ?? null })));
  const matchId = new Map(mRows.map((r) => [String(r.source_id), r.id]));

  // 3. match_maps
  const mmRows = await upsert(env, "match_maps", "match_id,map_order",
    b.match_maps.filter((mm) => matchId.has(mm._match_source_id))
      .map((mm) => ({ ...strip(mm, now), match_id: matchId.get(mm._match_source_id) })));
  const mapId = new Map(mmRows.map((r) => [`${r.match_id}:${r.map_order}`, r.id]));

  // 4. players (never overwrite `name`, which we do not scrape)
  const pRows = await upsert(env, "players", "source_id",
    b.players.map(({ name: _n, ...p }) => strip(p, now)));
  const playerId = new Map(pRows.map((r) => [String(r.source_id), r.id]));

  // 5. player_map_stats
  const sRows = await upsert(env, "player_map_stats", "match_map_id,player_id",
    b.player_map_stats.flatMap((s) => {
      const mm = mapId.get(`${matchId.get(s._match_source_id)}:${s._map_order}`);
      const pid = playerId.get(s._player_source_id);
      return mm && pid ? [{ ...strip(s, now), match_map_id: mm, player_id: pid }] : [];
    }));

  return {
    tournaments: tRows.length, matches: mRows.length, match_maps: mmRows.length,
    players: pRows.length, player_map_stats: sRows.length,
  };
}
