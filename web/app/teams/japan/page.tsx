// Japanese teams (teamsJapanPage) — filter by 2027 roster status
import type { Metadata } from 'next';
import { SiteShell } from '@/components/layout/SiteShell';
import { BackBtn } from '@/components/live/BackToLive';
import { TeamCard } from '@/components/ui/cards';
import { SoonPanel } from '@/components/ui/primitives';
import { Hero, SecHead, Section } from '@/components/ui/sections';
import { getSiteData } from '@/lib/data';
import { hasTeamPage, japanTeams, teamOrStub } from '@/lib/derive';
import { PageCtx } from '@/lib/page';
import { ROSTER_STATUS, str } from '@/lib/site';
import type { RosterStatus } from '@/lib/types';

export const metadata: Metadata = {
  title: '日本チーム',
  description: '日本オープン予選からVCT Pacificを目指す日本のチームの一覧です。',
};

export default async function JapanTeamsPage() {
  const site = await getSiteData();
  const ctx = new PageCtx('/teams/japan', site);
  const img = ctx.siteImg('city-tokyo');
  const jp = japanTeams(site);
  ctx.asOf = str(site.japan?.as_of);
  for (const x of jp) if (x.entry?.status) ctx.fact(`${x.team.name} のロスター状況`, x.entry);
  const used = (Object.keys(ROSTER_STATUS) as RosterStatus[]).filter((k) => jp.some((x) => x.entry?.roster_status === k));
  const chips = (
    <div className="chips" data-filter-group="jp-grid" role="group" aria-label="2027年のロスター状況で絞り込む" hidden>
      <button type="button" className="chip" data-filter="" aria-pressed="true">すべて <small>{jp.length}</small></button>
      {used.map((k) => (
        <button key={k} type="button" className="chip" data-filter={k} aria-pressed="false">
          {ROSTER_STATUS[k].text} <small>{jp.filter((x) => x.entry?.roster_status === k).length}</small>
        </button>
      ))}
    </div>
  );
  const jpPartners = ['zeta-division', 'crazy-raccoon'].map((slug) => teamOrStub(site, slug));
  return (
    <SiteShell ctx={ctx} current="teams">
      <Hero variant="page" img={img} back={<BackBtn href="/teams">チーム</BackBtn>} kicker="Japan — Open Qualifier" title={<>Japan <span className="r">Teams</span></>} catchText="日本から、Pacificへ。" />
      <Section id="teams" tone="dark" head={<SecHead id="teams" kicker="Open Qualifier Teams" en="Road to Kickoff" jp="日本のチーム" lead="カードの下は2027年のロスター状況です。" />}>
        {jp.length ? (
          <>
            {chips}
            <div className="grid grid--4" id="jp-grid">
              {jp.map((x, i) => {
                const rs = x.entry?.roster_status ? ROSTER_STATUS[x.entry.roster_status] : undefined;
                return (
                  <TeamCard
                    key={x.team.slug || x.team.name}
                    t={x.team}
                    href={x.linked ? `/teams/${x.team.slug}` : null}
                    sub={rs ? (rs.key === 'disbanded' ? rs.text : `ロスター${rs.text}`) : x.linked ? '' : '準備中'}
                    d={i % 4}
                    filterKey={x.entry?.roster_status || 'none'}
                  />
                );
              })}
            </div>
          </>
        ) : (
          <SoonPanel text="日本のチーム紹介は準備中です。" />
        )}
      </Section>
      <Section id="partners" tone="cream" head={<SecHead id="partners" kicker="Pacific Partners from Japan" en="Partners" jp="日本のパートナー" lead="予選なしでKickoffから出場します。" />}>
        <div className="grid grid--4">
          {jpPartners.map((t, i) => (
            <TeamCard key={t.slug} t={t} href={hasTeamPage(site, t.slug) ? `/teams/${t.slug}` : null} sub="Pacific パートナー" d={i} />
          ))}
        </div>
      </Section>
    </SiteShell>
  );
}
