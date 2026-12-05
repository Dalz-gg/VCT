'use client';
// Mobile bracket: one round at a time, chosen with chips grouped by side (アッパー / ローワー / 決勝).
// Without JS (and before hydration) every round is listed in order.
import { useEffect, useState, type ReactNode } from 'react';

export interface RoundTab {
  key: string;
  label: string;
  live: boolean;
  done: boolean;
}
export interface RoundGroup {
  key: string;
  label: string;
  rounds: RoundTab[];
}

export function RoundSwitcher({ groups, panels, initial, titles }: { groups: RoundGroup[]; panels: Record<string, ReactNode>; initial: string; titles: Record<string, string> }) {
  const [cur, setCur] = useState(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const keys = groups.flatMap((g) => g.rounds.map((r) => r.key));
  const idx = keys.indexOf(cur);
  return (
    <div className={`rs${ready ? ' is-ready' : ''}`}>
      {ready ? (
        <div className="rs-nav" role="tablist" aria-label="ラウンドの切り替え">
          {groups.map((g) => (
            <div key={g.key} className="rs-group">
              <span className="rs-side">{g.label}</span>
              <div className="rs-chips">
                {g.rounds.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    role="tab"
                    aria-selected={cur === r.key}
                    aria-controls={`rs-${r.key}`}
                    className={`rs-chip${r.done ? ' is-done' : ''}`}
                    onClick={() => setCur(r.key)}
                  >
                    {r.live ? <i className="rs-live" aria-label="LIVE" /> : null}
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {keys.map((k) => (
        <section key={k} id={`rs-${k}`} className="rs-panel" role={ready ? 'tabpanel' : undefined} hidden={ready && k !== cur} aria-label={titles[k]}>
          <h3 className="rs-title">{titles[k]}</h3>
          {panels[k]}
        </section>
      ))}
      {ready && keys.length > 1 ? (
        <div className="rs-step">
          <button type="button" className="rs-btn" disabled={idx <= 0} onClick={() => setCur(keys[idx - 1])}>
            <span aria-hidden="true">←</span> 前のラウンド
          </button>
          <button type="button" className="rs-btn" disabled={idx >= keys.length - 1} onClick={() => setCur(keys[idx + 1])}>
            次のラウンド <span aria-hidden="true">→</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
