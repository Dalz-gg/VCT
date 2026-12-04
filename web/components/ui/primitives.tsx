// Small presentational pieces shared by every page (ported from scripts/build.mjs "components").
import Link from 'next/link';
import type { ReactNode } from 'react';
import { STATUS } from '@/lib/site';
import type { FactStatus } from '@/lib/types';

/** → inside buttons / text links */
export const Arrow = () => <span className="arrow" aria-hidden="true">→</span>;

/** Boxed → on link cards (team / news / entry / pager). Never on info cards. */
export const Go = () => (
  <span className="go" aria-hidden="true">
    <span className="arrow">→</span>
  </span>
);

/** Disclosure chevron (more / accordion / timeline rows / drawers). Rotates when open. */
export const Chevron = () => (
  <svg className="chev" viewBox="0 0 24 24" width={18} height={18} aria-hidden="true">
    <path d="M5.5 9l6.5 6.5L18.5 9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
  </svg>
);

export const Silhouette = () => (
  <svg className="sil" viewBox="0 0 120 130" aria-hidden="true">
    <path fill="currentColor" d="M60 14c15 0 26 12 26 28s-11 30-26 30-26-14-26-30 11-28 26-28zM10 130c2-30 22-48 50-48s48 18 50 48z" />
  </svg>
);

/** Small dot +「報道」/「未定」. Nothing for confirmed or unknown values. */
export function Status({ s }: { s?: FactStatus | string | null }) {
  const d = s ? STATUS[s as FactStatus] : undefined;
  if (!d) return null;
  return (
    <span className={`status status--${d.cls}`} title={d.title}>
      {d.text}
    </span>
  );
}

/** Full-width「くわしく見る」bar (<details>). label = what opens, shown small. */
export function More({ children, label = '' }: { children: ReactNode; label?: string }) {
  return (
    <details className="more">
      <summary className="more-bar">
        <span className="more-t">
          <span className="more-label-closed">くわしく見る</span>
          <span className="more-label-open">閉じる</span>
        </span>
        {label ? <span className="more-ctx">{label}</span> : null}
        <Chevron />
      </summary>
      <div className="more-body">{children}</div>
    </details>
  );
}

/** 2 lines +「くわしく見る」(JS only; without JS the full text shows and the button stays hidden). */
export function Readmore({ text }: { text: string }) {
  return (
    <div className="readmore">
      <p className="readmore-text">{text}</p>
      <button type="button" className="readmore-btn more-bar" aria-expanded="false">
        <span className="more-t">くわしく見る</span>
        <Chevron />
      </button>
    </div>
  );
}

export function SoonPanel({ text, links = [] }: { text: string; links?: [string, string][] }) {
  return (
    <div className="soon rv">
      <span className="en">Coming Soon</span>
      <p>{text}</p>
      {links.length ? (
        <div className="btns">
          {links.map(([h, l]) => (
            <Link key={h} className="btn btn--sm" href={h}>
              {l}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
