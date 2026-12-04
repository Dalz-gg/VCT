// /me — the visitor's profile: Discord name + avatar, 推しチーム, いいねした記事. Dynamic (cookies).
import type { Metadata } from 'next';
import Link from 'next/link';
import { FavTeamForm } from '@/components/account/FavTeamForm';
import { LoginButton } from '@/components/account/LoginButton';
import { SiteShell } from '@/components/layout/SiteShell';
import { Avatar } from '@/components/ui/Avatar';
import { getViewer } from '@/lib/auth';
import { getSiteData } from '@/lib/data';
import { PageCtx } from '@/lib/page';
import { dotDate } from '@/lib/site';
import { devAdminBypass, hasSupabase } from '@/lib/supabase/env';
import { createServerSupabase } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'プロフィール', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function MePage() {
  const site = await getSiteData();
  const ctx = new PageCtx('/me', site);
  const v = await getViewer();

  let liked: { id: string; title: string; date: string }[] = [];
  if (v?.id) {
    const sb = await createServerSupabase();
    const { data } = (await sb?.from('news_likes').select('news_id, created_at').eq('profile_id', v.id).order('created_at', { ascending: false }).limit(100)) || { data: null };
    const byId = new Map(site.news.map((n) => [n.id, n]));
    liked = ((data || []) as { news_id: string }[]).map((r) => byId.get(r.news_id)).filter((n) => !!n).map((n) => ({ id: n!.id, title: n!.title, date: n!.date }));
  }
  const teams = site.teams.map((t) => ({
    slug: t.slug,
    name: t.name,
    group: site.partnerSlugs.has(t.slug) ? 'Pacific パートナー' : t.region === 'Japan' || t.country === 'JP' ? '日本' : 'そのほか',
  }));

  let body;
  if (!hasSupabase() && !devAdminBypass()) {
    body = (
      <div className="eng-soon">
        <span className="en">Coming Soon</span>
        <p>ログイン機能は準備中です。</p>
      </div>
    );
  } else if (!v) {
    body = (
      <div className="me-login">
        <p className="lead">ログインすると、コメントに Discord の名前とアイコンが表示され、推しチームを登録できます。</p>
        <div className="btns" style={{ marginTop: 24 }}>
          <LoginButton next="/me" />
        </div>
        <p className="muted" style={{ marginTop: 16, fontSize: 13 }}>
          保存する情報は<Link href="/privacy">プライバシーポリシー</Link>をご覧ください。
        </p>
      </div>
    );
  } else {
    body = (
      <>
        <div className="me-card">
          <Avatar src={v.avatarUrl} name={v.name} size={72} />
          <div>
            <p className="me-name">{v.name}</p>
            <p className="me-sub">
              <span className="cmt-badge">Discord</span>
              {v.isAdmin ? <span className="acct-role">{v.dev ? 'DEV ADMIN' : 'ADMIN'}</span> : null}
            </p>
          </div>
        </div>
        {v.dev ? <p className="eng-note">DEV_ADMIN_BYPASS の開発用表示です(本番では使えません)。</p> : null}

        <h2 className="me-h">推しチーム</h2>
        <FavTeamForm teams={teams} current={v.favTeam} disabled={!v.id} />

        <h2 className="me-h">いいねした記事</h2>
        {liked.length ? (
          <ul className="me-likes">
            {liked.map((n) => (
              <li key={n.id}>
                <Link className="me-like" href={`/news/${n.id}`}>
                  <time className="news-date" dateTime={n.date}>{dotDate(n.date)}</time>
                  <span className="me-like-t">{n.title}</span>
                  <span className="arrow" aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="eng-empty">まだありません。ニュースの「いいね」がここに並びます。</p>
        )}

        <div className="me-foot">
          {v.isAdmin ? (
            <Link className="link-arrow" href="/admin">管理ページ <span className="arrow">→</span></Link>
          ) : null}
          {v.dev ? null : (
            <form action="/auth/signout" method="post">
              <button type="submit" className="btn btn--sm">ログアウト</button>
            </form>
          )}
        </div>
      </>
    );
  }

  return (
    <SiteShell ctx={ctx} current="home" solidHead drawers={false}>
      <section className="hero hero--plain">
        <div className="wrap wrap--narrow hero-inner">
          <span className="kicker ld">My Page</span>
          <h1 className="ld legal-title">プロフィール</h1>
        </div>
      </section>
      <section className="sec sec--cream sec--tight">
        <div className="wrap wrap--narrow">{body}</div>
      </section>
    </SiteShell>
  );
}
