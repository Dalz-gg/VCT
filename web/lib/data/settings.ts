import { cache } from 'react';
import { readSettings, SETTINGS_SLUG, type SiteSettings } from '../site-settings';
import { createPublicSupabase } from '../supabase/server';

/** Settings from /admin/site ({} when Supabase is not configured or the row does not exist yet). */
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
