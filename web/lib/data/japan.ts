import type { Japan, JapanHistory } from '../types';
import { readJSON } from './source';

/** data/japan.json (Japan qualifier: path, slots, invited teams, team list). */
export async function getJapan(): Promise<Japan | null> {
  const j = readJSON<Japan>('japan.json');
  return j && typeof j === 'object' && !Array.isArray(j) ? j : null;
}

/** data/japan-history.json (timeline of the Japanese scene). */
export async function getJapanHistory(): Promise<JapanHistory | null> {
  const h = readJSON<JapanHistory>('japan-history.json');
  return h && typeof h === 'object' && Array.isArray(h.events) ? h : null;
}
