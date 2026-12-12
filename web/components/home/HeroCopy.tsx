// The text side of the home page's first screen (kicker, title, lead, buttons), from the /admin/site settings.
// Shared by the home page and the editor's preview, so both always look the same. No hooks: works on either side.
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { IconDiscord } from '@/components/ui/icons';
import { Arrow } from '@/components/ui/primitives';
import { sv } from '@/lib/site';
import { isDiscordHref, isExternalHref, type HeroLink, type HomeTop } from '@/lib/site-settings';

function HeroButton({ link, solid }: { link: HeroLink; solid: boolean }) {
  const discord = !solid && isDiscordHref(link.href);
  const cls = `btn${solid ? ' btn--solid' : discord ? ' btn--discord' : ' btn--ghost-light'}`;
  const body = discord ? (
    <>
      <IconDiscord size={20} />
      {link.label}
    </>
  ) : (
    <>
      {link.label} <Arrow />
    </>
  );
  if (isExternalHref(link.href))
    return <a className={cls} href={link.href} target="_blank" rel="noopener">{body}</a>;
  return <Link className={cls} href={link.href}>{body}</Link>;
}

export function HeroCopy({ top, mark, titleId = 'h-hero-t' }: { top: HomeTop; mark?: ReactNode; titleId?: string }) {
  const accent = top.title.length > 1 ? top.title.length - 1 : -1;
  return (
    <div className="h-hero-copy">
      {top.kicker || top.season || mark ? (
        <p className="h-hero-kicker ld" style={sv({ '--i': 0 })}>
          {mark}
          {top.kicker ? <span>{top.kicker}</span> : null}
          {top.season ? <span className="h-hero-season">{top.season}</span> : null}
        </p>
      ) : null}
      <h1 className="h-hero-title" id={titleId}>
        {top.title.map((t, i) => (
          <span key={`${i}-${t}`} className="h-line">
            <span className={`ld-rise${i === accent ? ' r' : ''}`} style={sv({ '--i': i + 1 })}>{t}</span>
          </span>
        ))}
      </h1>
      {top.lead.length ? (
        <p className="h-hero-lead ld" style={sv({ '--i': 4 })}>
          {top.lead.map((t, i) => <span key={`${i}-${t}`} className="nw">{t}</span>)}
        </p>
      ) : null}
      <div className="btns ld" style={sv({ '--i': 5 })}>
        <HeroButton link={top.primary} solid />
        {top.secondary ? <HeroButton link={top.secondary} solid={false} /> : null}
      </div>
    </div>
  );
}
