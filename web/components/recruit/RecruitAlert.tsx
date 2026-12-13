'use client';
// 「ランク募集中」 for the top page and the news list. Reads the public list (/api/recruits: ranks and counts only, cached
// ~15 s at the CDN), checks again every minute, and renders nothing while there is no open recruitment.
//   variant="hero" — a card in the hero's side column (PC: pinned to the top-right of the hero; phone: first card of the stack)
//   variant="strip" — one slim line above the news chips (inside the list section)
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { openSpots, rankIcon, type Recruit } from '@/lib/bot/recruits';

const REFRESH_MS = 60_000;

function useOpenRecruits() {
  const [list, setList] = useState<Recruit[]>([]);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch('/api/recruits');
        if (!res.ok) return;
        const d = (await res.json()) as { recruits?: Recruit[] };
        if (alive) setList(Array.isArray(d.recruits) ? d.recruits : []);
      } catch {
        /* stays hidden */
      }
    };
    load();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return list.filter((r) => openSpots(r) > 0);
}

const Live = () => (
  <span className="rc-live en" aria-hidden="true">
    <i />
    Recruiting
  </span>
);

export function RecruitAlert({ variant = 'hero' }: { variant?: 'hero' | 'strip' }) {
  const open = useOpenRecruits();
  if (!open.length) return null;
  const spots = open.reduce((n, r) => n + openSpots(r), 0);
  const label = `ランク募集 ${open.length}件・あと${spots}人`;

  if (variant === 'strip') {
    return (
      <div className="rc-strip">
        <Link className="rc-strip-a" href="/recruit" aria-label={`${label}。募集を見る`}>
          <Live />
          <span className="rc-strip-t">
            <b>ランク募集中</b>
            <span>{open.length}件・あと{spots}人</span>
          </span>
          <span className="rc-strip-go" aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  const icons = open
    .flatMap((r) => r.slots)
    .map((s) => (s.kind === 'member' ? rankIcon(s.rank) : null))
    .filter((x): x is string => !!x)
    .slice(0, 5);
  const forms = [...new Set(open.map((r) => r.formation))].join('・');
  return (
    <Link className="h-next rc-hero" href="/recruit" aria-label={`${label}。募集を見る`}>
      <span className="h-next-k">
        <Live />
        <span>Discord</span>
      </span>
      <span className="h-next-t">ランク募集中 {open.length}件</span>
      <span className="rc-hero-m">
        {icons.length ? (
          <span className="rc-hero-ranks" aria-hidden="true">
            {icons.map((src, i) => <img key={i} src={src} alt="" width={24} height={24} />)}
          </span>
        ) : null}
        <span className="h-next-m">あと{spots}人・{forms}</span>
      </span>
      <span className="go" aria-hidden="true">
        <span className="arrow">→</span>
      </span>
    </Link>
  );
}
