// /admin/teams — チーム: Pacific / 日本 / その他 の一覧。押すと編集。
/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { AdminFrame } from '@/components/admin/AdminFrame';
import { requireAdmin } from '@/lib/auth';
import { getSiteData } from '@/lib/data';
import { isRegion, pacificOrder, teamLogoFile } from '@/lib/derive';
import { assetSrc, shortOf, sv, teamVars } from '@/lib/site';
import type { Team } from '@/lib/types';

export const metadata = { title: 'チームの編集' };

const isEdited = (t: Team) => !!(t as Team & { _admin?: unknown })._admin;

export default async function AdminTeamsPage() {
  const v = await requireAdmin();
  const site = await getSiteData();
  const pac = pacificOrder(site).map((x) => x.team).filter((t): t is Team => site.bySlug.has(t.slug)).map((t) => site.bySlug.get(t.slug)!);
  const seen = new Set(pac.map((t) => t.slug));
  const jp = site.teams.filter((t) => !seen.has(t.slug) && isRegion(t, 'Japan')).sort((a, b) => Number(!!a.inactive) - Number(!!b.inactive) || a.name.localeCompare(b.name));
  jp.forEach((t) => seen.add(t.slug));
  const other = site.teams.filter((t) => !seen.has(t.slug));
  const edited = site.teams.filter(isEdited).length;
  const group = (title: string, list: Team[]) =>
    list.length ? (
      <section className="adm-tg">
        <h2 className="adm-tg-h">{title} <small>{list.length}</small></h2>
        <ul className="adm-teams">
          {list.map((t) => {
            const f = teamLogoFile(site, t.slug);
            return (
              <li key={t.slug}>
                <Link className="adm-team" href={`/admin/teams/${t.slug}`} style={sv(teamVars(t.team_color))}>
                  <span className="adm-team-logo">{f ? <img src={assetSrc(f)!} alt="" loading="lazy" /> : <b>{shortOf(t)}</b>}</span>
                  <span className="adm-team-n">
                    {t.name}
                    <small>
                      {isEdited(t) ? '編集済み' : '元のデータ'}
                      {t.inactive ? ' · 活動休止' : ''}
                    </small>
                  </span>
                  <span className="arrow" aria-hidden="true">→</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    ) : null;
  return (
    <AdminFrame viewer={v} tab="teams" path="/admin/teams" tiles={[['チーム', site.teams.length, '/admin/teams', false], ['編集済み', edited, '/admin/teams', false]]}>
      {group('Pacific パートナー', pac)}
      {group('日本のチーム', jp)}
      {group('その他', other)}
    </AdminFrame>
  );
}
