'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  GraduationCap,
  Laptop,
  Radio,
  ShieldAlert,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { getDashboardPanelEntranceMotionProps } from '@/components/dashboard/card-motion';
import { KpiCard, StatusBadge } from '@/components/dashboard/DashboardKit';
import { CardGridSkeleton, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { studentDashboardApi } from '@/lib/api/dashboard-services';
import type { StudentCertificateRecord } from '@/lib/api/dashboard-types';
import { coursesApi, fxboApi, liveSessionsApi, videoApi } from '@/lib/api/services';
import type { ActiveVideoSessionItem, CourseListItem, FxboStatusResponse, LiveSessionItem } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function StudentOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages, dir } = useLocale();
  const { user } = useAuth();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const heroEntrance = getDashboardPanelEntranceMotionProps(0, shouldReduceMotion);
  const coursesEntrance = getDashboardPanelEntranceMotionProps(0, shouldReduceMotion);
  const liveEntrance = getDashboardPanelEntranceMotionProps(1, shouldReduceMotion);
  const fxboEntrance = getDashboardPanelEntranceMotionProps(2, shouldReduceMotion);

  const [courses, setCourses] = useState<CourseListItem[]>([]);
  const [certs, setCerts] = useState<StudentCertificateRecord[]>([]);
  const [sessions, setSessions] = useState<LiveSessionItem[]>([]);
  const [videoSessions, setVideoSessions] = useState<ActiveVideoSessionItem[]>([]);
  const [fxboStatus, setFxboStatus] = useState<FxboStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  const loadData = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [coursesRes, certsRes, liveRes, vidRes, fxboRes] = await Promise.all([
        coursesApi.list({ page: 1, limit: 6 }),
        studentDashboardApi.listMyCertificates().catch(() => [] as StudentCertificateRecord[]),
        liveSessionsApi.list().catch(() => [] as LiveSessionItem[]),
        videoApi.listActiveSessions().catch(() => [] as ActiveVideoSessionItem[]),
        fxboApi.myStatus().catch(() => null),
      ]);
      setCourses(coursesRes.items ?? []);
      setCerts(Array.isArray(certsRes) ? certsRes : []);
      setSessions(Array.isArray(liveRes) ? liveRes : []);
      setVideoSessions(Array.isArray(vidRes) ? vidRes : []);
      setFxboStatus(fxboRes);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const upcomingBooked = sessions
    .filter((s) => s.myBookingStatus === 'CONFIRMED' || s.myBookingStatus === 'WAITLISTED')
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .slice(0, 3);

  const validCertsCount = certs.filter((c) => !c.revokedAt && c.status !== 'REVOKED').length;

  return (
    <div className="space-y-6">
      <motion.section
        initial={heroEntrance.initial}
        animate={heroEntrance.animate}
        transition={heroEntrance.transition}
        className="relative overflow-hidden rounded-card border border-line-dark bg-gradient-to-br from-[#1b0d05] via-[#0e0e0e] to-[#080808] p-6 will-change-transform"
      >
        <div className="pointer-events-none absolute -end-16 -top-16 h-56 w-56 rounded-full bg-copper-core/20 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-copper-amber">{messages.student.welcomeTag}</p>
            <h2 className="text-xl font-bold text-white sm:text-2xl">
              {user?.fullName ?? messages.student.dashboardTitle}
            </h2>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {user ? <TierBadge tier={user.accountTierCode} /> : null}
              {user?.emailVerified === false ? (
                <Link
                  href={`/${locale}/verify-email`}
                  className="inline-flex items-center gap-1 rounded border border-copper-glow/60 bg-copper-deep/30 px-2 py-0.5 text-[11px] font-semibold text-gold-cta"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>{messages.student.verifyEmailAlert}</span>
                </Link>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/${locale}/dashboard/student/courses`}
              className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
            >
              <span>{messages.student.continueLearning}</span>
              <ArrowIcon className="h-4 w-4" />
            </Link>
            <Link
              href={`/${locale}/dashboard/student/trading-account`}
              className="inline-flex h-10 items-center rounded-cta border border-line-dark px-4 text-xs font-semibold text-white hover:border-copper-glow"
            >
              {messages.student.navTradingAccount}
            </Link>
          </div>
        </div>
      </motion.section>

      {error ? <ProblemAlert error={error} onRetry={loadData} /> : null}

      {loading ? (
        <CardGridSkeleton count={4} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={messages.student.kpiAvailableCourses}
              value={courses.length}
              hint={messages.student.kpiCoursesHint}
              icon={GraduationCap}
              accent="copper"
              ltrValue
              entranceIndex={0}
              countUp
            />
            <KpiCard
              label={messages.student.kpiCertificates}
              value={validCertsCount}
              hint={messages.student.kpiCertsHint}
              icon={Award}
              accent="gold"
              ltrValue
              entranceIndex={1}
              countUp
            />
            <KpiCard
              label={messages.student.kpiBookedLive}
              value={upcomingBooked.length}
              hint={messages.student.kpiLiveHint}
              icon={Radio}
              accent="emerald"
              ltrValue
              entranceIndex={2}
              countUp
            />
            <KpiCard
              label={messages.student.kpiActiveDevices}
              value={videoSessions.length}
              hint={messages.student.kpiDevicesHint}
              icon={Laptop}
              accent="neutral"
              ltrValue
              entranceIndex={3}
              countUp
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Recommended / Active Courses */}
            <motion.section
              initial={coursesEntrance.initial}
              animate={shouldReduceMotion ? coursesEntrance.animate : undefined}
              whileInView={shouldReduceMotion ? undefined : coursesEntrance.animate}
              viewport={shouldReduceMotion ? undefined : coursesEntrance.viewport}
              transition={coursesEntrance.transition}
              className="rounded-card border border-line-dark bg-[#121212] p-5 lg:col-span-2 space-y-4 will-change-transform"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">{messages.student.continueSectionTitle}</h3>
                <Link
                  href={`/${locale}/courses`}
                  className="text-xs font-semibold text-gold-cta hover:underline"
                >
                  {messages.student.browseCatalog}
                </Link>
              </div>
              {courses.length === 0 ? (
                <p className="py-6 text-center text-xs text-ink-muted">{messages.student.emptyCoursesDesc}</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {courses.slice(0, 4).map((course) => (
                    <Link
                      key={course.id}
                      href={`/${locale}/courses/${course.slug}`}
                      className="flex flex-col justify-between rounded-lg border border-line-dark bg-[#0d0d0d] p-4 transition-colors hover:border-copper-core/70"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span dir="ltr" className="font-mono text-xs font-bold text-copper-amber">
                            {course.level.code}
                          </span>
                          <TierBadge tier={course.requiredTier} />
                        </div>
                        <p className="text-sm font-bold text-white line-clamp-2">
                          {locale === 'ar' ? course.titleAr : course.titleEn}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center justify-between text-[11px] text-ink-muted">
                        <span>{course.instructor.user.fullName}</span>
                        <span className="inline-flex items-center gap-1 text-gold-cta font-semibold">
                          <span>{messages.student.openCourse}</span>
                          <ArrowIcon className="h-3 w-3" />
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </motion.section>

            {/* Right Column: Live Sessions & FXBO Status */}
            <div className="space-y-6">
              <motion.section
                initial={liveEntrance.initial}
                animate={shouldReduceMotion ? liveEntrance.animate : undefined}
                whileInView={shouldReduceMotion ? undefined : liveEntrance.animate}
                viewport={shouldReduceMotion ? undefined : liveEntrance.viewport}
                transition={liveEntrance.transition}
                className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4 will-change-transform"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">{messages.student.upcomingLiveTitle}</h3>
                  <CalendarClock className="h-4 w-4 text-copper-amber" />
                </div>
                {upcomingBooked.length === 0 ? (
                  <div className="space-y-2 py-4 text-center">
                    <p className="text-xs text-ink-muted">{messages.student.noBookedSessions}</p>
                    <Link
                      href={`/${locale}/live-sessions`}
                      className="inline-flex text-xs font-semibold text-gold-cta hover:underline"
                    >
                      {messages.student.browseLive}
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {upcomingBooked.map((s) => (
                      <div key={s.id} className="rounded-lg border border-line-dark bg-[#0d0d0d] p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <StatusBadge status={s.myBookingStatus ?? 'CONFIRMED'} />
                          <span dir="ltr" className="font-mono text-[10px] text-ink-muted">
                            {new Date(s.startAt).toLocaleDateString(locale === 'ar' ? 'ar-AE' : 'en-US')}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-white">
                          {locale === 'ar' ? s.titleAr : s.titleEn}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </motion.section>

              <motion.section
                initial={fxboEntrance.initial}
                animate={shouldReduceMotion ? fxboEntrance.animate : undefined}
                whileInView={shouldReduceMotion ? undefined : fxboEntrance.animate}
                viewport={shouldReduceMotion ? undefined : fxboEntrance.viewport}
                transition={fxboEntrance.transition}
                className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-3 will-change-transform"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">{messages.student.fxboCardTitle}</h3>
                  <BookOpen className="h-4 w-4 text-gold-cta" />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-secondary">{messages.student.linkStatusLabel}</span>
                  <StatusBadge
                    status={fxboStatus?.linked ? 'ACTIVE' : 'PENDING'}
                    label={fxboStatus?.linked ? messages.student.linkedLabel : messages.student.notLinkedLabel}
                  />
                </div>
                {fxboStatus?.fxboClientId ? (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-secondary">{messages.student.fxboIdLabel}</span>
                    <span dir="ltr" className="font-mono text-white">
                      {fxboStatus.fxboClientId}
                    </span>
                  </div>
                ) : null}
                <Link
                  href={`/${locale}/dashboard/student/trading-account`}
                  className="inline-flex h-9 w-full items-center justify-center rounded-cta border border-gold-cta/60 text-xs font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
                >
                  {messages.student.manageAccountCta}
                </Link>
              </motion.section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
