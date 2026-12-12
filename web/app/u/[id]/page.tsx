// /u/[id] — a member's public community profile (id = VCT FAN profile id, the key of the public ranking rows).
// Shown only for members in the public ranking (Discord login + 「ランキングに表示する」 on); anyone else and unknown ids
// get the same 「非公開」 notice. Data: the synced snapshot (lib/community/profile.ts); the card image comes from the bot
// through /api/u/[id]/card, which checks the same rule again. Linked from comments and the ranking. noindex.
import type { Metadata } from 'next';
import Link from 'next/link';
import { n, SyncTime } from '@/components/community/bits';
import { SiteShell } from '@/components/layout/SiteShell';
import { AchievementExplorer } from '@/components/member/AchievementExplorer';
import { ProfileCard } from '@/components/member/ProfileCard';
import { Predictions, Ranks, StatusBlock } from '@/components/member/Snapshot';
import { Avatar } from '@/components/ui/Avatar';
import { getViewer } from '@/lib/auth';
import { botCatalog } from '@/lib/bot/client';
import { categoriesFromSnapshot } from '@/lib/community/achievements';
import { FIXTURE_DEV_PROFILE } from '@/lib/community/fixture';
import { getPublicProfile, profileCardAvailable } from '@/lib/community/profile';
import { getSiteData } from '@/lib/data';
import { PageCtx } from '@/lib/page';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const p = await getPublicProfile(id);
  return { title: p.row ? `${p.row.name} のプロフィール` : 'プロフィール', robots: { index: false, follow: false } };
}

export default async function ProfilePage({ params }: Props) {
  const { id } = await params;
  const [site, p, v] = await Promise.all([getSiteData(), getPublicProfile(id), getViewer()]);
  const ctx = new PageCtx(`/u/${id}`, site);
  const row = p.row;
  const isMe = !!row && !!v && (v.id === row.profile_id || (!!v.dev && p.fixture && row.profile_id === FIXTURE_DEV_PROFILE));
  const catalog = row && p.achievements ? await botCatalog() : null;

  let body;
  if (p.state === 'off' || p.state === 'missing') {
    body = (
      <div className="soon">
        <span className="en">Coming Soon</span>
        <p>メンバーのプロフィールは準備中です。</p>
      </div>
    );
  } else if (p.state === 'error') {
    body = <p className="cm-empty">読み込めませんでした。しばらくしてから開き直してください。</p>;
  } else if (!row) {
    body = (
      <div className="mb-off mb-off--private" role="status">
        <p className="mb-off-en en" aria-hidden="true">Private</p>
        <div className="mb-off-t">
          <h2>このプロフィールは非公開です</h2>
          <p>
            プロフィールを見られるのは、VCT FAN に Discord でログインし、マイページの「ランキングに表示する」をオンにしているメンバーだけです。
          </p>
          <div className="btns">
            <Link className="btn btn--sm" href="/community">ランキングを見る <span className="arrow" aria-hidden="true">→</span></Link>
          </div>
        </div>
      </div>
    );
  } else {
    const ranks = <Ranks members={p.members} me={row} />;
    const card = profileCardAvailable();
    body = (
      <>
        {p.fixture ? <p className="fixture-note mb-fx">DEV_COMMUNITY_FIXTURE：開発用のサンプルデータです(本番ビルドでは無効)。</p> : null}
        {isMe ? (
          <p className="pf-me">
            <span>あなたの公開プロフィールです。ほかの人にはこのように見えます。</span>
            <Link className="link-arrow" href="/me">マイページへ <span className="arrow" aria-hidden="true">→</span></Link>
          </p>
        ) : null}
        {card ? (
          <div className="mb-top mb-top--profile">
            <div className="mb-stage-card">
              <ProfileCard src={`/api/u/${row.profile_id}/card`} label={`${row.name} のプロフィールカード`} />
            </div>
            <div className="pf-side">{ranks}</div>
          </div>
        ) : null}
        <StatusBlock m={row} />
        {card ? null : ranks}
        <Predictions self={row} />
        <section className="cm-block" aria-labelledby="pf-ach-h">
          <div className="cm-block-head">
            <h3 id="pf-ach-h"><span className="en">Achievements</span>実績</h3>
          </div>
          {p.achievements ? (
            <AchievementExplorer
              cats={categoriesFromSnapshot(p.achievements, catalog)}
              label={`${row.name} の実績のカテゴリー`}
              note={catalog ? undefined : 'いまは解除した実績だけを表示しています。'}
            />
          ) : (
            <p className="cm-empty">解除した実績は {n(row.achievement_count)}個です。くわしい一覧は準備中です。</p>
          )}
        </section>
      </>
    );
  }

  return (
    <SiteShell ctx={ctx} current="community" parent="/community" leaf={row ? row.name : 'プロフィール'} solidHead drawers={false}>
      <section className="mb-head mb-head--me">
        <div className="wrap">
          <Link className="mb-back" href="/community">
            <span className="mb-back-ar" aria-hidden="true">←</span>
            ランキング
          </Link>
          {row ? (
            <div className="me-id">
              <Avatar src={row.avatar_url} name={row.name} size={72} />
              <div className="me-id-t">
                <span className="kicker ld">Profile</span>
                <h1 className="me-name ld" style={{ ['--i' as string]: 1 }}>{row.name}</h1>
                <p className="me-sub">
                  <span className="cmt-badge">Discord</span>
                  {row.title ? <span className="cm-title-tag">{row.title}</span> : null}
                  {isMe ? <span className="cm-you">あなた</span> : null}
                </p>
              </div>
              <p className="me-id-sync">
                {p.guild ? <span className="cm-guild">{p.guild.name}</span> : null}
                <SyncTime iso={row.synced_at} rel />
              </p>
            </div>
          ) : (
            <div className="mb-head-t">
              <span className="kicker ld">Profile</span>
              <h1 className="mb-head-h ld" style={{ ['--i' as string]: 1 }}>プロフィール</h1>
            </div>
          )}
        </div>
      </section>
      <section className="sec sec--dark mb-sec" aria-label={row ? `${row.name} のコミュニティの成績` : undefined}>
        <div className="wrap">{body}</div>
      </section>
    </SiteShell>
  );
}
