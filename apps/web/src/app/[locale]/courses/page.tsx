import { notFound } from 'next/navigation';
import { CoursesCatalogClient } from '@/components/courses/CoursesCatalogClient';
import { fetchPublicCourses } from '@/lib/api/academy-client';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

const ALLOWED_LEVELS = new Set(['01', '02', '03', '04']);

export default async function CoursesCatalogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ level?: string }>;
}) {
  const { locale } = await params;
  if (locale !== 'ar' && locale !== 'en') {
    notFound();
  }
  const safeLocale: SupportedLocale = locale;
  const resolvedSearch = await searchParams;
  const initialLevel =
    resolvedSearch?.level && ALLOWED_LEVELS.has(resolvedSearch.level)
      ? resolvedSearch.level
      : '';

  const { data } = await fetchPublicCourses();
  const filteredItems = initialLevel
    ? data.items.filter((item) => item.level.code === initialLevel)
    : data.items;

  return (
    <CoursesCatalogClient
      locale={safeLocale}
      initialItems={filteredItems}
      initialMeta={{
        ...data.meta,
        total: filteredItems.length,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      }}
      initialLevel={initialLevel}
    />
  );
}
