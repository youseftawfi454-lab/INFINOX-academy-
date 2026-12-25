import { notFound } from 'next/navigation';
import { LiveSessionsClient } from '@/components/live/LiveSessionsClient';
import { fetchPublicLiveSessions } from '@/lib/api/academy-client';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export default async function LiveSessionsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== 'ar' && locale !== 'en') {
    notFound();
  }
  const safeLocale: SupportedLocale = locale;
  const { items } = await fetchPublicLiveSessions();

  return <LiveSessionsClient locale={safeLocale} initialItems={items} />;
}
