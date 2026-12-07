'use client';
// Stream / VOD player: Twitch (parent = this host, added in the browser) or YouTube, always embedded and played on
// this page. Above it: stream tabs (when several) and, on the right, small square app buttons (YouTube / Twitch)
// that open the stream in the app. autoplay = start playing by itself (muted; live matches only).
import { useEffect, useState } from 'react';
import { embedSrc, type StreamInfo } from '@/lib/live/streams';
import { PlatformIcon } from './PlatformIcon';

const PLATFORM: Record<string, string> = { twitch: 'Twitch', youtube: 'YouTube', other: '配信' };

export function StreamPlayer({ streams, autoload = false, title = '配信' }: { streams: StreamInfo[]; autoload?: boolean; title?: string }) {
  const first = Math.max(0, streams.findIndex((s) => s.embed));
  const [i, setI] = useState(first);
  const [host, setHost] = useState<string | null>(null);
  useEffect(() => setHost(window.location.hostname), []);
  if (!streams.length) return null;
  const playable = streams.filter((x) => x.embed);
  const s = streams[Math.min(i, streams.length - 1)];
  const src = host && s.embed ? embedSrc(s, host, { autoplay: autoload, muted: autoload }) : null;
  const seen = new Set<string>();
  const apps = streams.filter((x) => (seen.has(x.url) ? false : (seen.add(x.url), true)));
  const multi = (p: string) => streams.filter((y) => y.platform === p).length > 1;
  return (
    <div className="sp">
      <div className="sp-bar">
        {playable.length > 1 ? (
          <div className="sp-tabs" role="tablist" aria-label="配信の切り替え">
            {streams.map((x, j) =>
              x.embed ? (
                <button key={x.url} type="button" role="tab" aria-selected={j === i} className="sp-tab" onClick={() => setI(j)}>
                  <span className={`sp-pf sp-pf--${x.platform}`} aria-hidden="true" />
                  {multi(x.platform) ? x.label : PLATFORM[x.platform] || x.label}
                </button>
              ) : null,
            )}
          </div>
        ) : null}
        <div className="sp-apps">
          {apps.map((x) => (
            <a
              key={x.url}
              className={`sp-app sp-app--${x.platform}`}
              href={x.url}
              target="_blank"
              rel="noopener"
              aria-label={`${PLATFORM[x.platform] || '配信ページ'}で開く：${x.label}`}
              title={multi(x.platform) ? x.label : `${PLATFORM[x.platform] || '配信ページ'}で開く`}
            >
              <PlatformIcon p={x.platform} />
            </a>
          ))}
        </div>
      </div>
      <div className="sp-frame">
        {src ? (
          <iframe
            key={src}
            src={src}
            title={`${title}：${s.label}`}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture; keyboard-map"
            allowFullScreen
          />
        ) : (
          <div className="sp-poster">
            <span className="sp-poster-pf">{PLATFORM[s.platform] || '配信'}</span>
            {s.embed ? null : <p className="sp-poster-note">この配信はページ内で再生できません。右上のボタンから開けます。</p>}
          </div>
        )}
      </div>
    </div>
  );
}
