'use client';

import { createContext, useContext } from 'react';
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

const AdminGuardHostContext = createContext(false);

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
  const hasParentGuard = useContext(AdminGuardHostContext);

  // Outer layout AdminGuard already runs PortalGuard (auth, mandatory MFA gate,
  // and the single MFA recommendation banner). Nested page guards only need to
  // enforce stricter per-page allowedRoles checks without mounting a second banner.
  if (hasParentGuard && !auth.loading && auth.user && allowedRoles.includes(auth.user.roleCode)) {
    return <>{children}</>;
  }

  return (
    <AdminGuardHostContext.Provider value={true}>
      <PortalGuard
        portalType="ADMINISTRATION"
        locale={locale}
        allowedRoles={allowedRoles}
        auth={auth}
        mfaSetupHref={`/${locale}/administration/security`}
      >
        {children}
      </PortalGuard>
    </AdminGuardHostContext.Provider>
  );
}
