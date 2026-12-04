import { notFound } from 'next/navigation';
import { AdminFrame } from '@/components/admin/AdminFrame';
import { NewsEditor } from '@/components/admin/NewsEditor';
import { adminNewsDraft, readOnly } from '@/lib/admin/data';
import { requireAdmin } from '@/lib/auth';
import { getTeams } from '@/lib/data';

export const metadata = { title: '記事の編集' };

export default async function EditNewsPage({ params }: { params: Promise<{ id: string }> }) {
  const v = await requireAdmin();
  const { id } = await params;
  const [draft, teams] = await Promise.all([adminNewsDraft(id), getTeams()]);
  if (!draft) notFound();
  return (
    <AdminFrame viewer={v} tab="news" path={`/admin/news/${id}`}>
      <NewsEditor key={id} initial={draft} teams={teams.map((t) => ({ slug: t.slug, name: t.name }))} readOnly={readOnly()} />
    </AdminFrame>
  );
}
