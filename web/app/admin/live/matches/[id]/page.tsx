// /admin/live/matches/[id] ('new?t=<tournament id>' = create) — match editor + player stats per map (paste).
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/AdminFrame';
import { MatchEditor } from '@/components/admin/live/MatchEditor';
import { StatsPaste } from '@/components/admin/live/StatsPaste';
import { readOnly } from '@/lib/admin/data';
import { adminLiveCounts, adminLiveHome, adminMatch, adminTournament } from '@/lib/admin/live-data';
import { emptyMatch, matchToDraft } from '@/lib/admin/live-form';
import { requireAdmin } from '@/lib/auth';
import { getSiteData, getTeams } from '@/lib/data';
import { teamView } from '@/lib/live/view';
import { liveTiles } from '../../tiles';

export const metadata = { title: '試合の編集' };

export default async function AdminMatchPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const v = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === 'new';
  if (!isNew && !/^\d+$/.test(id)) notFound();
  const [data, home, counts, teams, site] = await Promise.all([
    isNew ? null : adminMatch(Number(id)),
    adminLiveHome(),
    adminLiveCounts().catch(() => ({ live: 0, today: 0, late: 0, tournaments: 0 })),
    getTeams(),
    getSiteData(),
  ]);
  if (!isNew && !data) notFound();
  const tid = data?.match.tournament_id ?? (sp.t && /^\d+$/.test(sp.t) ? Number(sp.t) : home.tournaments[0]?.id ?? null);
  const siblings = data ? data.siblings : tid ? (await adminTournament(tid))?.matches || [] : [];
  const tournaments = home.tournaments.map((t) => ({ id: t.id, name: t.name_ja || t.name, stages: t.stages }));
  const draft = data ? matchToDraft(data.match) : emptyMatch(tid, home.tournaments.find((t) => t.id === tid)?.stages[0]?.key || '');
  const label = (m: (typeof siblings)[number]) => `${m.round_label || '試合'} ${teamView(site, m.team1_slug, m.team1_name).short} vs ${teamView(site, m.team2_slug, m.team2_name).short}`;
  const lite = (slug: string | null, name: string | null) => {
    const t = teamView(site, slug, name);
    return { name: t.name, short: t.short, slug: t.slug, tc: t.tc, tca: t.tca };
  };
  return (
    <AdminFrame viewer={v} tab="live" path={`/admin/live/matches/${id}`} tiles={liveTiles(counts)}>
      <p className="lv-back">
        <Link className="link-arrow" href={tid ? `/admin/live/tournaments/${tid}` : '/admin/live'}>← 大会の試合一覧</Link>
      </p>
      <h2 className="lv-h">{data ? `${lite(data.match.team1_slug, data.match.team1_name).name} vs ${lite(data.match.team2_slug, data.match.team2_name).name}` : '新しい試合'}</h2>
      {data ? (
        <p className="lv-cta">
          <Link className="btn btn--solid" href={`/admin/live/matches/${data.match.id}/score`}>スコア入力(スマホ用) <span className="arrow" aria-hidden="true">→</span></Link>
        </p>
      ) : null}
      <MatchEditor
        initial={draft}
        tournaments={tournaments}
        siblings={siblings.map((m) => ({ id: m.id, label: label(m), start: m.start_time, tbd: m.time_tbd }))}
        teams={teams.map((t) => ({ slug: t.slug, name: t.name }))}
        readOnly={readOnly()}
      />
      {data ? (
        <section className="ed-box lv-stats" aria-labelledby="stats-h">
          <h2 className="lv-h" id="stats-h">選手スタッツ(マップごと)</h2>
          <StatsPaste
            matchId={data.match.id}
            maps={data.maps.map((mp) => ({ order: mp.map_order, name: mp.map_name, count: data.stats.filter((s) => s.match_map_id === mp.id).length }))}
            t1={lite(data.match.team1_slug, data.match.team1_name)}
            t2={lite(data.match.team2_slug, data.match.team2_name)}
            players={data.players.map((p) => ({ id: p.id, ign: p.ign, team_slug: p.team_slug }))}
            readOnly={readOnly()}
          />
        </section>
      ) : null}
    </AdminFrame>
  );
}
