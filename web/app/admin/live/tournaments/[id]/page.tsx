// /admin/live/tournaments/[id] ('new' = create) — tournament editor + its matches.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/AdminFrame';
import { TournamentEditor } from '@/components/admin/live/TournamentEditor';
import { readOnly } from '@/lib/admin/data';
import { adminLiveCounts, adminTournament } from '@/lib/admin/live-data';
import { emptyTournament, tournamentToDraft } from '@/lib/admin/live-form';
import { requireAdmin } from '@/lib/auth';
import { getSiteData } from '@/lib/data';
import { shortWhen } from '@/lib/live/time';
import { teamView } from '@/lib/live/view';
import { liveTiles } from '../../tiles';

export const metadata = { title: '大会の編集' };

export default async function AdminTournamentPage({ params }: { params: Promise<{ id: string }> }) {
  const v = await requireAdmin();
  const { id } = await params;
  const isNew = id === 'new';
  if (!isNew && !/^\d+$/.test(id)) notFound();
  const [data, counts, site] = await Promise.all([isNew ? null : adminTournament(Number(id)), adminLiveCounts().catch(() => ({ live: 0, today: 0, late: 0, tournaments: 0 })), getSiteData()]);
  if (!isNew && !data) notFound();
  return (
    <AdminFrame viewer={v} tab="live" path={`/admin/live/tournaments/${id}`} tiles={liveTiles(counts)}>
      <p className="lv-back"><Link className="link-arrow" href="/admin/live">← LIVE・試合</Link></p>
      <h2 className="lv-h">{isNew ? '新しい大会' : data!.tournament.name_ja || data!.tournament.name}</h2>
      <TournamentEditor initial={data ? tournamentToDraft(data.tournament) : emptyTournament()} readOnly={readOnly()} />
      {data ? (
        <>
          <div className="adm-bar lv-bar">
            <h2 className="lv-h">試合 <small>{data.matches.length}</small></h2>
            {readOnly() ? null : <Link className="btn btn--sm" href={`/admin/live/matches/new?t=${data.tournament.id}`}>新しい試合 <span className="arrow" aria-hidden="true">→</span></Link>}
          </div>
          <ul className="adm-list lv-list">
            {data.matches.map((m) => (
              <li key={m.id} className="lv-item">
                <Link className="adm-row" href={`/admin/live/matches/${m.id}`}>
                  <span className={`adm-st lv-st--${m.status}`}>{m.status === 'live' ? 'LIVE' : m.status === 'finished' ? '終了' : '予定'}</span>
                  <span className="adm-row-main">
                    <span className="adm-row-t">{teamView(site, m.team1_slug, m.team1_name).name} vs {teamView(site, m.team2_slug, m.team2_name).name}{m.score1 != null ? `  ${m.score1}-${m.score2}` : ''}</span>
                    <span className="adm-row-meta">#{m.id} · {m.round_label || '—'} · {shortWhen(m.start_time, m.time_tbd)}{m.next_match_id ? ` · 勝者→#${m.next_match_id}` : ''}{m.loser_next_match_id ? ` · 敗者→#${m.loser_next_match_id}` : ''}</span>
                  </span>
                </Link>
                <Link className="btn btn--sm lv-score" href={`/admin/live/matches/${m.id}/score`}>スコア <span className="arrow" aria-hidden="true">→</span></Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </AdminFrame>
  );
}
