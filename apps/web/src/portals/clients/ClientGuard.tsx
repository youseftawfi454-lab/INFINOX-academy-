'use client';

import { PortalGuard } from '@/portals/shared/PortalAuthCore';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { CLIENT_PORTAL_ALLOWED_ROLES } from './api';
import { useClientAuth } from './auth-context';

export function ClientGuard({
  locale,
  children,
}: {
  locale: SupportedLocale;
  children: React.ReactNode;
}) {
  const auth = useClientAuth();

  return (
    <PortalGuard
      portalType="CLIENTS"
      locale={locale}
      allowedRoles={CLIENT_PORTAL_ALLOWED_ROLES}
      auth={auth}
      mfaSetupHref={`/${locale}/clients/settings`}
    >
      {children}
    </PortalGuard>
  );
}
