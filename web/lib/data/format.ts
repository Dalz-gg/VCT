import type { Credits, Format } from '../types';
import { readJSON } from './source';

/** data/format.json (the VCT 2027 format page, 5 chapters). */
export async function getFormat(): Promise<Format | null> {
  return readJSON<Format>('format.json');
}

/** data/credits.json (site-wide photos and their licences). */
export async function getCredits(): Promise<Credits> {
  return readJSON<Credits>('credits.json') || { images: [] };
}
