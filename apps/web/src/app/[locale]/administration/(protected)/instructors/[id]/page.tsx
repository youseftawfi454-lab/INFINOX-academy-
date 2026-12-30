'use client';

import { use } from 'react';
import { AdminUser360View } from '@/components/admin/AdminUser360View';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';

export default function AdministrationInstructorDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale: raw, id } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';

  return (
    <AdminGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT']}>
      <AdminUser360View userId={id} />
    </AdminGuard>
  );
}
