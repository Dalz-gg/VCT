// Share image for a tournament page: logo (when there is one), name, dates, place, status.
import { tournamentArtFlat } from '@/lib/live/art';
import { getTournamentPage } from '@/lib/live/data';
import { dateRange } from '@/lib/live/time';
import { tournamentName } from '@/lib/live/view';
import { C, clip, Frame, headSize, imgSrc, LogoTile, OG_SIZE, OG_TYPE, render, Tag } from '@/lib/og/card';

export const alt = 'VCT FAN の大会ページ';
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 300;

const ST = { upcoming: '開催前', live: '開催中', finished: '終了' } as const;

export default async function Image({ params }: { params: Promise<{ tournament: string }> }) {
  const slug = (await params).tournament;
  const { tournament: t } = await getTournamentPage(slug);
  const name = clip(t ? tournamentName(t) : '大会', 40);
  const logo = t ? await imgSrc(tournamentArtFlat(t.slug || slug)) : null;
  // with a logo the text column is narrower, so the headline steps down one size
  const nameSize = logo ? Math.round(headSize(name) * 0.82) : headSize(name);
  const text = (
    <div style={{ display: 'flex', flexDirection: 'column', maxWidth: logo ? 690 : 1040 }}>
      {t ? (
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 30 }}>
          <Tag solid={t.status === 'live'}>{ST[t.status]}</Tag>
          {t.region ? <div style={{ display: 'flex', fontSize: 28, color: C.dim, marginLeft: 20 }}>{t.region}</div> : null}
        </div>
      ) : null}
      <div style={{ display: 'flex', fontSize: nameSize, lineHeight: 1.25 }}>{name}</div>
      {t ? (
        <div style={{ display: 'flex', flexDirection: logo ? 'column' : 'row', fontSize: 32, color: C.dim, marginTop: 28 }}>
          <div style={{ display: 'flex' }}>{dateRange(t.start_date, t.end_date)}</div>
          {t.location ? <div style={{ display: 'flex', marginLeft: logo ? 0 : 16, marginTop: logo ? 8 : 0 }}>{clip(t.location, 24)}</div> : null}
        </div>
      ) : null}
    </div>
  );
  return render(
    <Frame kicker="TOURNAMENT">
      {logo ? (
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <LogoTile src={logo} short="" size={300} />
          <div style={{ display: 'flex', marginLeft: 56 }}>{text}</div>
        </div>
      ) : (
        text
      )}
    </Frame>,
  );
}
