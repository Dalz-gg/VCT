// data/tournaments.json — extra info for a tournament page (/live/<slug>): who is in it and why, the basic facts,
// open questions and sources. Matches / schedule / results stay in Supabase.
import type { FactStatus } from '../types';
import { readJSON } from './source';

export interface TournamentFact { k: string; v: string; status?: FactStatus; url?: string }
export interface TournamentPhase { name: string; when?: string; text: string; status?: FactStatus }
export interface TournamentTeam {
  name: string;
  slug?: string;
  region?: string;
  league?: string;
  /** tournaments.stages[].key (group) */
  group?: string;
  /** 招待 / 予選通過 / 代替出場 … */
  entry?: string;
  note?: string;
  status?: FactStatus;
  /** Japanese team: highlighted */
  jp?: boolean;
}
export interface TournamentExtra {
  kicker?: string;
  lead?: string;
  facts?: TournamentFact[];
  format?: TournamentPhase[];
  groups?: { key: string; label: string }[];
  teams?: TournamentTeam[];
  notes?: { status?: FactStatus; text: string }[];
  sources?: { name: string; url: string }[];
}

export async function getTournamentExtra(slug: string): Promise<TournamentExtra | null> {
  const all = readJSON<Record<string, TournamentExtra>>('tournaments.json');
  const x = all && slug !== '_comment' ? all[slug] : null;
  return x && typeof x === 'object' ? x : null;
}
