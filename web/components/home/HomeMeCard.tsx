'use client';
// Home first screen: the way to マイページ. The page is static, so the card starts neutral and fills in the
// viewer from /api/me (same request as the header button). Always links to /me, which shows the Discord
// login itself when nobody is signed in. Same size in every state (no layout shift).
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { IconDiscord } from '@/components/ui/icons';
import { fetchMe, type Me } from '@/lib/me-client';

export function HomeMeCard({ style }: { style?: React.CSSProperties }) {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    let live = true;
    fetchMe().then((j) => live && setMe(j));
    return () => {
      live = false;
    };
  }, []);

  const u = me?.user || null;
  const title = u ? 'マイページ' : me && me.configured ? 'ログインしてマイページへ' : 'マイページ';
  const sub = u ? `${u.name} でログイン中` : 'Discordでログイン・推しチーム・ランキング';
  return (
    <Link className={`h-me ld${u ? ' is-in' : ''}`} style={style} href="/me">
      <span className="h-me-ic" aria-hidden="true">
        {u ? <Avatar src={u.avatar} name={u.name} size={40} /> : <IconDiscord size={22} />}
      </span>
      <span className="h-me-body">
        <span className="h-me-k en">My Page</span>
        <span className="h-me-t">{title}</span>
        <span className="h-me-s">{sub}</span>
      </span>
      <span className="go" aria-hidden="true"><span className="arrow">→</span></span>
    </Link>
  );
}
