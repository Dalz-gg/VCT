// /admin/live/matches/[id]/score — phone-first live scoring (big buttons), no site chrome beyond the admin frame.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Scorer } from '@/components/admin/live/Scorer';
import { SiteShell } from '@/components/layout/SiteShell';
import { readOnly } from '@/lib/admin/data';
import { adminMatch } from '@/lib/admin/live-data';
import { requireAdmin } from '@/lib/auth';
import { getSiteData } from '@/lib/data';
import { teamView } from '@/lib/live/view';
import { PageCtx } from '@/lib/page';

export const metadata = { title: 'スコア入力' };

export default async function ScorePage({ params }: { params: Promise<{ id: string }> }) {
  const v = await requireAdmin();
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const [data, site] = await Promise.all([adminMatch(Number(id)), getSiteData()]);
  if (!data) notFound();
  const ctx = new PageCtx(`/admin/live/matches/${id}/score`, site);
  const lite = (slug: string | null, name: string | null) => {
    const t = teamView(site, slug, name);
    return { name: t.name, short: t.short, slug: t.slug, tc: t.tc, tca: t.tca };
  };
  const ro = readOnly();
  return (
    <SiteShell ctx={ctx} current="live" solidHead drawers={false}>
      <section className="sec sec--dark sc-sec">
        <div className="wrap">
          <p className="sc-nav">
            <Link className="link-arrow" href={`/admin/live/matches/${id}`}>← 試合の編集</Link>
            <a className="link-arrow" href={`/matches/${id}`} target="_blank" rel="noopener">公開ページ ↗</a>
          </p>
          {ro ? <p className="adm-banner">Supabase が未設定のため読み取り専用です。{v.dev ? '(DEV_ADMIN_BYPASS)' : ''}</p> : null}
          <h1 className="sr-only">スコア入力</h1>
          <Scorer initial={{ match: data.match, maps: data.maps }} t1={lite(data.match.team1_slug, data.match.team1_name)} t2={lite(data.match.team2_slug, data.match.team2_name)} readOnly={ro} />
        </div>
      </section>
    </SiteShell>
  );
}
