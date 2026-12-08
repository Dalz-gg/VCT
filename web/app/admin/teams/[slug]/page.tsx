import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/AdminFrame';
import { TeamEditor } from '@/components/admin/TeamEditor';
import { teamToForm } from '@/lib/admin/team-form';
import { readOnly } from '@/lib/admin/data';
import { requireAdmin } from '@/lib/auth';
import { getTeam } from '@/lib/data';

export const metadata = { title: 'チームの編集' };

export default async function EditTeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const v = await requireAdmin();
  const { slug } = await params;
  const t = await getTeam(slug);
  if (!t) notFound();
  const edited = !!(t as typeof t & { _admin?: unknown })._admin;
  return (
    <AdminFrame viewer={v} tab="teams" path={`/admin/teams/${slug}`} tiles={[]}>
      <p className="adm-back">
        <Link className="link-arrow" href="/admin/teams"><span className="arrow" aria-hidden="true">←</span> チームの一覧</Link>
      </p>
      <TeamEditor key={`${slug}-${edited}`} slug={slug} initial={teamToForm(t)} edited={edited} readOnly={readOnly()} pageHref={t.inactive ? null : `/teams/${slug}`} />
    </AdminFrame>
  );
}
