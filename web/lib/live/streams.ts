// Stream / VOD URLs → platform, label and embeddable player URL. Pure (unit-tested).
import type { Stream } from './types.ts';

export interface StreamInfo {
  platform: 'twitch' | 'youtube' | 'other';
  url: string;
  /** short label for tabs / buttons, e.g. "Twitch valorant_jpn" */
  label: string;
  /** player URL without the Twitch parent parameter (added in the browser: it must be the current host) */
  embed: string | null;
}

const TWITCH_RESERVED = new Set(['directory', 'videos', 'settings', 'p', 'search', 'downloads', 'jobs', 'turbo']);

export function parseStreamUrl(raw: string, name = ''): StreamInfo | null {
  let u: URL;
  try {
    u = new URL(String(raw || '').trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  u.protocol = 'https:';
  const host = u.hostname.replace(/^(www|m)\./, '').toLowerCase();
  const parts = u.pathname.split('/').filter(Boolean);
  const url = u.toString();
  if (host === 'twitch.tv' || host === 'player.twitch.tv') {
    if (host === 'player.twitch.tv') {
      const ch = u.searchParams.get('channel');
      const vid = u.searchParams.get('video');
      if (ch) return { platform: 'twitch', url: `https://www.twitch.tv/${ch}`, label: name || `Twitch ${ch}`, embed: `https://player.twitch.tv/?channel=${encodeURIComponent(ch)}` };
      if (vid) return { platform: 'twitch', url, label: name || 'Twitch VOD', embed: `https://player.twitch.tv/?video=${encodeURIComponent(vid)}` };
      return null;
    }
    if (parts[0] === 'videos' && /^\d+$/.test(parts[1] || '')) {
      return { platform: 'twitch', url, label: name || 'Twitch VOD', embed: `https://player.twitch.tv/?video=v${parts[1]}` };
    }
    const ch = parts[0];
    if (ch && /^[a-zA-Z0-9_]{2,25}$/.test(ch) && !TWITCH_RESERVED.has(ch.toLowerCase())) {
      if (parts[1] === 'video' && /^\d+$/.test(parts[2] || '')) {
        return { platform: 'twitch', url, label: name || 'Twitch VOD', embed: `https://player.twitch.tv/?video=v${parts[2]}` };
      }
      return { platform: 'twitch', url: `https://www.twitch.tv/${ch}`, label: name || `Twitch ${ch}`, embed: `https://player.twitch.tv/?channel=${encodeURIComponent(ch.toLowerCase())}` };
    }
    return { platform: 'twitch', url, label: name || 'Twitch', embed: null };
  }
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    let id: string | null = null;
    if (host === 'youtu.be') id = parts[0] || null;
    else if (parts[0] === 'watch') id = u.searchParams.get('v');
    else if (['live', 'embed', 'shorts'].includes(parts[0]) && parts[1] && parts[1] !== 'live_stream') id = parts[1];
    if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
      return { platform: 'youtube', url, label: name || 'YouTube', embed: `https://www.youtube.com/embed/${id}` };
    }
    const ch = parts[0] === 'channel' ? parts[1] : parts[0] === 'embed' && parts[1] === 'live_stream' ? u.searchParams.get('channel') : null;
    if (ch && /^UC[a-zA-Z0-9_-]{20,24}$/.test(ch)) {
      return { platform: 'youtube', url, label: name || 'YouTube', embed: `https://www.youtube.com/embed/live_stream?channel=${ch}` };
    }
    // @handle / c/… : no stable embed without the channel id → link only
    const handle = parts[0]?.startsWith('@') ? parts[0] : '';
    return { platform: 'youtube', url, label: name || (handle ? `YouTube ${handle}` : 'YouTube'), embed: null };
  }
  return { platform: 'other', url, label: name || host, embed: null };
}

/** Normalises a jsonb streams value ([{name, platform, url}] or ["url"]) → parsed list (invalid ones dropped, deduped). */
export function streamList(x: unknown): StreamInfo[] {
  const out: StreamInfo[] = [];
  const seen = new Set<string>();
  for (const s of Array.isArray(x) ? x : []) {
    const raw = typeof s === 'string' ? s : s && typeof s === 'object' ? String((s as Stream).url || '') : '';
    const name = s && typeof s === 'object' ? String((s as Stream).name || '') : '';
    const info = parseStreamUrl(raw, name);
    if (!info || seen.has(info.url)) continue;
    seen.add(info.url);
    out.push(info);
  }
  return out;
}

/** The match's own streams, else the tournament defaults. */
export function matchStreams(matchStreams: unknown, tournamentStreams: unknown): StreamInfo[] {
  const own = streamList(matchStreams);
  return own.length ? own : streamList(tournamentStreams);
}

/** Twitch requires parent=<embedding host>; YouTube does not. */
export function embedSrc(s: StreamInfo, host: string, opts: { autoplay?: boolean; muted?: boolean } = {}): string | null {
  // ブラウザはミュートでないと自動再生しない。タップで再生したときは音あり(muted:false)。
  const muted = opts.muted ?? true;
  if (!s.embed) return null;
  if (s.platform === 'twitch') {
    const h = (host || 'localhost').replace(/:\d+$/, '');
    return `${s.embed}&parent=${encodeURIComponent(h)}&autoplay=${opts.autoplay ? 'true' : 'false'}&muted=${muted ? 'true' : 'false'}`;
  }
  return `${s.embed}${s.embed.includes('?') ? '&' : '?'}autoplay=${opts.autoplay ? 1 : 0}&mute=${muted ? 1 : 0}&playsinline=1`;
}

/** textarea lines ("name | url" or just "url") ⇄ jsonb list, for the admin forms. */
export function streamsFromText(text: string): { ok: true; list: Stream[] } | { ok: false; error: string } {
  const list: Stream[] = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const m = t.match(/^(.*?)\s*\|\s*(https?:\/\/\S+)$/);
    const name = m ? m[1].trim() : '';
    const url = m ? m[2] : t;
    const info = parseStreamUrl(url, name);
    if (!info) return { ok: false, error: `URL として読めません：${t.slice(0, 60)}` };
    list.push({ name: name || info.label, platform: info.platform, url: info.url });
  }
  return { ok: true, list };
}

export function streamsToText(x: unknown): string {
  return (Array.isArray(x) ? x : [])
    .map((s) => (typeof s === 'string' ? s : s && typeof s === 'object' ? `${(s as Stream).name ? `${(s as Stream).name} | ` : ''}${(s as Stream).url}` : ''))
    .filter(Boolean)
    .join('\n');
}
