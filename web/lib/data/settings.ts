import { cache } from 'react';
import {
  defaultHomeTop, HOME_TOP_KEY, readHomeTop, readSettings, SETTINGS_SLUG, withLegacyImage, type HomeTop, type SiteSettings,
} from '../site-settings';
import { COMMUNITY } from '../site';
import { createPublicSupabase } from '../supabase/server';

/** Legacy settings (teams row; {} when Supabase is not configured or the row does not exist). */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  const sb = createPublicSupabase();
  if (!sb) return {};
  try {
    const { data, error } = await sb.from('teams').select('data').eq('slug', SETTINGS_SLUG).maybeSingle<{ data: unknown }>();
    if (error) throw error;
    return readSettings(data?.data);
  } catch (e) {
    console.warn(`! サイト設定を読めませんでした: ${(e as Error).message}`);
    return {};
  }
});

export const HOME_TOP_DEFAULT = (): HomeTop => defaultHomeTop(COMMUNITY.discord);

// ---------------------------------------------------------------- dev store (next dev only)
// DEV_SITE_FIXTURE=1 (never in a build / on Vercel): /admin/site saves into this process's memory instead of
// Supabase, so the editor and the home page can be tried locally without a project.
export const siteFixture = () => process.env.NODE_ENV !== 'production' && process.env.DEV_SITE_FIXTURE === '1';
const store = globalThis as typeof globalThis & { __vctfanHomeTop?: unknown };
export const fixtureHomeTop = {
  get: () => store.__vctfanHomeTop ?? null,
  set: (v: unknown) => {
    store.__vctfanHomeTop = v;
  },
};

export interface HomeTopState {
  top: HomeTop;
  /** where `top` came from */
  source: 'saved' | 'legacy' | 'default';
  /** public.site_settings is missing (migration 0010 not applied) */
  tableMissing: boolean;
}

/**
 * The home page's first screen: site_settings.home_top, else the built-in screen (with the legacy uploaded
 * image when there is one). Never throws.
 */
export const getHomeTop = cache(async (): Promise<HomeTopState> => {
  const base = HOME_TOP_DEFAULT();
  if (siteFixture()) {
    const v = fixtureHomeTop.get();
    return { top: readHomeTop(v, base), source: v ? 'saved' : 'default', tableMissing: false };
  }
  const sb = createPublicSupabase();
  if (!sb) return { top: base, source: 'default', tableMissing: false };
  let tableMissing = false;
  try {
    const { data, error } = await sb.from('site_settings').select('value, updated_at').eq('key', HOME_TOP_KEY).maybeSingle<{ value: unknown; updated_at: string }>();
    if (error) throw error;
    if (data?.value && typeof data.value === 'object') {
      const top = readHomeTop({ ...(data.value as object), updated_at: data.updated_at }, base);
      if (top !== base) return { top, source: 'saved', tableMissing };
      console.warn('! トップ画面の設定が壊れているため、はじめの内容を表示します');
    }
  } catch (e) {
    const err = e as { code?: string; message?: string };
    tableMissing = err.code === '42P01' || err.code === 'PGRST205' || /does not exist|Could not find the table/i.test(err.message || '');
    if (!tableMissing) console.warn(`! トップ画面の設定を読めませんでした: ${err.message}`);
  }
  const legacy = (await getSiteSettings()).home_hero;
  return legacy ? { top: withLegacyImage(base, legacy), source: 'legacy', tableMissing } : { top: base, source: 'default', tableMissing };
});
