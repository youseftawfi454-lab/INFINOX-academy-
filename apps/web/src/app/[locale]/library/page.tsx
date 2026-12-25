import { notFound } from 'next/navigation';
import { LibraryCatalogClient } from '@/components/library/LibraryCatalogClient';
import { fetchPublicBooks } from '@/lib/api/academy-client';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export default async function LibraryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== 'ar' && locale !== 'en') {
    notFound();
  }
  const safeLocale: SupportedLocale = locale;
  const { data } = await fetchPublicBooks();

  return <LibraryCatalogClient locale={safeLocale} initialItems={data.items} />;
}
