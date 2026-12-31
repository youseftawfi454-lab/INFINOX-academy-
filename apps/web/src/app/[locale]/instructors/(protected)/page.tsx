'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  Star,
  Users,
} from 'lucide-react';
import { InstructorCertificatesSection } from '@/components/admin/InstructorCertificatesSection';
import { PortalInboxPanel } from '@/components/notifications/PortalInboxPanel';
import { PortalCard, ProblemAlert, StatusBadge } from '@/components/ui/StateBlocks';
import { useLocale } from '@/lib/i18n/locale-context';
import { instructorsApi } from '@/portals/instructors/api';
import type { Instructor360Analytics } from '@/portals/administration/types';

export default function InstructorOverviewPage() {
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  const [summary, setSummary] = useState<Instructor360Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const fetchInbox = useCallback(
    (filter: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION') =>
      instructorsApi.listNotifications({ filter, page: 1, limit: 10 }),
    [],
  );
  const markInboxRead = useCallback((id: string) => instructorsApi.markNotificationRead(id), []);
  const markAllInboxRead = useCallback(() => instructorsApi.markAllNotificationsRead(), []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await instructorsApi.getMySummary();
      setSummary(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const kpis = summary?.kpis;
  const courses = summary?.courses ?? [];
  const pendingEssays = summary?.pendingEssayAttempts ?? [];

  return (
    <div className="space-y-6" dir={isAr ? 'rtl' : 'ltr'}>
      <div>
        <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
          <GraduationCap className="w-6 h-6 text-gold-cta" />
          <span>{isAr ? 'لوحة قيادة المحاضر' : 'Instructor Dashboard'}</span>
        </h1>
        <p className="text-sm text-portal-muted mt-1">
          {isAr
            ? 'متابعة كورساتك النشطة، الشهادات الممنوحة للطلاب، التقييمات الحقيقية، والاختبارات المقالية المعلقة.'
            : 'Track your active courses, certificates awarded to students, verified ratings, and pending essay reviews.'}
        </p>
      </div>

      <ProblemAlert error={error} onRetry={() => void fetchData()} />

      {/* Real KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <PortalCard interactive accent="gold" entranceIndex={0} className="p-5 space-y-2 border-amber-500/20">
          <div className="flex items-center justify-between text-portal-muted text-xs">
            <span>{isAr ? 'كورساتي' : 'My Courses'}</span>
            <BookOpen className="w-4 h-4 text-gold-cta" />
          </div>
          <div className="text-2xl font-bold text-portal-text ltr-code">
            {loading ? '—' : (kpis?.totalCourses ?? 0)}
          </div>
          {!loading && kpis ? (
            <p className="text-[11px] text-portal-muted">
              {isAr ? `منشور: ${kpis.publishedCourses}` : `Published: ${kpis.publishedCourses}`}
            </p>
          ) : null}
        </PortalCard>

        <PortalCard interactive accent="emerald" entranceIndex={1} className="p-5 space-y-2 border-amber-500/20">
          <div className="flex items-center justify-between text-portal-muted text-xs">
            <span>{isAr ? 'إجمالي الطلاب' : 'Unique Students'}</span>
            <Users className="w-4 h-4 text-gold-cta" />
          </div>
          <div className="text-2xl font-bold text-portal-text ltr-code">
            {loading ? '—' : (kpis?.totalUniqueStudents ?? 0)}
          </div>
          {!loading && kpis ? (
            <p className="text-[11px] text-portal-muted">
              {isAr
                ? `متوسط الإكمال: ${kpis.averageCompletionPercent}%`
                : `Avg completion: ${kpis.averageCompletionPercent}%`}
            </p>
          ) : null}
        </PortalCard>

        <PortalCard interactive accent="gold" entranceIndex={2} className="p-5 space-y-2 border-gold-cta/30">
          <div className="flex items-center justify-between text-portal-muted text-xs">
            <span>{isAr ? 'الشهادات الممنوحة' : 'Certificates Issued'}</span>
            <Award className="w-4 h-4 text-gold-cta" />
          </div>
          <div className="text-2xl font-bold text-gold-cta ltr-code">
            {loading ? '—' : (kpis?.totalCertificatesIssued ?? 0)}
          </div>
          {!loading && kpis ? (
            <p className="text-[11px] text-portal-muted">
              {isAr
                ? `لـ ${kpis.certifiedStudentsCount} طالب`
                : `To ${kpis.certifiedStudentsCount} students`}
            </p>
          ) : null}
        </PortalCard>

        <PortalCard interactive accent="copper" entranceIndex={3} className="p-5 space-y-2 border-amber-500/20">
          <div className="flex items-center justify-between text-portal-muted text-xs">
            <span>{isAr ? 'التقييم الحقيقي' : 'Course Rating'}</span>
            <Star className="w-4 h-4 text-gold-cta fill-gold-cta" />
          </div>
          <div className="text-2xl font-bold text-portal-text ltr-code">
            {loading
              ? '—'
              : kpis?.avgCourseRating !== null && kpis?.avgCourseRating !== undefined
                ? `${kpis.avgCourseRating} / 5`
                : '—'}
          </div>
          {!loading && kpis ? (
            <p className="text-[11px] text-portal-muted">
              {kpis.courseReviewsCount > 0
                ? isAr
                  ? `من ${kpis.courseReviewsCount} تقييم`
                  : `From ${kpis.courseReviewsCount} reviews`
                : isAr
                  ? 'لا توجد تقييمات بعد'
                  : 'No reviews yet'}
            </p>
          ) : null}
        </PortalCard>

        <PortalCard interactive accent="copper" entranceIndex={4} className="p-5 space-y-2 border-amber-500/20">
          <div className="flex items-center justify-between text-portal-muted text-xs">
            <span>{isAr ? 'المقالي المعلق' : 'Pending Essays'}</span>
            <ClipboardCheck className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-400 ltr-code">
            {loading ? '—' : (kpis?.pendingEssayCount ?? 0)}
          </div>
          {!loading && kpis ? (
            <p className="text-[11px] text-portal-muted">
              {isAr ? `مصحّح: ${kpis.gradedEssayCount}` : `Graded: ${kpis.gradedEssayCount}`}
            </p>
          ) : null}
        </PortalCard>
      </div>

      {/* Certificates Issued by This Instructor (Per-Student Breakdown + Records) */}
      <PortalCard entranceIndex={1} className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-gold-cta" />
          <h2 className="text-lg font-bold text-portal-text">
            {isAr ? 'الشهادات اللي منحتها للطلاب' : 'Certificates Awarded to Students'}
          </h2>
        </div>
        {summary ? (
          <InstructorCertificatesSection
            instructorName={summary.profile.fullName}
            totalIssued={summary.kpis.totalCertificatesIssued}
            certifiedStudentsCount={summary.kpis.certifiedStudentsCount}
            certificatesByStudent={summary.certificatesByStudent}
            certificates={summary.certificates}
            locale={locale}
          />
        ) : (
          <div className="h-28 animate-pulse rounded-card border border-portal-border bg-portal-elevated" />
        )}
      </PortalCard>

      {/* Quick Action & Pending Reviews Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PortalCard entranceIndex={2} className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-amber-500" />
            <span>
              {isAr
                ? 'الاختبارات المقالية المعلقة بانتظار تصحيحك'
                : 'Pending Essay Submissions'}
            </span>
          </h2>
          {pendingEssays.length === 0 ? (
            <p className="text-sm text-portal-muted py-6 text-center">
              {isAr ? 'لا توجد اختبارات معلقة حاليًا.' : 'No pending essay reviews.'}
            </p>
          ) : (
            <div className="space-y-3">
              {pendingEssays.map((rev) => (
                <div
                  key={rev.id}
                  className="p-3 rounded-lg bg-portal-card border border-portal-border flex items-center justify-between text-xs gap-2"
                >
                  <div>
                    <div className="font-bold text-portal-text">
                      {rev.studentName}{' '}
                      <span dir="ltr" className="font-mono text-portal-muted">
                        ({rev.studentCode})
                      </span>
                    </div>
                    <div className="text-portal-muted">
                      {isAr ? rev.quizTitleAr : rev.quizTitleEn}
                    </div>
                  </div>
                  <Link
                    href={`/${locale}/instructors/quizzes`}
                    className="px-3 py-1.5 rounded bg-gold-cta text-ink-onGold font-semibold hover:bg-gold-hover transition-colors shrink-0"
                  >
                    {isAr ? 'تصحيح الآن' : 'Grade'}
                  </Link>
                </div>
              ))}
            </div>
          )}
        </PortalCard>

        <PortalCard entranceIndex={3} className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-amber-500" />
            <span>{isAr ? 'كورساتي الأكاديمية' : 'My Courses'}</span>
          </h2>
          {courses.length === 0 ? (
            <p className="text-sm text-portal-muted py-6 text-center">
              {isAr ? 'لا توجد كورسات مسندة إليك بعد.' : 'No courses assigned yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {courses.slice(0, 6).map((course) => (
                <div
                  key={course.id}
                  className="p-3 rounded-lg bg-portal-card border border-portal-border flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-portal-text truncate">
                      {isAr ? course.titleAr : course.titleEn}
                    </div>
                    <div className="text-portal-muted mt-0.5">
                      {isAr
                        ? `${course.studentsCount} طالب • ${course.certificatesCount} شهادة • إكمال ${course.completionPercent}%`
                        : `${course.studentsCount} students • ${course.certificatesCount} certs • ${course.completionPercent}%`}
                    </div>
                  </div>
                  <StatusBadge status={course.publishStatus} />
                </div>
              ))}
            </div>
          )}
        </PortalCard>
      </div>

      <PortalInboxPanel
        compact
        viewAllHref={`/${locale}/instructors/notifications`}
        fetchNotifications={fetchInbox}
        markRead={markInboxRead}
        markAllRead={markAllInboxRead}
      />
    </div>
  );
}
