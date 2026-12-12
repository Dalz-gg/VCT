// /admin/site — トップ画面: the home page's first screen (texts, buttons, image).
import { AdminFrame } from '@/components/admin/AdminFrame';
import { HomeTopEditor } from '@/components/admin/HomeTopEditor';
import { readOnly } from '@/lib/admin/data';
import { requireAdmin } from '@/lib/auth';
import { getHomeTop } from '@/lib/data';
import { HOME_TOP_DEFAULT, siteFixture } from '@/lib/data/settings';
import { hasSupabase } from '@/lib/supabase/env';

export const metadata = { title: 'トップ画面の設定' };

export default async function AdminSitePage() {
  const v = await requireAdmin();
  const s = await getHomeTop();
  const fixture = siteFixture();
  return (
    <AdminFrame viewer={v} tab="site" path="/admin/site" tiles={[]}>
      {fixture ? <p className="adm-banner adm-banner--dev" role="note">DEV_SITE_FIXTURE=1:保存はこの開発サーバーのメモリだけに入ります(本番ビルドでは無効)。</p> : null}
      <HomeTopEditor
        current={s.top}
        fallback={HOME_TOP_DEFAULT()}
        source={s.source}
        tableMissing={s.tableMissing}
        readOnly={readOnly() && !fixture}
        canUpload={hasSupabase() && !readOnly()}
      />
    </AdminFrame>
  );
}
