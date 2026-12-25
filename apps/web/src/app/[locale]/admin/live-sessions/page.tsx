'use client';

import { use } from 'react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import InstructorLiveSessionsPage from '@/app/[locale]/dashboard/instructor/live-sessions/page';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminLiveSessionsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';

  return (
    <DashboardRoleGuard
      locale={locale}
      allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR']}
      enforceAdminMfa
    >
      <InstructorLiveSessionsPage params={params} />
    </DashboardRoleGuard>
  );
}
