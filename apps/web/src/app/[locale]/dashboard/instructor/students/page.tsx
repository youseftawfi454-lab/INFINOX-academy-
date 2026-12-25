'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { FilterBar, ResponsiveDataTable, type DataColumn } from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { coursesApi } from '@/lib/api/services';
import type { CourseListItem } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function InstructorStudentsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [courses, setCourses] = useState<CourseListItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await coursesApi.list({ page: 1, limit: 30, search: search || undefined });
      setCourses(res.items ?? []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns: DataColumn<CourseListItem>[] = [
    {
      key: 'course',
      header: messages.instructor.courseTitleCol,
      render: (row) => (
        <span className="font-bold text-white">{locale === 'ar' ? row.titleAr : row.titleEn}</span>
      ),
    },
    {
      key: 'level',
      header: messages.instructor.levelLabel,
      render: (row) => (
        <span dir="ltr" className="font-mono text-copper-amber">
          {row.level.code}
        </span>
      ),
    },
    {
      key: 'tier',
      header: messages.instructor.requiredTierLabel,
      render: (row) => <TierBadge tier={row.requiredTier} />,
    },
    {
      key: 'enrollments',
      header: messages.instructor.enrolledCountCol,
      render: (row) => (
        <span dir="ltr" className="font-mono font-bold text-gold-cta">
          {row._count?.enrollments ?? 0}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">{messages.instructor.navStudents}</h2>
        <p className="text-xs text-ink-secondary">{messages.instructor.studentsPrivacyNotice}</p>
      </div>

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={messages.dashboard.searchPlaceholder}
      />

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}

      {loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <ResponsiveDataTable
          rows={courses}
          columns={columns}
          emptyTitle={messages.instructor.emptyStudentsTitle}
          emptyDescription={messages.instructor.emptyStudentsDesc}
        />
      )}
    </div>
  );
}
