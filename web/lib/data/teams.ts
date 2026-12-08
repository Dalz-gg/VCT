import { cache } from 'react';
import { createPublicSupabase } from '../supabase/server';
import type { PacificPartners, Team } from '../types';
import { readJSON, readJSONDir } from './source';

const RESERVED = ['index', 'pacific', 'japan'];

/** Teams from the JSON files (data/teams/*.json), by slug. */
function fileTeams(): Map<string, Team> {
  const map = new Map<string, Team>();
  for (const [base, t] of readJSONDir<Team>('teams')) {
    const slug = String(t.slug || base).toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(slug) || RESERVED.includes(slug)) {
      console.warn(`! slug が不正です: data/teams/${base}.json`);
      continue;
    }
    map.set(slug, { ...t, slug, name: t.name || slug });
  }
  return map;
}

/** The JSON-file version of a team (the admin editor's 「元に戻す」). */
export function getFileTeam(slug: string): Team | null {
  return fileTeams().get(slug) ?? null;
}

/**
 * Teams edited in /admin/teams: rows of public.teams whose data carries `_admin` (set by the editor).
 * Rows without it are the old seed copy and are ignored, so the JSON files stay the source until a team is edited.
 */
const adminEdits = cache(async (): Promise<Map<string, Team>> => {
  const out = new Map<string, Team>();
  const sb = createPublicSupabase();
  if (!sb) return out;
  try {
    const { data, error } = await sb.from('teams').select('slug, data');
    if (error) throw error;
    for (const r of (data || []) as { slug: string; data: Team & { _admin?: unknown } }[]) {
      if (r?.data && typeof r.data === 'object' && r.data._admin) out.set(r.slug, r.data);
    }
  } catch (e) {
    console.warn(`! teams を Supabase から読めませんでした: ${(e as Error).message}`);
  }
  return out;
});

/** All teams, sorted by slug: the JSON files, with the admin's edits on top. */
export const getTeams = cache(async (): Promise<Team[]> => {
  const map = fileTeams();
  for (const [slug, t] of await adminEdits()) {
    if (map.has(slug)) map.set(slug, { ...t, slug, name: t.name || map.get(slug)!.name });
  }
  return [...map.values()].sort((a, b) => a.slug.localeCompare(b.slug));
});

export async function getTeam(slug: string): Promise<Team | null> {
  return (await getTeams()).find((t) => t.slug === slug) ?? null;
}

/** data/pacific-partners.json (the 8 partner teams, in display order). */
export async function getPacificPartners(): Promise<PacificPartners | null> {
  return readJSON<PacificPartners>('pacific-partners.json');
}
