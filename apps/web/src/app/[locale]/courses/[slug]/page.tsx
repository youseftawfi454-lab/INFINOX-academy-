import { notFound } from 'next/navigation';
import { CourseDetailClient } from '@/components/courses/CourseDetailClient';
import { fetchPublicCourseDetail } from '@/lib/api/academy-client';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (locale !== 'ar' && locale !== 'en') {
    notFound();
  }
  const safeLocale: SupportedLocale = locale;
  const decodedSlug = decodeURIComponent(slug);
  const { detail } = await fetchPublicCourseDetail(decodedSlug);

  return (
    <CourseDetailClient
      locale={safeLocale}
      slug={decodedSlug}
      initialCourse={detail}
    />
  );
}
