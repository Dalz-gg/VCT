// Japan hub (japanIndexPage): only what no other page shows —
//   01 Japan tracker: where Japanese teams stand at each 2027 event (Kickoff → Champions)
//   02 Watch: the official Japanese broadcasts and the events held in Japan
//   03 Challenge: entering from Japan (eligibility, the qualifier funnel, no LCQ)
// The history stays on /japan/history (the series pager below links to it).
// Brackets / schedules live on /live, team lists on /teams/japan, the season rules on /format.
/* eslint-disable @next/next/no-img-element */
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SiteShell } from '@/components/layout/SiteShell';
import { PlatformIcon } from '@/components/live/PlatformIcon';
import { PagerSeries } from '@/components/ui/PagerSeries';
import { Arrow, Go, SoonPanel, Status } from '@/components/ui/primitives';
import { Hero, SecHead, Section } from '@/components/ui/sections';
import { getFormat, getJapan, getSiteData } from '@/lib/data';
import { hasTeamPage, teamLogoFile, teamOrStub } from '@/lib/derive';
import { getLiveOverview, getTournamentPage, japanQualifierSlug } from '@/lib/live/data';
import { JAPAN_IMG } from '@/lib/home';
import { PageCtx } from '@/lib/page';
import { arr, assetSrc, shortOf, str, sv, teamVars } from '@/lib/site';
import type { FactStatus, Format, JapanPathStep } from '@/lib/types';

export const metadata: Metadata = {
  title: '日本',
  description: '2027年の日本勢の現在地、日本語での観戦、日本からVCTに挑戦する条件をまとめています。',
};

const JP_QUALIFIER_SLUG = 'kickoff-2027-japan-qualifier';
const JP_PARTNERS = ['zeta-division', 'crazy-raccoon'];
const CITY_JP: Record<string, string> = { Bangkok: 'バンコク', Seoul: 'ソウル', Manila: 'マニラ', Valencia: 'バレンシア', Tokyo: '東京', Austin: 'オースティン' };
const OFFICIAL_JP = [
  { p: 'youtube', en: 'YouTube', t: 'VALORANT 公式(日本)', h: '@VALORANTjp', href: 'https://www.youtube.com/@VALORANTjp' },
  { p: 'twitch', en: 'Twitch', t: 'VALORANT 公式(日本)', h: 'valorant_jpn', href: 'https://www.twitch.tv/valorant_jpn' },
  { p: 'x', en: 'X', t: 'VALORANT Esports Japan', h: '@valesports_jp', href: 'https://x.com/valesports_jp' },
] as const;

const numIn = (s: unknown, re: RegExp, dflt: number) => {
  const m = str(s).match(re);
  return m ? Number(m[1]) : dflt;
};
/** 「1/11〜1/31」 → 「01.11 – 01.31」 */
const md = (s: unknown) =>
  str(s)
    .split('〜')
    .map((x) => x.trim().match(/^(\d{1,2})\/(\d{1,2})$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => `${m[1].padStart(2, '0')}.${m[2].padStart(2, '0')}`)
    .join(' – ');

const XIcon = () => (
  <svg viewBox="0 0 24 24" width={16} height={16} aria-hidden="true">
    <path fill="currentColor" d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.3L5.3 21H2.2l7.2-8.3L2 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z" />
  </svg>
);

export default async function JapanPage() {
  const [site, J, fmt, ov] = await Promise.all([getSiteData(), getJapan(), getFormat(), getLiveOverview()]);
  const ctx = new PageCtx('/japan', site);
  const kv = JAPAN_IMG.kv;
  ctx.credit(kv.credit);
  const top = (
    <Hero
      variant="plain"
      kicker="Japan — 2027"
      title={<>Japan <span className="r">Now</span></>}
      catchText="日本から、世界へ。"
      lead="日本勢の現在地、日本語での観戦、日本からの挑戦。"
      extra={
        <figure className="jkv ld" style={sv({ '--i': 4 })}>
          <img src={kv.src} srcSet={kv.srcSet} sizes="(min-width:1280px) 1200px, 100vw" width={kv.w} height={kv.h} alt={kv.alt} fetchPriority="high" />
        </figure>
      }
    />
  );
  // small photos of Japanese teams and venues (the trophy one is the home page's top image)
  ctx.credit(JAPAN_IMG.momentsCredit);
  const moments = (
    <section className="jm" aria-label="日本のチームと会場の写真">
      <div className="wrap">
      <ul className="jm-row">
        {JAPAN_IMG.moments.filter((m) => m.n !== 5).map((m, i) => (
          <li key={m.n} className="jm-item rv" style={sv({ '--d': i })}>
            <img src={m.src} alt={m.alt} width={m.w} height={m.h} loading="lazy" decoding="async" />
          </li>
        ))}
      </ul>
      </div>
    </section>
  );
  if (!J) {
    return (
      <SiteShell ctx={ctx} current="japan">
        {top}
        <Section id="soon" tone="cream"><SoonPanel text="このページは準備中です。" links={[['/japan/history', '日本シーンの歴史']]} /></Section>
      </SiteShell>
    );
  }
  ctx.asOf = str(J.as_of);
  const steps = arr<JapanPathStep>(J.path).filter((s) => s && s.step);
  const find = (re: RegExp) => steps.find((s) => re.test(s.step));
  const sEntry = find(/エントリー/);
  const sOQ = find(/Open Qualifiers|オープン予選/);
  const sPO = find(/Playoffs/);
  const sFI = find(/Finals/);
  const sLCQ = find(/LCQ/);
  const sCup = find(/Cup/);
  const nSeed = arr(J.invited_teams).length || 2;
  const nPass = numIn(sOQ?.text, /(\d+)チームがPlayoffs/, 6);
  const nFI = numIn(sFI?.text, /計(\d+)チームが出場/, 3);
  const nSlot = numIn(J.slots?.text, /出場枠は(\d+)枠/, 1);
  const nCup = numIn(J.slots?.text, /日本から毎回(\d+)チーム/, numIn(sCup?.text, /日本から各(\d+)チーム/, 3));
  const nOpen = numIn(arr<string>(J.open_questions).join(' '), /約(\d+)チーム/, 90);

  // ---- the Japan qualifier on the LIVE layer (bracket link + the winner once it is decided)
  const jpSlug = japanQualifierSlug(ov.tournaments) || (ov.configured ? JP_QUALIFIER_SLUG : null);
  const jpPage = jpSlug ? await getTournamentPage(jpSlug) : null;
  const jpHref = jpPage?.tournament ? `/live/${jpPage.tournament.slug}` : null;
  let winner: string | null = null;
  if (jpPage?.tournament?.status === 'finished') {
    const last = [...jpPage.matches].reverse().find((m) => m.status === 'finished' && m.score1 != null && m.score2 != null && m.score1 !== m.score2);
    if (last) winner = (last.score1! > last.score2! ? last.team1_slug : last.team2_slug) || null;
  }

  // ------------------------------------------------------------ 01. tracker
  const teamChip = (slug: string, tag: string) => {
    const t = teamOrStub(site, slug);
    const f = teamLogoFile(site, slug);
    const inner = (
      <>
        <span className="jt-logo" style={sv(teamVars(t.team_color))}>
          {f ? <img src={assetSrc(f)!} alt="" width={28} height={28} loading="lazy" /> : <span>{shortOf(t)}</span>}
        </span>
        <span className="jt-name">{t.name}</span>
        <span className="jt-tag">{tag}</span>
      </>
    );
    return hasTeamPage(site, slug) ? (
      <Link key={slug} className="jt-chip" href={`/teams/${slug}`}>{inner}</Link>
    ) : (
      <span key={slug} className="jt-chip">{inner}</span>
    );
  };
  const slotChip = (key: string, label: string, href?: string | null) =>
    href ? (
      <Link key={key} className="jt-chip jt-chip--slot" href={href}><span className="jt-logo">?</span><span className="jt-name">{label}</span><span className="jt-tag">LIVE →</span></Link>
    ) : (
      <span key={key} className="jt-chip jt-chip--slot"><span className="jt-logo">?</span><span className="jt-name">{label}</span></span>
    );
  const slots = (n: number, label: string) => (
    <span className="jt-slots" key="slots">
      <span className="jt-slot-boxes" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} />)}</span>
      <span className="jt-name">{label}</span>
    </span>
  );
  const finalsWhen = str(sFI?.dates).match(/(\d{1,2})月(\d{1,2})日[^〜]*〜(\d{1,2})日/);
  const finalsShort = finalsWhen ? `${finalsWhen[1]}/${finalsWhen[2]}〜${finalsWhen[3]}` : '';
  type Row = { en: string; jp: string; city: string; dates: string; status?: FactStatus | string; kind: string; teams: ReactNode[]; note?: string };
  const rows: Row[] = [];
  for (const c of arr<NonNullable<Format['cycles']>[number]>(fmt?.cycles)) {
    for (const st of arr<{ event: string; kind: string; city: string; dates: string; status?: string }>(c.steps)) {
      if (/Open Qualifiers/.test(st.event)) continue;
      const base = { en: st.event === 'Masters' ? `Masters ${st.city}` : st.event, city: CITY_JP[st.city] || st.city, dates: md(st.dates), status: st.status, kind: st.kind };
      if (st.event === 'Kickoff') {
        rows.push({
          ...base, jp: 'キックオフ',
          teams: [
            ...JP_PARTNERS.map((s) => teamChip(s, 'パートナー')),
            winner ? teamChip(winner, '日本予選 優勝') : slotChip('jpq', `日本予選の優勝チーム${finalsShort ? `(${finalsShort}の Finals で決定)` : ''}`, jpHref),
          ],
          note: `日本から最大${JP_PARTNERS.length + nSlot}チーム。`,
        });
      } else if (/^Cup/.test(st.event)) {
        rows.push({ ...base, jp: st.event === 'Cup 1' ? 'カップ 1' : 'カップ 2', teams: [slots(nCup, `日本のオープン枠 ${nCup}チーム(未定)`)], note: st.city === 'Tokyo' ? '日本開催' : '' });
      } else if (st.event === 'Masters') {
        rows.push({ ...base, jp: 'マスターズ', teams: [], note: st.city === 'Seoul' ? 'Kickoff の上位3チームが出場' : 'Cup 1 の上位チームが出場' });
      } else if (st.event === 'Champions') {
        rows.push({ ...base, jp: 'チャンピオンズ', teams: [], note: '1年の成績で出場チームが決まります' });
      }
    }
  }
  ctx.fact('Kickoff への日本の枠', J.slots);
  const tracker = (
    <Section
      id="now"
      tone="cream"
      num="01"
      head={<SecHead id="now" kicker="Japan Tracker" en="Where Japan Stands" jp="日本勢の現在地" lead="2027年の大会ごとに、日本のチームがどこまで来ているか。" />}
    >
      <ol className="jt">
        {rows.map((r, i) => (
          <li key={r.en} className={`jt-row jt-row--${r.kind}${r.note === '日本開催' ? ' is-home' : ''} rv`} style={sv({ '--d': i })}>
            <div className="jt-when">
              <span className="jt-date en">{r.dates || '未発表'}</span>
              <span className="jt-city">{r.city}</span>
            </div>
            <div className="jt-ev">
              <span className="jt-en en">{r.en}</span>
              <span className="jt-jp">{r.jp}</span>
              {r.note === '日本開催' ? <span className="jt-flag">日本開催</span> : null}
            </div>
            <div className="jt-teams">
              {r.teams.length ? r.teams : <span className="jt-none">日本勢：未定</span>}
              {r.note && r.note !== '日本開催' ? <span className="jt-note">{r.note}</span> : null}
            </div>
            <span className="jt-st"><Status s={r.status} /></span>
          </li>
        ))}
      </ol>
      <p className="jt-foot rv">
        <Link className="link-arrow" href="/format#flow">大会のしくみ・1年の流れ <Arrow /></Link>
      </p>
    </Section>
  );

  // ------------------------------------------------------------ 02. watch
  const venues = [
    sFI && { k: 'jpf', en: 'Japan Qualifier Finals', t: '日本予選 Finals', where: '東京・水道橋 シアターGロッソ', when: str(sFI.dates), end: '2026-12-12', status: sFI.status, href: jpHref },
    { k: 'cup2', en: 'Pacific Cup 2', t: 'VCT Pacific Cup 2', where: '東京(会場・チケットは未発表)', when: '2027年8月12日〜29日', end: '2027-08-29', status: arr<{ city: string; status?: string }>(fmt?.pacific_venues).find((v) => v.city === 'Tokyo')?.status || 'reported', href: null },
  ].filter(Boolean) as { k: string; en: string; t: string; where: string; when: string; end: string; status?: string; href: string | null }[];
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  if (sFI) ctx.fact('日本予選 Finals の会場・日程', sFI);
  const watch = (
    <Section id="watch" tone="dark" num="02" head={<SecHead id="watch" kicker="Watch in Japanese" en="Watch" jp="日本語で観る" lead="公式の日本語配信と、日本で開かれる大会。" />}>
      <div className="jw-ch rv">
        {OFFICIAL_JP.map((c) => (
          <a key={c.p} className={`jw-card jw-card--${c.p}`} href={c.href} target="_blank" rel="noopener">
            <span className="jw-ic">{c.p === 'x' ? <XIcon /> : <PlatformIcon p={c.p} />}</span>
            <span className="jw-body">
              <span className="jw-en en">{c.en}</span>
              <span className="jw-t">{c.t}</span>
              <span className="jw-h">{c.h}</span>
            </span>
            <span className="go" aria-hidden="true">↗</span>
          </a>
        ))}
      </div>
      <h3 className="jw-sub rv"><span className="en">Live in Japan</span>会場で観る</h3>
      <ul className="jw-venues">
        {venues.map((v, i) => {
          const past = v.end < today;
          const body = (
            <>
              <span className="jw-v-en en">{v.en}</span>
              <span className="jw-v-t">{v.t}</span>
              <span className="jw-v-where">{v.where}</span>
              <span className="jw-v-when">
                {v.when} {past ? <span className="jw-v-done">終了</span> : <Status s={v.status} />}
              </span>
            </>
          );
          return (
            <li key={v.k} className={`jw-venue${past ? ' is-past' : ''} rv`} style={sv({ '--d': i })}>
              {v.href ? <Link className="jw-v-link" href={v.href}>{body}<Go /></Link> : <div className="jw-v-link">{body}</div>}
            </li>
          );
        })}
      </ul>
    </Section>
  );

  // ------------------------------------------------------------ 03. challenge
  const funnel = [
    { n: `約${nOpen}`, en: 'Open Qualifiers', t: 'オープン予選に参加', w: 100 },
    { n: String(nPass), en: 'Playoffs', t: `Playoffsへ(＋シード${nSeed}チーム)`, w: 74 },
    { n: String(nFI), en: 'Finals', t: '東京のFinalsへ', w: 50 },
    { n: String(nSlot), en: 'Pacific Kickoff', t: 'Kickoffへ', w: 28, goal: true },
  ];
  const rules = [
    { k: '17+', t: '満17歳以上', s: 'Open Qualifiers の初戦の時点で' },
    { k: 'ASC 1', t: 'アセンダント1以上', s: 'ランクの条件' },
    { k: '3 / 5', t: '5人のうち3人以上が日本の居住者', s: 'Playoffs に進んだ後も守る必要があります' },
  ];
  if (sEntry) ctx.fact('日本予選のエントリー条件', sEntry);
  if (sOQ) ctx.fact('日本オープン予選', sOQ);
  if (sLCQ) ctx.fact('Kickoff LCQ の対象地域', sLCQ);
  const challenge = (
    <Section id="challenge" tone="cream" num="03" head={<SecHead id="challenge" kicker="From Japan" en="Challenge" jp="日本から挑戦する" lead={`日本からKickoffへ進めるのは、${nSlot}チームだけ。`} />}>
      <div className="jc">
        <ol className="jc-funnel rv" aria-label="日本予選の絞り込み">
          {funnel.map((f, i) => (
            <li key={f.en} className={`jc-step${f.goal ? ' is-goal' : ''}`} style={sv({ '--w': `${f.w}%`, '--d': i })}>
              <span className="jc-bar">
                <span className="jc-n en">{f.n}</span>
                <span className="jc-en en">{f.en}</span>
              </span>
              <span className="jc-t">{f.t}</span>
            </li>
          ))}
        </ol>
        <div className="jc-rules rv">
          <h3 className="jc-h"><span className="en">Entry</span>出場の条件</h3>
          <ul>
            {rules.map((r) => (
              <li key={r.k}>
                <span className="jc-k en">{r.k}</span>
                <span className="jc-rt">{r.t}<small>{r.s}</small></span>
              </li>
            ))}
          </ul>
          <p className="jc-warn">
            <b>LCQ(ラストチャンス予選)は日本が対象外。</b>日本予選で優勝できなければ、次の目標は Cup です。
          </p>
          <div className="jc-links">
            {jpHref ? <Link className="link-arrow" href={jpHref}>日本予選のトーナメント表 <Arrow /></Link> : null}
            <Link className="link-arrow" href="/format#paths">パートナーとオープンのちがい <Arrow /></Link>
          </div>
        </div>
      </div>
    </Section>
  );

  return (
    <SiteShell ctx={ctx} current="japan">
      {top}
      {moments}
      {tracker}
      {watch}
      {challenge}
      <PagerSeries path="/japan" group="japan" />
    </SiteShell>
  );
}
