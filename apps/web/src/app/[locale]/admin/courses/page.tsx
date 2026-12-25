'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Settings2 } from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import {
  FilterBar,
  ResponsiveDataTable,
  type DataColumn,
} from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { contentAdminApi } from '@/lib/api/dashboard-services';
import type { PublishStatusCode } from '@/lib/api/dashboard-types';
import { coursesApi } from '@/lib/api/services';
import type { CourseListItem } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminCoursesPage({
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
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await coursesApi.list({ page: 1, limit: 40, search: search || undefined });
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

  const handleStatusChange = async (courseId: string, publishStatus: PublishStatusCode) => {
    setBusyId(courseId);
    setError(null);
    setNotice(null);
    try {
      await contentAdminApi.updateCourse(courseId, { publishStatus });
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const columns: DataColumn<CourseListItem>[] = [
    {
      key: 'level',
      header: messages.instructor.levelLabel,
      render: (row) => (
        <span dir="ltr" className="font-mono font-bold text-copper-amber">
          {row.level.code}
        </span>
      ),
    },
    {
      key: 'title',
      header: messages.instructor.courseTitleCol,
      render: (row) => (
        <div>
          <p className="font-bold text-white">{locale === 'ar' ? row.titleAr : row.titleEn}</p>
          <p className="text-[11px] text-ink-muted">{row.instructor.user.fullName}</p>
        </div>
      ),
    },
    {
      key: 'tier',
      header: messages.instructor.requiredTierLabel,
      render: (row) => <TierBadge tier={row.requiredTier} />,
    },
    {
      key: 'publish',
      header: messages.dashboard.statusCol,
      render: (row) => (
        <select
          disabled={busyId === row.id}
          defaultValue="PUBLISHED"
          onChange={(e) => void handleStatusChange(row.id, e.target.value as PublishStatusCode)}
          dir="ltr"
          className="h-8 rounded border border-line-dark bg-black px-2 font-mono text-[10px] text-white"
        >
          <option value="DRAFT">DRAFT</option>
          <option value="REVIEW">REVIEW</option>
          <option value="PUBLISHED">PUBLISHED</option>
          <option value="ARCHIVED">ARCHIVED</option>
        </select>
      ),
    },
    {
      key: 'edit',
      header: messages.dashboard.actionsCol,
      render: (row) => (
        <Link
          href={`/${locale}/dashboard/instructor/courses/${encodeURIComponent(row.slug)}`}
          className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/60 px-2.5 text-[11px] font-semibold text-gold-cta"
        >
          <Settings2 className="h-3.5 w-3.5" />
          <span>{messages.instructor.manageCourseCta}</span>
        </Link>
      ),
    },
  ];

  return (
    <DashboardRoleGuard
      locale={locale}
      allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR']}
      enforceAdminMfa
    >
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.admin.navCourses}</h2>
          <p className="text-xs text-ink-secondary">{messages.admin.coursesSubtitle}</p>
        </div>
        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder={messages.dashboard.searchPlaceholder}
        />
        {error ? <ProblemAlert error={error} onRetry={load} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
            {notice}
          </div>
        ) : null}
        {loading ? (
          <ListSkeleton rows={5} />
        ) : (
          <ResponsiveDataTable
            rows={courses}
            columns={columns}
            emptyTitle={messages.student.emptyCoursesTitle}
            emptyDescription={messages.student.emptyCoursesDesc}
          />
        )}
      </div>
    </DashboardRoleGuard>
  );
}
