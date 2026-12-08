// /admin/site — サイト: トップページのいちばん上の画像。
import { AdminFrame } from '@/components/admin/AdminFrame';
import { HomeHeroEditor } from '@/components/admin/HomeHeroEditor';
import { readOnly } from '@/lib/admin/data';
import { requireAdmin } from '@/lib/auth';
import { getSiteSettings } from '@/lib/data';
import { HOME_IMG } from '@/lib/home';

export const metadata = { title: 'サイトの設定' };

export default async function AdminSitePage() {
  const v = await requireAdmin();
  const s = await getSiteSettings();
  const t = HOME_IMG.trophy;
  return (
    <AdminFrame viewer={v} tab="site" path="/admin/site" tiles={[]}>
      <HomeHeroEditor
        key={s.home_hero?.updated_at || 'default'}
        current={s.home_hero || null}
        fallback={{ src: t.src, portrait: t.portrait.src, alt: t.alt, credit: t.credit }}
        readOnly={readOnly()}
      />
    </AdminFrame>
  );
}
