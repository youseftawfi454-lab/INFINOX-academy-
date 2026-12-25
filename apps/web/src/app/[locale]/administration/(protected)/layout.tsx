'use client';

import { use } from 'react';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';
import { AdminShell } from '@/portals/administration/AdminShell';

export default function AdministrationProtectedLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';

  return (
    <AdminShell locale={locale}>
      <AdminGuard locale={locale}>{children}</AdminGuard>
    </AdminShell>
  );
}
