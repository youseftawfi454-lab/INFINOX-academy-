'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Clock, GraduationCap } from 'lucide-react';
import { FilterBar } from '@/components/dashboard/DashboardKit';
import { CardGridSkeleton, EmptyState, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { coursesApi } from '@/lib/api/services';
import type { CourseLevel, CourseListItem } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function StudentCoursesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages, dir } = useLocale();
  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  const [levels, setLevels] = useState<CourseLevel[]>([]);
  const [courses, setCourses] = useState<CourseListItem[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [levelsRes, listRes] = await Promise.all([
        coursesApi.listLevels().catch(() => [] as CourseLevel[]),
        coursesApi.list({ page: 1, limit: 24, levelCode: selectedLevel || undefined, search: search || undefined }),
      ]);
      setLevels(Array.isArray(levelsRes) ? levelsRes : []);
      setCourses(listRes.items ?? []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [selectedLevel, search]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.student.navCourses}</h2>
          <p className="text-xs text-ink-secondary">{messages.student.coursesSubtitle}</p>
        </div>
        <Link
          href={`/${locale}/courses`}
          className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
        >
          <GraduationCap className="h-4 w-4" />
          <span>{messages.student.browseCatalog}</span>
        </Link>
      </div>

      {/* Levels 01-04 Overview Strip */}
      {levels.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {levels.map((lvl) => {
            const active = selectedLevel === lvl.code;
            const levelCourses = courses.filter((c) => c.level.code === lvl.code).length;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setSelectedLevel(active ? '' : lvl.code)}
                className={`rounded-card border p-4 text-start transition-colors ${
                  active
                    ? 'border-gold-cta bg-copper-deep/30'
                    : 'border-line-dark bg-[#121212] hover:border-copper-core/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span dir="ltr" className="font-mono text-lg font-bold text-gold-cta">
                    {lvl.code}
                  </span>
                  <span dir="ltr" className="font-mono text-xs text-ink-muted">
                    {levelCourses}
                  </span>
                </div>
                <p className="mt-2 text-xs font-bold text-white">
                  {locale === 'ar' ? lvl.titleAr : lvl.titleEn}
                </p>
              </button>
            );
          })}
        </div>
      ) : null}

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={messages.dashboard.searchPlaceholder}
      >
        <select
          value={selectedLevel}
          onChange={(e) => setSelectedLevel(e.target.value)}
          className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white focus:border-gold-cta focus:outline-none"
        >
          <option value="">{messages.student.allLevels}</option>
          {levels.map((l) => (
            <option key={l.id} value={l.code}>
              {l.code} — {locale === 'ar' ? l.titleAr : l.titleEn}
            </option>
          ))}
        </select>
      </FilterBar>

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : courses.length === 0 ? (
        <EmptyState title={messages.student.emptyCoursesTitle} description={messages.student.emptyCoursesDesc} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => (
            <div
              key={course.id}
              className="flex flex-col justify-between rounded-card border border-line-dark bg-[#121212] p-5 transition-colors hover:border-copper-core/70"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span dir="ltr" className="rounded border border-copper-core/50 bg-copper-deep/25 px-2 py-0.5 font-mono text-[11px] font-bold text-copper-amber">
                    {course.level.code}
                  </span>
                  <TierBadge tier={course.requiredTier} />
                </div>
                <h3 className="text-sm font-bold text-white line-clamp-2">
                  {locale === 'ar' ? course.titleAr : course.titleEn}
                </h3>
                <p className="text-xs leading-relaxed text-ink-secondary line-clamp-2">
                  {locale === 'ar' ? course.summaryAr : course.summaryEn}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-line-dark pt-4">
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                  <Clock className="h-3.5 w-3.5" />
                  <span dir="ltr" className="font-mono">
                    {course.estimatedMinutes ?? 60}m
                  </span>
                </span>
                <Link
                  href={`/${locale}/courses/${course.slug}`}
                  className="inline-flex h-8 items-center gap-1 rounded-cta bg-gold-cta px-3 text-[11px] font-bold text-ink-onGold hover:bg-gold-hover"
                >
                  <span>{messages.student.openCourse}</span>
                  <ArrowIcon className="h-3 w-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
