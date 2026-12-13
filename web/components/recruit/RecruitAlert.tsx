'use client';
// 「ランク募集中」 bar for the top page and the news list. Reads the public list (/api/recruits: ranks and counts only,
// cached ~15 s at the CDN), checks again every minute, and shows nothing while there is no open recruitment.
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { openSpots, rankIcon, type Recruit } from '@/lib/bot/recruits';

const REFRESH_MS = 60_000;

export function RecruitAlert({ variant = 'home' }: { variant?: 'home' | 'news' }) {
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
        /* the bar just stays hidden */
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
  const open = list.filter((r) => openSpots(r) > 0);
  if (!open.length) return null;
  const spots = open.reduce((n, r) => n + openSpots(r), 0);
  const icons = open.flatMap((r) => r.slots).map((s) => (s.kind === 'member' ? rankIcon(s.rank) : null)).filter((x): x is string => !!x).slice(0, 6);
  return (
    <div className={`rc-alert rc-alert--${variant}`}>
      <div className="wrap">
        <Link className="rc-alert-a" href="/recruit">
          <span className="rc-alert-live en" aria-hidden="true">
            <i />
            Recruiting
          </span>
          <span className="rc-alert-t">
            <b>ランク募集中</b>
            <span>
              {open.length} 件・あと {spots} 人
            </span>
          </span>
          {icons.length ? (
            <span className="rc-alert-ranks" aria-hidden="true">
              {icons.map((src, i) => <img key={i} src={src} alt="" width={26} height={26} />)}
            </span>
          ) : null}
          <span className="rc-alert-go">
            参加する
            <span aria-hidden="true">→</span>
          </span>
        </Link>
      </div>
    </div>
  );
}
