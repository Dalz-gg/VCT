// Admin page frame: plain hero with counts (下書き / 予約 / 公開中 / 要確認コメント) + tabs. Server component.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SiteShell } from '@/components/layout/SiteShell';
import { adminCounts, readOnly } from '@/lib/admin/data';
import type { Viewer } from '@/lib/auth';
import { getSiteData } from '@/lib/data';
import { siteFixture } from '@/lib/data/settings';
import { PageCtx } from '@/lib/page';

export type AdminTile = [label: string, n: number, href: string, alert: boolean];

export async function AdminFrame({ viewer, tab, path, tiles: custom, children }: {
  viewer: Viewer;
  tab: 'news' | 'comments' | 'live' | 'teams' | 'site';
  path: string;
  /** replaces the news counts (LIVE pages pass their own) */
  tiles?: AdminTile[];
  children: ReactNode;
}) {
  const [site, counts] = await Promise.all([getSiteData(), custom ? Promise.resolve(null) : adminCounts()]);
  const ctx = new PageCtx(path, site);
  const ro = readOnly() && !(tab === 'site' && siteFixture());
  const tiles: AdminTile[] = custom || !counts ? custom || [] : [
    ['下書き', counts.draft, '/admin?status=draft', counts.draft > 0],
    ['予約', counts.scheduled, '/admin?status=scheduled', false],
    ['公開中', counts.published, '/admin?status=published', false],
    ['要確認コメント', counts.flagged, '/admin/comments', counts.flagged > 0],
  ];
  return (
    <SiteShell ctx={ctx} current="home" solidHead drawers={false}>
      <section className="hero hero--plain adm-hero">
        <div className="wrap hero-inner">
          <span className="kicker">Admin</span>
          <div className="adm-title-row">
            <h1 className="legal-title">管理ページ</h1>
            <p className="adm-who">
              {viewer.name}
              <span className="acct-role">{viewer.dev ? 'DEV ADMIN' : 'ADMIN'}</span>
            </p>
          </div>
          <ul className="adm-stats">
            {tiles.map(([l, n, h, alert]) => (
              <li key={l}>
                <Link className={`adm-stat${alert ? ' is-alert' : ''}`} href={h}>
                  <span className="adm-stat-n">{n}</span>
                  <span className="adm-stat-l">
                    {l}
                    <span className="arrow" aria-hidden="true">→</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <nav className="adm-tabs" aria-label="管理メニュー">
            <Link className="chip" href="/admin" aria-current={tab === 'news' ? 'page' : undefined}>ニュース</Link>
            <Link className="chip" href="/admin/comments" aria-current={tab === 'comments' ? 'page' : undefined}>コメント</Link>
            <Link className="chip" href="/admin/live" aria-current={tab === 'live' ? 'page' : undefined}>LIVE・試合</Link>
            <Link className="chip" href="/admin/teams" aria-current={tab === 'teams' ? 'page' : undefined}>チーム</Link>
            <Link className="chip" href="/admin/site" aria-current={tab === 'site' ? 'page' : undefined}>トップ画面</Link>
          </nav>
        </div>
      </section>
      <section className="sec sec--cream sec--tight adm">
        <div className="wrap">
          {ro ? (
            <p className="adm-banner" role="note">
              {tab === 'live' || tab === 'site'
                ? 'Supabase(NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)が未設定のため読み取り専用です。保存はできません。'
                : 'Supabase(NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)が未設定のため、JSON の記事を読み取り専用で表示しています。保存・公開・削除はできません。'}
            </p>
          ) : null}
          {viewer.dev ? <p className="adm-banner adm-banner--dev" role="note">DEV_ADMIN_BYPASS=1 の開発用表示です(本番ビルドでは無効)。</p> : null}
          {children}
        </div>
      </section>
    </SiteShell>
  );
}
