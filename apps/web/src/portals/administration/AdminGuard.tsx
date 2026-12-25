'use client';

import type { SupportedLocale } from '@/lib/i18n/locale-context';
import type { UserRoleCode } from '@/lib/api/types';
import { PortalGuard } from '@/portals/shared/PortalAuthCore';
import { useAdminAuth } from './auth-context';

export const ADMIN_STAFF_ROLES: UserRoleCode[] = [
  'SUPER_ADMIN',
  'ACADEMY_MANAGER',
  'CONTENT_EDITOR',
  'SUPPORT_AGENT',
];

export function AdminGuard({
  locale,
  allowedRoles = ADMIN_STAFF_ROLES,
  children,
}: {
  locale: SupportedLocale;
  allowedRoles?: UserRoleCode[];
  children: React.ReactNode;
}) {
  const auth = useAdminAuth();

  return (
    <PortalGuard
      portalType="ADMINISTRATION"
      locale={locale}
      allowedRoles={allowedRoles}
      auth={auth}
      mfaSetupHref={`/${locale}/administration/security`}
    >
      {children}
    </PortalGuard>
  );
}
