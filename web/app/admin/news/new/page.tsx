import { AdminFrame } from '@/components/admin/AdminFrame';
import { NewsEditor } from '@/components/admin/NewsEditor';
import { emptyDraft } from '@/lib/admin/news-form';
import { readOnly } from '@/lib/admin/data';
import { requireAdmin } from '@/lib/auth';
import { getTeams } from '@/lib/data';

export const metadata = { title: '新しい記事' };

export default async function NewNewsPage() {
  const v = await requireAdmin();
  const teams = (await getTeams()).map((t) => ({ slug: t.slug, name: t.name }));
  return (
    <AdminFrame viewer={v} tab="news" path="/admin/news/new">
      <NewsEditor initial={emptyDraft()} teams={teams} readOnly={readOnly()} />
    </AdminFrame>
  );
}
