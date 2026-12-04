// Frame for /privacy and /terms: plain hero + one cream section of prose (no 出典 drawers).
import type { ReactNode } from 'react';
import { SiteShell } from '@/components/layout/SiteShell';
import { getSiteData } from '@/lib/data';
import { PageCtx } from '@/lib/page';
import { OPERATOR_DISCORD, safeUrl } from '@/lib/site';

export async function LegalPage({ path, en, title, updated, children }: { path: string; en: string; title: string; updated: string; children: ReactNode }) {
  const ctx = new PageCtx(path, await getSiteData());
  return (
    <SiteShell ctx={ctx} current="home" solidHead drawers={false}>
      <section className="hero hero--plain">
        <div className="wrap wrap--narrow hero-inner">
          <span className="kicker ld">{en}</span>
          <h1 className="ld legal-title">{title}</h1>
          <p className="muted ld">最終更新：{updated}</p>
        </div>
      </section>
      <section className="sec sec--cream sec--tight">
        <div className="wrap wrap--narrow legal">{children}</div>
      </section>
    </SiteShell>
  );
}

/** 「運営者の Discord(…)への DM」 */
export function Contact() {
  const url = safeUrl(OPERATOR_DISCORD);
  if (url) return <>運営者の <a href={url} rel="noopener">Discord</a> への DM</>;
  if (OPERATOR_DISCORD) return <>運営者の Discord(<b>{OPERATOR_DISCORD}</b>)への DM</>;
  return <>運営者の Discord アカウントへの DM</>;
}
