// Right-side cards of the home page's first screen that come from the /admin/site settings: the マイページ card
// body and the custom link card. No hooks, so the editor's preview renders exactly the same markup.
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { IconDiscord } from '@/components/ui/icons';
import { Go } from '@/components/ui/primitives';
import { isExternalHref, type SideLink } from '@/lib/site-settings';

export function MeCardView({ title, sub, icon, signedIn, style, href = '/me' }: {
  title: string;
  sub: string;
  /** avatar when signed in (default: the Discord mark) */
  icon?: ReactNode;
  signedIn?: boolean;
  style?: CSSProperties;
  href?: string;
}) {
  return (
    <Link className={`h-me ld${signedIn ? ' is-in' : ''}`} style={style} href={href}>
      <span className="h-me-ic" aria-hidden="true">{icon ?? <IconDiscord size={22} />}</span>
      <span className="h-me-body">
        <span className="h-me-k en">My Page</span>
        <span className="h-me-t">{title}</span>
        {sub ? <span className="h-me-s">{sub}</span> : null}
      </span>
      <span className="go" aria-hidden="true"><span className="arrow">→</span></span>
    </Link>
  );
}

export function CustomCard({ c, style }: { c: SideLink; style?: CSSProperties }) {
  const body = (
    <>
      {c.kicker ? <span className="h-next-k"><b className="en">{c.kicker}</b></span> : null}
      <span className="h-next-t">{c.title}</span>
      {c.sub ? <span className="h-next-m">{c.sub}</span> : null}
      <Go />
    </>
  );
  if (isExternalHref(c.href))
    return <a className="h-next h-next--custom ld" style={style} href={c.href} target="_blank" rel="noopener">{body}</a>;
  return <Link className="h-next h-next--custom ld" style={style} href={c.href}>{body}</Link>;
}
