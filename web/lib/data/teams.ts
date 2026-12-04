import type { PacificPartners, Team } from '../types';
import { readJSON, readJSONDir } from './source';

const RESERVED = ['index', 'pacific', 'japan'];

/** All teams (data/teams/*.json), sorted by slug. */
export async function getTeams(): Promise<Team[]> {
  const map = new Map<string, Team>();
  for (const [base, t] of readJSONDir<Team>('teams')) {
    const slug = String(t.slug || base).toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(slug) || RESERVED.includes(slug)) {
      console.warn(`! slug が不正です: data/teams/${base}.json`);
      continue;
    }
    map.set(slug, { ...t, slug, name: t.name || slug });
  }
  return [...map.values()].sort((a, b) => a.slug.localeCompare(b.slug));
}

export async function getTeam(slug: string): Promise<Team | null> {
  return (await getTeams()).find((t) => t.slug === slug) ?? null;
}

/** data/pacific-partners.json (the 8 partner teams, in display order). */
export async function getPacificPartners(): Promise<PacificPartners | null> {
  return readJSON<PacificPartners>('pacific-partners.json');
}
