// Back buttons of the LIVE pages: the site's outline button with a left arrow (the arrow nudges left on hover).
import Link from 'next/link';
import type { ReactNode } from 'react';

export function BackBtn({ href, children, cls = '' }: { href: string; children: ReactNode; cls?: string }) {
  return (
    <Link className={`btn btn--sm btn--back${cls ? ` ${cls}` : ''}`} href={href}>
      <span className="arrow" aria-hidden="true">←</span>
      <span>{children}</span>
    </Link>
  );
}

/** 「← LIVE」 at the top of the LIVE sub pages (schedule / results / events / a tournament). */
export function BackToLive() {
  return (
    <Link className="btn btn--sm btn--back back-live" href="/live" aria-label="LIVE のページに戻る">
      <span className="arrow" aria-hidden="true">←</span>
      <span className="bl-en en">LIVE</span>
      <span className="bl-dot" aria-hidden="true" />
    </Link>
  );
}
