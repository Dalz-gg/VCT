// GET /api/me — header account button state. Never cached.
import { getViewer } from '@/lib/auth';
import { json } from '@/lib/engagement/server';
import { devAdminBypass, hasSupabase } from '@/lib/supabase/env';

export async function GET() {
  if (!hasSupabase() && !devAdminBypass()) return json({ configured: false, user: null });
  const v = await getViewer();
  return json({
    configured: true,
    user: v ? { name: v.name, avatar: v.avatarUrl, isAdmin: v.isAdmin, dev: !!v.dev } : null,
  });
}
