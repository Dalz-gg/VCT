// Teams entrance (teamsIndexPage)
/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { Go } from '@/components/ui/primitives';
import { Hero, SecHead, Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { japanTeams, pacificOrder, teamLogoFile } from '@/lib/derive';
import { PageCtx } from '@/lib/page';
import { assetSrc, shortOf, sv, teamVars } from '@/lib/site';
import type { TeamLike } from '@/lib/types';

export const metadata: Metadata = {
  title: 'チーム',
  description: 'VCT 2027 Pacificのパートナーチームと、日本オープン予選に挑むチームを紹介します。',
};

export default async function TeamsPage() {
  const site = await getSiteData();
  const ctx = new PageCtx('/teams', site);
  const img = ctx.siteImg('champions-la-2023');
  const pac = pacificOrder(site);
  const jp = japanTeams(site);
  const bigCard = (href: string, en: string, jp2: string, line: string, tilesList: TeamLike[], d: number) => (
    <Link className="card entry-card rv" href={href} style={sv({ '--d': d })}>
      <div className="slot slot--16x9">
        <div className="entry-tiles" aria-hidden="true">
          {tilesList.slice(0, 8).map((t) => {
            const f = teamLogoFile(site, t.slug);
            return (
              <span key={t.slug} style={sv(teamVars(t.team_color))}>
                {f ? <img src={assetSrc(f)!} alt="" loading="lazy" decoding="async" /> : shortOf(t)}
              </span>
            );
          })}
        </div>
      </div>
      <div className="entry-body">
        <h3 className="entry-title">{en}</h3>
        <span className="entry-jp">{jp2}</span>
        <p className="entry-line">{line}</p>
        <Go />
      </div>
    </Link>
  );
  const jpTiles = jp.filter((x) => x.linked).map((x) => x.team);
  return (
    <SiteShell ctx={ctx} current="teams">
      <Hero variant="page" img={img} kicker="Teams — 2027" title={<>Meet the <span className="r">Teams</span></>} catchText="推しチームを、見つけよう。" />
      <Section id="choose" tone="cream" num="01" head={<SecHead id="choose" kicker="Choose" en="Two Ways In" jp="地域からえらぶ" />}>
        <div className="grid grid--2">
          {bigCard('/teams/pacific', 'Pacific', 'Pacific パートナー', `${pac.length}チーム。2027〜2028年のパートナー。`, pac.map((x) => x.team), 0)}
          {bigCard('/teams/japan', 'Japan', '日本チーム', `${jpTiles.length}チーム。オープン予選からPacificへ。`, jpTiles, 1)}
        </div>
      </Section>
      <Section id="others" tone="dark" cls="sec--tight" head={<SecHead id="others" kicker="Other Regions" en="Coming Soon" jp="ほかの地域は準備中" />}>
        <div className="tags rv">
          {['Americas', 'EMEA', 'China'].map((r) => (
            <span key={r} className="tag">{r}</span>
          ))}
        </div>
      </Section>
    </SiteShell>
  );
}
