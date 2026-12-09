// Share image for a tournament page: name, dates, place, status.
import { getTournamentPage } from '@/lib/live/data';
import { dateRange } from '@/lib/live/time';
import { tournamentName } from '@/lib/live/view';
import { C, clip, Frame, headSize, OG_SIZE, OG_TYPE, render, Tag } from '@/lib/og/card';

export const alt = 'VCT FAN の大会ページ';
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 300;

const ST = { upcoming: '開催前', live: '開催中', finished: '終了' } as const;

export default async function Image({ params }: { params: Promise<{ tournament: string }> }) {
  const { tournament: t } = await getTournamentPage((await params).tournament);
  const name = clip(t ? tournamentName(t) : '大会', 40);
  return render(
    <Frame kicker="TOURNAMENT">
      {t ? (
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 30 }}>
          <Tag solid={t.status === 'live'}>{ST[t.status]}</Tag>
          {t.region ? <div style={{ display: 'flex', fontSize: 28, color: C.dim, marginLeft: 20 }}>{t.region}</div> : null}
        </div>
      ) : null}
      <div style={{ display: 'flex', fontSize: headSize(name), lineHeight: 1.25, maxWidth: 1040 }}>{name}</div>
      {t ? (
        <div style={{ display: 'flex', fontSize: 32, color: C.dim, marginTop: 28 }}>
          {dateRange(t.start_date, t.end_date)}
          {t.location ? `  ${clip(t.location, 24)}` : ''}
        </div>
      ) : null}
    </Frame>,
  );
}
