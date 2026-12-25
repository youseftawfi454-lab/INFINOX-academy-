import { notFound } from 'next/navigation';
import { HomePageClient } from '@/components/HomePageClient';
import { fetchHomepageData } from '@/lib/api/academy-client';

export default async function LocalizedHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== 'ar' && locale !== 'en') {
    notFound();
  }

  const data = await fetchHomepageData();
  return <HomePageClient data={data} initialLocale={locale} />;
}
