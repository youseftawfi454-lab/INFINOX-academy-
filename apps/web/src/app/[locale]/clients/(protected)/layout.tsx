'use client';

import { useParams } from 'next/navigation';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { ClientGuard } from '@/portals/clients/ClientGuard';
import { ClientShell } from '@/portals/clients/ClientShell';

export default function ClientsProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';

  return (
    <ClientGuard locale={locale}>
      <ClientShell locale={locale}>{children}</ClientShell>
    </ClientGuard>
  );
}
