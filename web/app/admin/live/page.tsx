// /admin/live — LIVE・試合: matches that need attention (live / result missing / next) with スコア入力, tournaments.
import Link from 'next/link';
import { AdminFrame } from '@/components/admin/AdminFrame';
import { adminLiveCounts, adminLiveHome } from '@/lib/admin/live-data';
import { readOnly } from '@/lib/admin/data';
import { requireAdmin } from '@/lib/auth';
import { getSiteData } from '@/lib/data';
import { shortWhen, dateRange } from '@/lib/live/time';
import { teamView } from '@/lib/live/view';
import { liveTiles } from './tiles';

export const metadata = { title: 'LIVE・試合' };

export default async function AdminLivePage() {
  const v = await requireAdmin();
  let error = '';
  let home: Awaited<ReturnType<typeof adminLiveHome>> = { tournaments: [], active: [] };
  let counts = { live: 0, today: 0, late: 0, tournaments: 0 };
  try {
    [home, counts] = await Promise.all([adminLiveHome(), adminLiveCounts()]);
  } catch (e) {
    error = (e as Error).message;
  }
  const site = await getSiteData();
  const now = Date.now();
  const tName = new Map(home.tournaments.map((t) => [t.id, t.short_name || t.name_ja || t.name]));
  return (
    <AdminFrame viewer={v} tab="live" path="/admin/live" tiles={liveTiles(counts)}>
      {error ? <p className="cmt-err">読み込めませんでした：{error}{/relation|column/.test(error) ? '(supabase/setup-0007.sql を実行してください)' : ''}</p> : null}
      <h2 className="lv-h" id="active">いまの試合</h2>
      {home.active.length ? (
        <ul className="adm-list lv-list">
          {home.active.map((m) => {
            const a = teamView(site, m.team1_slug, m.team1_name);
            const b = teamView(site, m.team2_slug, m.team2_name);
            const late = m.status === 'upcoming' && !m.time_tbd && !!m.start_time && Date.parse(m.start_time) < now - 3600e3;
            return (
              <li key={m.id} className="lv-item">
                <Link className="adm-row" href={`/admin/live/matches/${m.id}`}>
                  <span className={`adm-st lv-st--${late ? 'late' : m.status}`}>{m.status === 'live' ? 'LIVE' : late ? '結果待ち' : '予定'}</span>
                  <span className="adm-row-main">
                    <span className="adm-row-t">{a.name} vs {b.name}</span>
                    <span className="adm-row-meta">{shortWhen(m.start_time, m.time_tbd)} · {(m.tournament_id && tName.get(m.tournament_id)) || ''} · {m.round_label || ''}{m.score1 != null ? ` · ${m.score1}-${m.score2}` : ''}</span>
                  </span>
                </Link>
                <Link className={`btn btn--sm${m.status === 'live' ? ' btn--solid' : ''} lv-score`} href={`/admin/live/matches/${m.id}/score`}>
                  スコア入力 <span className="arrow" aria-hidden="true">→</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="eng-empty">終わっていない試合はありません。</p>
      )}
      <div className="adm-bar lv-bar">
        <h2 className="lv-h" id="tournaments">大会</h2>
        {readOnly() ? null : (
          <Link className="btn btn--sm" href="/admin/live/tournaments/new">新しい大会 <span className="arrow" aria-hidden="true">→</span></Link>
        )}
      </div>
      {home.tournaments.length ? (
        <ul className="adm-list">
          {home.tournaments.map((t) => (
            <li key={t.id}>
              <Link className="adm-row" href={`/admin/live/tournaments/${t.id}`}>
                <span className={`adm-st lv-st--${t.status}`}>{t.status === 'live' ? '開催中' : t.status === 'upcoming' ? '開催前' : '終了'}</span>
                <span className="adm-row-main">
                  <span className="adm-row-t">{t.name_ja || t.name}{t.is_featured ? ' ★' : ''}</span>
                  <span className="adm-row-meta">/live/{t.slug} · {dateRange(t.start_date, t.end_date)}{t.source && t.source !== 'manual' ? ` · ${t.source}` : ''}</span>
                </span>
                <span className="adm-row-go">編集<span className="arrow" aria-hidden="true">→</span></span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="eng-empty">大会はまだありません。日本予選は supabase/seed/seed-live.sql で入ります。</p>
      )}
    </AdminFrame>
  );
}
