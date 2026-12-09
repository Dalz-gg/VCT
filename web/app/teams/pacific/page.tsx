// Pacific partners (teamsPacificPage)
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { BackBtn } from '@/components/live/BackToLive';
import { TeamCard } from '@/components/ui/cards';
import { Arrow, SoonPanel } from '@/components/ui/primitives';
import { Hero, SecHead, Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { pacificOrder } from '@/lib/derive';
import { PageCtx } from '@/lib/page';

export const metadata: Metadata = {
  title: 'Pacific パートナー',
  description: 'VCT Pacific 2027〜2028年のパートナー8チームの一覧です。',
};

export default async function PacificPage() {
  const site = await getSiteData();
  const ctx = new PageCtx('/teams/pacific', site);
  const img = ctx.siteImg('city-bangkok');
  ctx.src(site.partners?.sources);
  if (site.partners?.status) ctx.checks.push({ label: 'Pacific パートナー8チーム', status: site.partners.status });
  ctx.asOf = site.partners?.as_of || '';
  const list = pacificOrder(site);
  return (
    <SiteShell ctx={ctx} current="teams">
      <Hero variant="page" img={img} back={<BackBtn href="/teams">チーム</BackBtn>} kicker="VCT Pacific — Partners 2027–2028" title={<>Pacific <span className="r">8</span></>} catchText="アジア太平洋の、8つのパートナー。" />
      <Section id="teams" tone="dark" head={<SecHead id="teams" kicker="Partner Teams" en="The Eight" jp="パートナー8チーム" lead="Kickoffに直接出場できるチームです。" />}>
        {list.length ? (
          <div className="grid grid--4">
            {list.map((x, i) => (
              <TeamCard key={x.team.slug} t={x.team} href={x.linked ? `/teams/${x.team.slug}` : null} sub={x.linked ? x.team.country || '' : '準備中'} d={i % 4} />
            ))}
          </div>
        ) : (
          <SoonPanel text="チーム紹介は準備中です。" />
        )}
      </Section>
      <Section id="next" tone="cream" cls="sec--tight" head={<SecHead id="next" kicker="Next" en="Japan" jp="日本のチームも見る" />}>
        <div className="btns rv">
          <Link className="btn btn--solid" href="/teams/japan">日本チームへ <Arrow /></Link>
        </div>
      </Section>
    </SiteShell>
  );
}
