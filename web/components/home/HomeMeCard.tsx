'use client';
// Home first screen: the way to マイページ. The page is static, so the card starts neutral and fills in the
// viewer from /api/me (same request as the header button). Always links to /me, which shows the Discord
// login itself when nobody is signed in. Same size in every state (no layout shift).
// The signed-out title / sub come from /admin/site (HomeSide.me_title / me_sub).
import { useEffect, useState } from 'react';
import { Avatar } from '@/components/ui/Avatar';
import { fetchMe, type Me } from '@/lib/me-client';
import { MeCardView } from './HeroCards';

export function HomeMeCard({ style, title, sub }: { style?: React.CSSProperties; title: string; sub: string }) {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    let live = true;
    fetchMe().then((j) => live && setMe(j));
    return () => {
      live = false;
    };
  }, []);

  const u = me?.user || null;
  if (u)
    return <MeCardView signedIn style={style} title="マイページ" sub={`${u.name} でログイン中`} icon={<Avatar src={u.avatar} name={u.name} size={40} />} />;
  return <MeCardView style={style} title={me && !me.configured ? 'マイページ' : title} sub={sub} />;
}
