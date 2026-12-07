'use client';
// Stream / VOD player: Twitch (parent = this host, added in the browser) or YouTube, embedded and played on this page
// only; tabs when there are several. Under the player, a small 「アプリで開く」 row of app icons (YouTube / Twitch).
// autoload=false: a poster with a 「ここで再生する」 button (no third-party iframe until the visitor asks for it).
import { useEffect, useState } from 'react';
import { embedSrc, type StreamInfo } from '@/lib/live/streams';
import { PlatformIcon } from './PlatformIcon';

const PLATFORM: Record<string, string> = { twitch: 'Twitch', youtube: 'YouTube', other: '配信' };

/** Round app icons that open the stream in the YouTube / Twitch app (the https URL opens the app on phones). */
function AppRow({ streams }: { streams: StreamInfo[] }) {
  const multi = (p: string) => streams.filter((y) => y.platform === p).length > 1;
  return (
    <div className="sp-apps">
      <span className="sp-apps-l">アプリで開く</span>
      <span className="sp-apps-i">
        {streams.map((x) => (
          <a
            key={x.url}
            className={`sp-app sp-app--${x.platform}`}
            href={x.url}
            target="_blank"
            rel="noopener"
            aria-label={`${PLATFORM[x.platform] || '配信'}のアプリで開く：${x.label}`}
            title={multi(x.platform) ? x.label : `${PLATFORM[x.platform] || '配信'}で開く`}
          >
            <PlatformIcon p={x.platform} />
          </a>
        ))}
      </span>
    </div>
  );
}

export function StreamPlayer({ streams, autoload = true, title = '配信' }: { streams: StreamInfo[]; autoload?: boolean; title?: string }) {
  const first = Math.max(0, streams.findIndex((s) => s.embed));
  const [i, setI] = useState(first);
  const [host, setHost] = useState<string | null>(null);
  const [on, setOn] = useState(autoload);
  useEffect(() => setHost(window.location.hostname), []);
  if (!streams.length) return null;
  const playable = streams.filter((x) => x.embed);
  const s = playable.length ? streams[Math.min(i, streams.length - 1)] : streams[0];
  const src = host && on && s.embed ? embedSrc(s, host, { autoplay: true, muted: autoload }) : null;
  return (
    <div className="sp">
      {playable.length > 1 ? (
        <div className="sp-tabs" role="tablist" aria-label="配信の切り替え">
          {streams.map((x, j) =>
            x.embed ? (
              <button key={x.url} type="button" role="tab" aria-selected={j === i} className="sp-tab" onClick={() => setI(j)}>
                <span className={`sp-pf sp-pf--${x.platform}`} aria-hidden="true" />
                {streams.filter((y) => y.platform === x.platform).length > 1 ? x.label : PLATFORM[x.platform] || x.label}
              </button>
            ) : null,
          )}
        </div>
      ) : null}
      <div className="sp-frame">
        {src ? (
          <iframe
            key={src}
            src={src}
            title={`${title}：${s.label}`}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture; keyboard-map"
            allowFullScreen
            loading={autoload ? undefined : 'lazy'}
          />
        ) : (
          <div className="sp-poster">
            <span className="sp-poster-pf">{PLATFORM[s.platform] || '配信'}</span>
            {s.embed ? (
              <button type="button" className="sp-play" onClick={() => setOn(true)} disabled={!host} aria-label={`ここで再生する：${s.label}`}>
                <span className="sp-play-i" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
                </span>
                <span>ここで再生する</span>
              </button>
            ) : (
              <p className="sp-poster-note">この配信はページ内で再生できません。下のアイコンから開けます。</p>
            )}
          </div>
        )}
      </div>
      <AppRow streams={streams} />
    </div>
  );
}
