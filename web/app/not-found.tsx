import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { Arrow } from '@/components/ui/primitives';
import { Hero, Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { PageCtx } from '@/lib/page';

export default async function NotFound() {
  const ctx = new PageCtx('/404', await getSiteData());
  return (
    <SiteShell ctx={ctx} current="home" solidHead>
      <Hero variant="plain" kicker="404 — Not Found" title={<>Page <span className="r">Not Found</span></>} catchText="ページが見つかりませんでした。" />
      <Section id="links" tone="cream" cls="sec--tight">
        <div className="btns">
          <Link className="btn btn--solid" href="/">ホームへ <Arrow /></Link>
          <Link className="btn" href="/news">ニュース一覧</Link>
        </div>
      </Section>
    </SiteShell>
  );
}
