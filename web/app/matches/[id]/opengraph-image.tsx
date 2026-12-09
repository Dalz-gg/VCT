// Share image for a match: tournament / round, both teams (logo + name), the score (finished / live)
// or the start time in JST (upcoming).
import { getSiteData } from '@/lib/data';
import { getMatchPage } from '@/lib/live/data';
import { dayLabel, hm } from '@/lib/live/time';
import { matchView, type TeamView } from '@/lib/live/view';
import { C, clip, EN, Frame, imgSrc, LogoTile, OG_SIZE, OG_TYPE, render, Tag } from '@/lib/og/card';

export const alt = 'VCT FAN の試合ページ';
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 60;

const idOf = (s: string) => (/^\d{1,15}$/.test(s) ? Number(s) : NaN);

function Side({ t, logo, win }: { t: TeamView; logo: string | null; win: boolean | null }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 330, opacity: win === false ? 0.55 : 1 }}>
      <LogoTile src={logo} short={t.short} size={190} />
      <div style={{ display: 'flex', fontSize: 34, marginTop: 22, textAlign: 'center', justifyContent: 'center', maxWidth: 330 }}>{clip(t.name, 16)}</div>
    </div>
  );
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const [site, data] = await Promise.all([getSiteData(), getMatchPage(idOf((await params).id))]);
  const m0 = data.match;
  if (!m0) {
    return render(
      <Frame kicker="MATCH">
        <div style={{ display: 'flex', fontSize: 64 }}>試合</div>
      </Frame>,
    );
  }
  const m = matchView(site, m0, data.tournament ? [data.tournament] : []);
  const [l1, l2] = await Promise.all([imgSrc(m.t1.logo), imgSrc(m.t2.logo)]);
  const scored = m.status !== 'upcoming' && m.s1 != null && m.s2 != null;
  const head = [m.tournament?.name, m.stage, m.round].filter(Boolean).join('  ');
  const kicker = m.status === 'finished' ? 'MATCH RESULT' : m.status === 'live' ? 'LIVE NOW' : 'UPCOMING MATCH';
  const when = m.start ? `${dayLabel(m.start, true)}${m.tbd ? '' : ` ${hm(m.start)}`}` : '日程未定';
  const foot =
    m.status === 'finished' ? '試合終了' : m.status === 'live' ? '試合中' : `${when}${m.tbd || !m.start ? '' : ' 開始(日本時間)'}`;
  const w = (n: 1 | 2) => (m.status === 'finished' && m.winner ? m.winner === n : null);
  return render(
    <Frame
      kicker={kicker}
      foot={
        <div style={{ display: 'flex', alignItems: 'center' }}>
          {m.status === 'live' ? <Tag>LIVE</Tag> : null}
          <span style={{ marginLeft: m.status === 'live' ? 16 : 0, fontSize: 28, color: m.status === 'upcoming' ? C.cream : C.dim }}>{foot}</span>
          {m.bo ? <span style={{ marginLeft: 20, fontSize: 26, color: C.dim }}>Bo{m.bo}</span> : null}
        </div>
      }
    >
      <div style={{ display: 'flex', justifyContent: 'center', fontSize: 30, color: C.dim, marginBottom: 26, marginTop: 6 }}>{clip(head, 40)}</div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Side t={m.t1} logo={l1} win={w(1)} />
        <div style={{ display: 'flex', alignItems: 'center', fontFamily: EN, marginTop: -40 }}>
          {scored ? (
            <>
              <span style={{ fontSize: 150, color: w(1) === false ? C.dim : C.cream }}>{m.s1}</span>
              <div style={{ width: 44, height: 10, background: C.red, margin: '0 34px' }} />
              <span style={{ fontSize: 150, color: w(2) === false ? C.dim : C.cream }}>{m.s2}</span>
            </>
          ) : (
            <span style={{ fontSize: 110, color: C.red }}>VS</span>
          )}
        </div>
        <Side t={m.t2} logo={l2} win={w(2)} />
      </div>
    </Frame>,
  );
}
