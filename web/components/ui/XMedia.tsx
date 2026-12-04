'use client';
/* eslint-disable @next/next/no-img-element */
// News image taken directly from an X post (pbs.twimg.com). If it fails to load (post deleted etc.),
// the image is removed and the design underneath (children = news art) shows — same as the static
// site's inline onerror handler.
import { useEffect, useRef, useState, type ReactNode } from 'react';

export function XMedia({ className, src, alt, eager, account, children }: {
  className: string; src: string; alt: string; eager: boolean; account: string; children: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // the error may have fired before hydration
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  return (
    <div className={`${className}${failed ? ' is-fallback' : ''}`}>
      {children}
      {failed ? null : (
        <img
          ref={img}
          src={src}
          alt={alt}
          loading={eager ? undefined : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      )}
      <span className="x-tag">{account}</span>
    </div>
  );
}
