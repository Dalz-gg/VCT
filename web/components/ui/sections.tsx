// Section building blocks: hero, section, section heading.
import type { ReactNode } from 'react';
import { sv } from '@/lib/site';

/** kicker (small red EN) + big EN title + JP h2 + 1–2 line lead */
export function SecHead({ id, kicker, en, jp, lead, center = false, d = 0 }: {
  id: string; kicker: string; en: string; jp: string; lead?: ReactNode; center?: boolean; d?: number;
}) {
  return (
    <header className={`sec-head${center ? ' sec-head--center' : ''} rv`} style={sv({ '--d': d })}>
      <span className="kicker">{kicker}</span>
      <span className="sec-title" aria-hidden="true">{en}</span>
      <h2 className="sec-jp" id={`${id}-h`}>{jp}</h2>
      {lead ? <p className="sec-lead">{lead}</p> : null}
    </header>
  );
}

/** tone: dark | cream | surface (alternate them) */
export function Section({ id, tone = 'dark', num = '', head, children, cls = '', labelledBy }: {
  id: string; tone?: 'dark' | 'cream' | 'surface'; num?: string; head?: ReactNode; children?: ReactNode; cls?: string; labelledBy?: boolean;
}) {
  const hasHead = labelledBy ?? !!head;
  return (
    <section className={`sec sec--${tone}${cls ? ` ${cls}` : ''}`} id={id} aria-labelledby={hasHead ? `${id}-h` : undefined}>
      {num ? <span className="sec-num" aria-hidden="true">{num}</span> : null}
      <div className="wrap">
        {head}
        {children}
      </div>
    </section>
  );
}

export function Hero({ variant = 'page', img = null, back, kicker, title, titleLabel, catchText, lead, btns, extra }: {
  variant?: 'home' | 'page' | 'plain';
  img?: { src: string } | null;
  /** back button pinned to the top-left under the header (e.g. 「← チーム」) */
  back?: ReactNode;
  kicker: string;
  title: ReactNode;
  titleLabel?: string;
  catchText?: ReactNode;
  lead?: ReactNode;
  btns?: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <section className={`hero hero--${variant}${back ? ' hero--back' : ''}`}>
      {img ? (
        <div className="hero-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img.src} alt="" fetchPriority="high" />
        </div>
      ) : null}
      <div className="hero-deco" aria-hidden="true" />
      {back ? <div className="wrap hero-back ld">{back}</div> : null}
      <div className="wrap hero-inner">
        <span className="kicker ld" style={sv({ '--i': 0 })}>{kicker}</span>
        <h1 className="hero-title ld" style={sv({ '--i': 1 })} aria-label={titleLabel}>{title}</h1>
        {catchText ? <p className="hero-catch ld" style={sv({ '--i': 2 })}>{catchText}</p> : null}
        {lead ? <p className="hero-lead ld" style={sv({ '--i': 3 })}>{lead}</p> : null}
        {btns ? <div className="btns ld" style={sv({ '--i': 4 })}>{btns}</div> : null}
        {extra}
      </div>
    </section>
  );
}
