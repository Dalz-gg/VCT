// /admin/* — admins only (each page calls requireAdmin() on the server), never indexed, always dynamic.
import type { Metadata } from 'next';

export const metadata: Metadata = { title: { default: '管理ページ', template: '%s｜管理ページ' }, robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
