'use client';

import { use } from 'react';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { InstructorGuard } from '@/portals/instructors/InstructorGuard';
import { InstructorShell } from '@/portals/instructors/InstructorShell';

export default function InstructorProtectedLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';

  return (
    <InstructorShell locale={locale}>
      <InstructorGuard locale={locale}>{children}</InstructorGuard>
    </InstructorShell>
  );
}
