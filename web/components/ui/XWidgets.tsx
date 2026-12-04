'use client';
// Wraps the official X embeds. Loads platform.twitter.com/widgets.js only on pages that render this
// (news articles with x_posts), and re-scans after client-side navigation. Without JS, or if the
// script is blocked, the blockquotes stay readable quotes.
import Script from 'next/script';
import { useEffect, useRef, type ReactNode } from 'react';

type Twttr = { widgets?: { load: (el?: Element) => void } };

export function XWidgets({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tw = (window as unknown as { twttr?: Twttr }).twttr;
    if (tw?.widgets && box.current) tw.widgets.load(box.current);
  }, []);
  return (
    <>
      <div className="x-embeds" ref={box}>
        {children}
      </div>
      <Script src="https://platform.twitter.com/widgets.js" strategy="lazyOnload" />
    </>
  );
}
