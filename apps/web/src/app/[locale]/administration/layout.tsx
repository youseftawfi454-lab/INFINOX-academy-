import type { Metadata } from 'next';
import { AdminAuthProvider } from '@/portals/administration/auth-context';

export const metadata: Metadata = {
  title: 'بوابة الإدارة المركزية | Administration Portal',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdministrationPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminAuthProvider>{children}</AdminAuthProvider>;
}
