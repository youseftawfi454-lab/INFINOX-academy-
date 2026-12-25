import { notFound } from 'next/navigation';
import { AcademyShell } from '@/components/layout/AcademyShell';
import { LocaleRouteSync, type SupportedLocale } from '@/lib/i18n/locale-context';

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== 'ar' && locale !== 'en') {
    notFound();
  }
  const safeLocale: SupportedLocale = locale;

  return (
    <>
      <LocaleRouteSync locale={safeLocale} />
      <AcademyShell locale={safeLocale}>{children}</AcademyShell>
    </>
  );
}
