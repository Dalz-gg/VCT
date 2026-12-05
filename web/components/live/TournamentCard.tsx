// Tournament link card (featured tournaments on /live, header of /live/[slug] uses its own hero).
import Link from 'next/link';
import { dateRange } from '@/lib/live/time';
import type { Tournament } from '@/lib/live/types';
import { Go } from '../ui/primitives';

const ST: Record<Tournament['status'], string> = { upcoming: '開催前', live: '開催中', finished: '終了' };

export function TournamentCard({ t, d = 0 }: { t: Tournament; d?: number }) {
  return (
    <Link className={`card tcard tcard--${t.status} rv`} href={`/live/${t.slug}`} style={{ ['--d' as string]: d }}>
      <span className={`pill${t.status === 'live' ? ' pill--on' : t.status === 'finished' ? ' pill--done' : ''}`}>{ST[t.status]}</span>
      <span className="tcard-name">{t.name_ja || t.name}</span>
      {t.name_ja ? <span className="tcard-en">{t.name}</span> : null}
      <span className="tcard-meta">
        {dateRange(t.start_date, t.end_date)}
        {t.location ? <><br />{t.location}</> : null}
      </span>
      <Go />
    </Link>
  );
}
