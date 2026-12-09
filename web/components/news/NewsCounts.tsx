'use client';
// Like / comment counts on a news list card (line icons, no emoji). All cards on a page share one request to
// /api/news/counts (kept ~20 s in memory, so client navigation back to the list does not refetch at once).
// Renders an empty placeholder until loaded, and nothing when engagement is not set up.
import { useEffect, useState } from 'react';
import { IconComment, IconHeart } from '@/components/ui/icons';
import type { NewsCounts as Counts } from '@/lib/engagement/types';

let cache: { at: number; p: Promise<Counts | null> } | null = null;
function load(): Promise<Counts | null> {
  if (!cache || Date.now() - cache.at > 20_000) {
    cache = {
      at: Date.now(),
      p: fetch('/api/news/counts')
        .then((r) => (r.ok ? (r.json() as Promise<Counts>) : null))
        .catch(() => null),
    };
  }
  return cache.p;
}

const fmt = (n: number) => (n >= 10000 ? `${Math.floor(n / 1000)}k` : n >= 1000 ? `${(Math.floor(n / 100) / 10).toFixed(1)}k` : String(n));

export function NewsCounts({ id }: { id: string }) {
  const [c, setC] = useState<{ l: number; c: number } | null>(null);
  useEffect(() => {
    let on = true;
    load().then((d) => {
      const x = d?.configured ? d.counts[id] : undefined;
      if (on && x) setC(x);
    });
    return () => {
      on = false;
    };
  }, [id]);
  if (!c) return <span className="news-counts" aria-hidden="true" />;
  return (
    <span className="news-counts is-on">
      <span className="nc" title="いいね">
        <IconHeart />
        <span className="nc-n">{fmt(c.l)}</span>
        <span className="sr-only">いいね</span>
      </span>
      <span className="nc" title="コメント">
        <IconComment />
        <span className="nc-n">{fmt(c.c)}</span>
        <span className="sr-only">件のコメント</span>
      </span>
    </span>
  );
}
