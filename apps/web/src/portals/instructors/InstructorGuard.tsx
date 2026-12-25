'use client';

import type { SupportedLocale } from '@/lib/i18n/locale-context';
import type { UserRoleCode } from '@/lib/api/types';
import { PortalGuard } from '@/portals/shared/PortalAuthCore';
import { useInstructorAuth } from './auth-context';

export const INSTRUCTOR_PORTAL_ROLES: UserRoleCode[] = [
  'INSTRUCTOR',
  'SUPER_ADMIN',
  'ACADEMY_MANAGER',
];

export function InstructorGuard({
  locale,
  allowedRoles = INSTRUCTOR_PORTAL_ROLES,
  children,
}: {
  locale: SupportedLocale;
  allowedRoles?: UserRoleCode[];
  children: React.ReactNode;
}) {
  const auth = useInstructorAuth();

  return (
    <PortalGuard
      portalType="INSTRUCTORS"
      locale={locale}
      allowedRoles={allowedRoles}
      auth={auth}
      mfaSetupHref={`/${locale}/instructors/security`}
    >
      {children}
    </PortalGuard>
  );
}
