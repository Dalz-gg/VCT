// Past VALORANT Champions winners, 2021 → now: at-a-glance numbers, one block per year (photo, final, roster,
// prize money), and titles by region. Data: lib/champions.ts (checked against VLR.gg).
/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteShell } from '@/components/layout/SiteShell';
import { Arrow } from '@/components/ui/primitives';
import { Hero, SecHead, Section } from '@/components/ui/sections';
import { CHAMPIONS, championCredit, REGION_JA, titlesByRegion, type ChampionYear } from '@/lib/champions';
import { getSiteData } from '@/lib/data';
import { PageCtx } from '@/lib/page';
import { assetSrc, sv } from '@/lib/site';

const TITLE = '歴代チャンピオン';

export const metadata: Metadata = {
  title: TITLE,
  description: 'VALORANT の世界大会「Champions」の歴代優勝チーム。2021年のAcendから2026年のLOUDまで、決勝のスコアと優勝メンバーを紹介します。',
};

function Photo({ c, ctx, eager }: { c: ChampionYear; ctx: PageCtx; eager: boolean }) {
  const srcs = c.img.widths.map((w) => ({ w, src: assetSrc(`${c.img.file}-${w}.webp`) })).filter((x): x is { w: number; src: string } => !!x.src);
  if (!srcs.length) return <div className="ch-photo ch-photo--none" aria-hidden="true"><span className="en">{c.year}</span></div>;
  ctx.credit(championCredit(c));
  const big = srcs[srcs.length - 1];
  return (
    <figure className="ch-photo">
      <img
        src={big.src}
        srcSet={srcs.map((x) => `${x.src} ${x.w}w`).join(', ')}
        sizes="(min-width:960px) 52vw, 100vw"
        alt={c.img.alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
      />
    </figure>
  );
}

function YearBlock({ c, ctx, i }: { c: ChampionYear; ctx: PageCtx; i: number }) {
  const [a, b] = c.score;
  return (
    <article className={`ch-year rv${i % 2 ? ' ch-year--flip' : ''}`} id={`y${c.year}`} aria-labelledby={`y${c.year}-h`}>
      <Photo c={c} ctx={ctx} eager={i === 0} />
      <div className="ch-body">
        <p className="ch-ev">
          <span className="ch-y en">{c.year}</span>
          <span className="ch-ev-t">
            Champions {c.year}
            <small>{c.place} · {c.year}年{c.when}{c.venue ? ` · ${c.venue}` : ''}</small>
          </span>
        </p>
        <h3 className="ch-team" id={`y${c.year}-h`}>
          <span className="ch-team-k">優勝</span>
          <span className="en">{c.team}</span>
        </h3>
        <p className="ch-tags">
          <span className="ch-tag ch-tag--reg">{REGION_JA[c.region]}</span>
          <span className="ch-tag">{c.country}</span>
        </p>
        <dl className="ch-facts">
          <div className="ch-fact ch-fact--final">
            <dt>決勝</dt>
            <dd>
              <span className="w">{c.team}</span>
              <b className="ch-score en">{a}<i>-</i>{b}</b>
              <span>{c.runnerUp}</span>
            </dd>
          </div>
          <div className="ch-fact">
            <dt>優勝メンバー</dt>
            <dd>
              <ul className="ch-roster">
                {c.roster.map((p) => <li key={p}>{p}</li>)}
              </ul>
            </dd>
          </div>
          <div className="ch-fact">
            <dt>賞金</dt>
            <dd>優勝 <b>{c.winnerPrize}</b><span className="ch-sep">/</span>総額 {c.prizePool}</dd>
          </div>
        </dl>
        <a className="ch-src" href={c.vlr} target="_blank" rel="noopener">VLR.gg で大会の結果を見る <span className="arrow" aria-hidden="true">→</span></a>
      </div>
    </article>
  );
}

export default async function ChampionsPage() {
  const site = await getSiteData();
  const ctx = new PageCtx('/champions', site);
  for (const c of CHAMPIONS) ctx.src([{ title: `Valorant Champions ${c.year}(VLR.gg)`, url: c.vlr }]);

  const first = CHAMPIONS[CHAMPIONS.length - 1].year;
  const last = CHAMPIONS[0].year;
  const byTeam = new Map<string, number[]>();
  for (const c of CHAMPIONS) byTeam.set(c.team, [...(byTeam.get(c.team) || []), c.year]);
  const multi = [...byTeam.entries()].filter(([, ys]) => ys.length > 1).map(([t, ys]) => [t, [...ys].sort((x, y) => x - y)] as const);
  const regions = titlesByRegion();
  const am = regions.find((r) => r.region === 'Americas')!;
  const pacFinals = CHAMPIONS.filter((c) => c.runnerUpRegion === 'Pacific');

  const stats: { n: number; unit: string; label: string; sub?: string }[] = [
    { n: CHAMPIONS.length, unit: '大会', label: `${first}–${last}年` },
    ...multi.map(([t, ys]) => ({ n: ys.length, unit: '回', label: `${t} の優勝`, sub: ys.join(' / ') })),
    { n: am.n, unit: '回', label: 'アメリカス勢の優勝', sub: '6大会中' },
    { n: regions.find((r) => r.region === 'Pacific')!.n, unit: '回', label: 'Pacific 勢の優勝', sub: pacFinals.length ? `最高は${pacFinals[0].year}年 ${pacFinals[0].runnerUp} の準優勝` : undefined },
  ];

  const top = (
    <Hero
      variant="plain"
      kicker={`Champions — ${first}–${last}`}
      title={<>World <span className="r">Champions</span></>}
      catchText="歴代の世界王者。"
      lead={<>VALORANT Champions は、毎年シーズンの最後に行われる世界大会です。{first}年から{last}年までの{CHAMPIONS.length}大会の優勝チームを紹介します。</>}
      extra={
        <div className="glance ld" style={sv({ '--i': 4 })}>
          <span className="glance-k en">At a glance</span>
          <div className="stats stats--4">
            {stats.map((s, i) => (
              <div key={i} className="stat">
                <span className="stat-num"><span data-count={s.n}>{s.n}</span><small>{s.unit}</small></span>
                <span className="stat-label">{s.label}{s.sub ? <span className="stat-sub">{s.sub}</span> : null}</span>
              </div>
            ))}
          </div>
        </div>
      }
    />
  );

  return (
    <SiteShell ctx={ctx} current="format" solidHead>
      {top}
      <Section id="winners" tone="dark" head={<SecHead id="winners" kicker="Winners" en="Year by Year" jp="年ごとの優勝チーム" lead="新しい大会から順に並べています。" />}>
        <nav className="ch-jump rv" aria-label="年へ移動">
          {CHAMPIONS.map((c) => <a key={c.year} href={`#y${c.year}`}><span className="en">{c.year}</span><small>{c.team}</small></a>)}
        </nav>
        <div className="ch-list">
          {CHAMPIONS.map((c, i) => <YearBlock key={c.year} c={c} ctx={ctx} i={i} />)}
        </div>
      </Section>

      <Section id="regions" tone="surface" head={<SecHead id="regions" kicker="By Region" en="Titles by Region" jp="地域ごとの優勝回数" />}>
        <ul className="ch-regions rv">
          {regions.map((r) => (
            <li key={r.region} className={`ch-reg${r.n ? '' : ' is-zero'}`}>
              <span className="ch-reg-name">{REGION_JA[r.region]}</span>
              <span className="ch-reg-bar" aria-hidden="true">{CHAMPIONS.map((c, k) => <i key={k} className={k < r.n ? 'on' : undefined} />)}</span>
              <span className="ch-reg-n en">{r.n}</span>
              <span className="ch-reg-y">{r.years.length ? r.years.join(' / ') : '—'}</span>
            </li>
          ))}
        </ul>
        <ul className="ch-notes rv">
          {multi.map(([t, ys]) => (
            <li key={t}>{t} は {ys.join('年と')}年に優勝し、Champions を2回制した初めてのチームになりました。2回の優勝メンバーは5人とも入れ替わっています。</li>
          ))}
          <li>Ethan は2023年(Evil Geniuses)と2025年(NRG)の2回、優勝メンバーに入っています。</li>
          {pacFinals.map((c) => (
            <li key={c.year}>Pacific のチームで決勝に進んだのは、{c.year}年の {c.runnerUp}(準優勝)だけです。</li>
          ))}
        </ul>
        <div className="btns rv">
          <Link className="btn btn--sm" href="/format#events">大会の種類を見る <Arrow /></Link>
        </div>
      </Section>
    </SiteShell>
  );
}
