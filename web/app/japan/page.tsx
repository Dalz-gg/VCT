// Japan qualifier (japanIndexPage): road to Kickoff, dates, seeded teams, Cup slots, pager.
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { PagerSeries } from '@/components/ui/PagerSeries';
import { TeamCard } from '@/components/ui/cards';
import { Arrow, More, SoonPanel, Status } from '@/components/ui/primitives';
import { Hero, SecHead, Section } from '@/components/ui/sections';
import { getJapan, getSiteData } from '@/lib/data';
import { hasTeamPage, teamOrStub } from '@/lib/derive';
import { PageCtx } from '@/lib/page';
import { arr, pad2, shortOf, str, sv } from '@/lib/site';
import type { JapanInvitedTeam, JapanPathStep, TeamLike } from '@/lib/types';

export const metadata: Metadata = {
  title: '日本予選',
  description: '2027 VCT Pacific Kickoff 日本予選の流れ・日程・招待チームを図で紹介します。',
};

const numIn = (s: unknown, re: RegExp, dflt: number) => {
  const m = str(s).match(re);
  return m ? Number(m[1]) : dflt;
};
/** First and last date out of 「2026年11月22日(日)・23日…」 */
function dateRange(s: unknown) {
  const t = str(s);
  const y = t.match(/(20\d\d)年/)?.[1] || '';
  const all = [...t.matchAll(/(?:(\d{1,2})月)?(\d{1,2})日/g)];
  if (!all.length || !all[0][1]) return null;
  let m = all[0][1];
  const pts = all.map((x) => {
    if (x[1]) m = x[1];
    return `${pad2(m)}.${pad2(x[2])}`;
  });
  return { y, start: pts[0], end: pts.length > 1 ? pts[pts.length - 1] : '' };
}

export default async function JapanPage() {
  const [site, J] = await Promise.all([getSiteData(), getJapan()]);
  const ctx = new PageCtx('/japan', site);
  const img = ctx.siteImg('city-tokyo');
  const top = <Hero variant="page" img={img} kicker="Japan Qualifier — 2027" title={<>Road to <span className="r">Kickoff</span></>} catchText="日本から、VCTへ。" />;
  if (!J) {
    return (
      <SiteShell ctx={ctx} current="japan">
        {top}
        <Section id="soon" tone="cream"><SoonPanel text="このページは準備中です。" links={[['/teams/japan', '日本チーム']]} /></Section>
      </SiteShell>
    );
  }
  ctx.asOf = str(J.as_of);
  ctx.fact('日本予選の概要', J.summary);
  ctx.openQ.push(...arr<string>(J.open_questions).filter((q) => typeof q === 'string' && q.trim() && !/^2021年|VCJ 2026 Split 1/.test(q)));

  const steps = arr<JapanPathStep>(J.path).filter((s) => s && s.step);
  const find = (re: RegExp) => steps.find((s) => re.test(s.step));
  const sOQ = find(/Open Qualifiers|オープン予選/);
  const sPO = find(/Playoffs/);
  const sFI = find(/Finals/);
  const sKO = find(/Kickoff$/);
  const sEntry = find(/エントリー/);
  const invited = arr<JapanInvitedTeam>(J.invited_teams).filter((x) => x && x.name);
  const invShort = invited.map((x) => (site.bySlug.has(String(x.slug)) ? shortOf(site.bySlug.get(String(x.slug))!) : x.name)).join('・');
  // numbers are read from the japan.json text (fallback: values as of 2026-11)
  const nPass = numIn(sOQ?.text, /(\d+)チームがPlayoffs/, 6);
  const nPO = numIn(sPO?.text, /計(\d+)チーム/, nPass + invited.length);
  const nFI = numIn(sPO?.text, /上位(\d+)チームがFinals/, 3);
  const nSlot = numIn(J.slots?.text, /出場枠は(\d+)枠/, 1);
  type RoadStep = { s: JapanPathStep; en: string; jp: string; big: string; sub: string; where: string; invite?: boolean; goal?: boolean };
  const ROAD = ([
    sOQ && { s: sOQ, en: 'Open Qualifiers', jp: 'オープン予選', big: 'Open', sub: `誰でも参加 → ${nPass}チーム通過`, where: 'Online' },
    sPO && { s: sPO, en: 'Playoffs', jp: 'プレーオフ', big: String(nPO), sub: `${nPass}チーム＋招待${invited.length}`, where: 'Online', invite: invited.length > 0 },
    sFI && { s: sFI, en: 'Finals', jp: 'ファイナル', big: String(nFI), sub: `上位${nFI}チーム`, where: 'Theatre G-Rosso' },
    sKO && { s: sKO, en: 'Pacific Kickoff', jp: 'キックオフ', big: String(nSlot), sub: '優勝チームだけ', where: 'Bangkok', goal: true },
  ] as (RoadStep | undefined)[]).filter((x): x is RoadStep => !!x);
  for (const x of steps) ctx.fact(`日本予選：${x.step}`, x);

  const road = (
    <Section id="road" tone="dark" num="01" head={<SecHead id="road" kicker="Road to Kickoff" en="The Road" jp="Kickoffまでの道" lead={`日本予選で優勝した${nSlot}チームだけが、1月のPacific Kickoffへ。`} />}>
      <ol className="road">
        {ROAD.map((x, i) => (
          <li key={x.en} className={`road-node${x.goal ? ' road-node--goal' : ''} rv`} style={sv({ '--d': i })}>
            {x.invite ? (
              <span className="road-invite">
                <b>+{invited.length}</b> 招待：{invShort}
              </span>
            ) : null}
            <span className="road-en">{x.en}</span>
            <span className={`road-big${/^\d+$/.test(x.big) ? '' : ' road-big--word'}`}>{x.big}</span>
            <span className="road-sub">{x.sub}</span>
            <span className="road-where">{x.where}</span>
          </li>
        ))}
      </ol>
      <More label="各段階の説明">
        <dl className="facts">
          {steps.map((x, i) => (
            <div key={i}>
              <dt>{x.step}</dt>
              <dd>
                {x.text}
                {x.dates ? <><br /><span className="muted">{x.dates}</span></> : null} <Status s={x.status} />
              </dd>
            </div>
          ))}
        </dl>
      </More>
    </Section>
  );

  const tiles = ROAD.flatMap((x) => {
    const r = dateRange(x.s.dates);
    return r ? [{ x, r }] : [];
  });
  const deadline = str(sEntry?.dates).split('〜')[1] || '';
  const dates = (
    <Section id="dates" tone="cream" num="02" head={<SecHead id="dates" kicker="Key Dates" en="Calendar" jp="日程" lead={deadline ? `エントリー締切は ${deadline}。` : ''} />}>
      <ol className="grid grid--4 date-grid">
        {tiles.map(({ x, r }, i) => (
          <li key={x.en} className={`date-tile${x.goal ? ' date-tile--goal' : ''} rv`} style={sv({ '--d': i })}>
            <span className="date-y">{r.y}</span>
            <span className="date-md">{r.start}</span>
            <span className="date-label">{x.en}</span>
            <span className="date-sub">
              {r.end ? `〜${r.end}` : ''}
              <Status s={x.s.status} />
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );

  const partnersJP = ['zeta-division', 'crazy-raccoon'].map((slug) => teamOrStub(site, slug));
  const cards: { t: TeamLike; sub: string }[] = [
    ...invited.map((x) => ({ t: site.bySlug.get(String(x.slug)) || { slug: String(x.slug || ''), name: x.name, team_color: '#394656' }, sub: 'Playoffs シード' })),
    ...partnersJP.map((t) => ({ t, sub: 'Kickoff 直接出場' })),
  ];
  invited.forEach((x) => ctx.fact(`${x.name} の招待`, x));
  const teamsSec = (
    <Section
      id="teams"
      tone="dark"
      num="03"
      head={<SecHead id="teams" kicker="Seeded & Partners" en="Head Start" jp="先に待つチーム" lead={`招待の${invited.length}チームはPlayoffsから。パートナーの2チームはKickoffから出場します。`} />}
    >
      <div className="grid grid--4">
        {cards.map((c, i) => (
          <TeamCard key={c.t.slug || c.t.name} t={c.t} href={hasTeamPage(site, c.t.slug) ? `/teams/${c.t.slug}` : null} sub={c.sub} d={i} />
        ))}
      </div>
      {invited.length ? (
        <More label="招待の理由">
          <ul className="list-dots">
            {invited.map((x) => (
              <li key={x.name}><b>{x.name}</b>：{x.reason}</li>
            ))}
          </ul>
        </More>
      ) : null}
      <div className="btns rv sec-cta">
        <Link className="btn" href="/teams/japan">日本チームをすべて見る <Arrow /></Link>
      </div>
    </Section>
  );

  const sCup = find(/Cup/);
  const nCup = numIn(J.slots?.text, /日本から毎回(\d+)チーム/, numIn(sCup?.text, /日本から各(\d+)チーム/, 3));
  ctx.fact('Cupへの枠', J.slots);
  const cup = (
    <Section id="cup" tone="cream" num="04" head={<SecHead id="cup" kicker="After Kickoff" en="Cup Slots" jp="Cupへの枠" />}>
      <div className="callout rv">
        <span className="callout-num" aria-hidden="true">{nCup}</span>
        <div className="callout-body">
          <p className="callout-t">Cup 1・Cup 2 に、日本から各{nCup}チーム。</p>
          <p className="callout-sub">Cup 2の舞台は東京。日本予選の日程は未発表です。</p>
          <Link className="link-arrow" href="/format#season">1年の流れを見る <Arrow /></Link>
        </div>
      </div>
      <More label="Cupの枠">
        {J.slots?.text ? <p>{J.slots.text}</p> : null}
        {sCup ? <p style={{ marginTop: 12 }}>{sCup.text}</p> : null}
      </More>
    </Section>
  );

  return (
    <SiteShell ctx={ctx} current="japan">
      {top}
      {road}
      {dates}
      {teamsSec}
      {cup}
      <PagerSeries path="/japan" group="japan" />
    </SiteShell>
  );
}
