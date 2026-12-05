'use client';
// Stream player: Twitch (parent = this host, added in the browser) or YouTube embed, tabs when there are several
// streams. Streams without an embeddable URL (e.g. a YouTube @handle) show an "open" panel instead.
// autoload=false: a poster with a 「再生する」 button (no third-party iframe until the visitor asks for it).
import { useEffect, useState } from 'react';
import { embedSrc, type StreamInfo } from '@/lib/live/streams';

const PLATFORM: Record<string, string> = { twitch: 'Twitch', youtube: 'YouTube', other: '配信' };

export function StreamPlayer({ streams, autoload = true, title = '配信' }: { streams: StreamInfo[]; autoload?: boolean; title?: string }) {
  const first = Math.max(0, streams.findIndex((s) => s.embed));
  const [i, setI] = useState(first);
  const [host, setHost] = useState<string | null>(null);
  const [on, setOn] = useState(autoload);
  useEffect(() => setHost(window.location.hostname), []);
  if (!streams.length) return null;
  // nothing embeddable (e.g. a YouTube @handle): plain link buttons instead of an empty player
  if (!streams.some((x) => x.embed)) {
    return (
      <div className="btns sp-links">
        {streams.map((x) => (
          <a key={x.url} className="btn btn--sm" href={x.url} target="_blank" rel="noopener">
            {x.label} <span aria-hidden="true">↗</span>
          </a>
        ))}
      </div>
    );
  }
  const s = streams[Math.min(i, streams.length - 1)];
  const src = host && on ? embedSrc(s, host, { autoplay: true, muted: autoload }) : null;
  return (
    <div className="sp">
      {streams.length > 1 ? (
        <div className="sp-tabs" role="tablist" aria-label="配信の切り替え">
          {streams.map((x, j) => (
            <button key={x.url} type="button" role="tab" aria-selected={j === i} className="sp-tab" onClick={() => setI(j)}>
              <span className={`sp-pf sp-pf--${x.platform}`} aria-hidden="true" />
              {streams.filter((y) => y.platform === x.platform).length > 1 ? x.label : PLATFORM[x.platform] || x.label}
            </button>
          ))}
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
            loading={autoload ? undefined : "lazy"}
          />
        ) : (
          <div className="sp-poster">
            <span className="sp-poster-pf">{PLATFORM[s.platform] || '配信'}</span>
            {s.embed && host && !on ? (
              <button type="button" className="btn btn--sm btn--solid" onClick={() => setOn(true)}>
                ここで再生する <span aria-hidden="true">▶</span>
              </button>
            ) : null}
            <a className="btn btn--sm" href={s.url} target="_blank" rel="noopener">
              {PLATFORM[s.platform] || '配信ページ'}で開く <span aria-hidden="true">↗</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
