'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  DatabaseBackup,
  FileCheck2,
  LifeBuoy,
  Link2,
  Radio,
  ShieldAlert,
  ShieldCheck,
  ShieldPlus,
  Star,
  Users,
} from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { administrationApi } from '@/portals/administration/api';
import type { AdminExtendedAnalyticsOverview, FxboDualStatusRecord } from '@/portals/administration/types';
import { motion, useReducedMotion } from 'framer-motion';
import {
  DASHBOARD_CARD_REST_SHADOW,
  DASHBOARD_CARD_SPRING,
  QUICKLINK_CARD_SPRING,
  getDashboardPanelEntranceMotionProps,
  getKpiIconMotionVariants,
  getKpiSheenVariants,
  getQuickLinkCardVariants,
} from '@/components/dashboard/card-motion';
import {
  ChartContainer,
  DonutRingChart,
  HorizontalBarChart,
  KpiCard,
  PortalCardSkeleton,
  StatusBadge,
} from '@/portals/shared/PortalLayoutPrimitives';

const MotionLink = motion.create(Link);

export default function AdministrationExecutiveOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();
  const shouldReduceMotion = useReducedMotion();

  const [analytics, setAnalytics] = useState<AdminExtendedAnalyticsOverview | null>(null);
  const [fxbo, setFxbo] = useState<FxboDualStatusRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const fetchOverview = useCallback(async () => {
    const [overviewRes, fxboRes] = await Promise.all([
      administrationApi.getAnalyticsOverview(),
      administrationApi.getFxboStatus().catch(() => null),
    ]);
    return {
      overviewRes,
      fxboRes: fxboRes ?? overviewRes.fxboDualStatus ?? null,
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOverview();
      setAnalytics(data.overviewRes);
      setFxbo(data.fxboRes);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [fetchOverview]);

  useEffect(() => {
    let active = true;
    fetchOverview()
      .then((data) => {
        if (!active) return;
        setAnalytics(data.overviewRes);
        setFxbo(data.fxboRes);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchOverview]);

  const dualStatus = fxbo ?? analytics?.fxboDualStatus ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-portal-ink">{messages.admin.overviewTitle}</h2>
          <p className="text-xs text-portal-secondary">{messages.admin.overviewSubtitle}</p>
        </div>
        {dualStatus ? (
          <Link
            href={`/${locale}/administration/integrations`}
            className="inline-flex flex-wrap items-center gap-2 rounded-cta border border-portal-border bg-portal-card px-3.5 py-2 text-xs hover:border-gold-cta/60"
          >
            <Link2 className="h-3.5 w-3.5 text-gold-cta" />
            <span className="font-semibold text-portal-secondary">REST</span>
            <StatusBadge
              status={dualStatus.restApi.health.healthy ? 'HEALTHY' : 'FAILED'}
              label={`${dualStatus.restApi.mode} • ${dualStatus.restApi.circuitBreaker.state}`}
            />
            <span className="font-semibold text-portal-secondary">Client API</span>
            <StatusBadge
              status={dualStatus.clientApi.health.healthy ? 'HEALTHY' : 'FAILED'}
              label={`${dualStatus.clientApi.mode} • ${dualStatus.clientApi.circuitBreaker.state}`}
            />
          </Link>
        ) : null}
      </div>

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}

      {loading || !analytics ? (
        <PortalCardSkeleton rows={4} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={messages.admin.kpiTotalStudents}
              value={analytics.students.total}
              hint={`${analytics.learning.totalEnrollments} ${messages.admin.quizSubmissionsLabel}`}
              icon={Users}
              accent="copper"
              ltrValue
              entranceIndex={0}
              countUp
            />
            <KpiCard
              label={messages.admin.kpiIssuedCerts}
              value={analytics.certificates.issued}
              hint={`${messages.admin.revokedLabel}: ${analytics.certificates.revoked}`}
              icon={Award}
              accent="gold"
              ltrValue
              entranceIndex={1}
              countUp
            />
            <KpiCard
              label={messages.admin.kpiActiveStreams}
              value={analytics.videoSecurity.activePlaybackSessions}
              hint={messages.admin.encryptedHlsTag}
              icon={ShieldCheck}
              accent="emerald"
              ltrValue
              entranceIndex={2}
              countUp
            />
            <KpiCard
              label={messages.admin.kpiOpenIncidents}
              value={analytics.videoSecurity.openSecurityIncidents}
              hint={`${messages.admin.confirmedLiveLabel}: ${analytics.liveSessions.confirmedBookings}`}
              icon={ShieldAlert}
              accent={analytics.videoSecurity.openSecurityIncidents > 0 ? 'copper' : 'neutral'}
              ltrValue
              entranceIndex={3}
              countUp
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={messages.portalFeatures.essayPendingCount}
              value={analytics.learning.pendingEssayReviews ?? 0}
              icon={FileCheck2}
              accent="gold"
              ltrValue
              entranceIndex={4}
              countUp
            />
            <KpiCard
              label={messages.admin.navSupport}
              value={analytics.support?.openTickets ?? 0}
              icon={LifeBuoy}
              accent={analytics.support?.openTickets ? 'copper' : 'neutral'}
              ltrValue
              entranceIndex={5}
              countUp
            />
            <KpiCard
              label={messages.portalFeatures.reviewsTitle}
              value={
                analytics.instructorQuality?.averageApprovedRating !== null &&
                analytics.instructorQuality?.averageApprovedRating !== undefined
                  ? `${analytics.instructorQuality.averageApprovedRating} / 5`
                  : '—'
              }
              hint={`${analytics.instructorQuality?.totalApprovedRatings ?? 0} ${messages.admin.attemptsUnit}`}
              icon={Star}
              accent="gold"
              ltrValue
              entranceIndex={6}
              countUp
            />
            <KpiCard
              label={messages.admin.navBackups}
              value={analytics.backups?.latestJob?.status ?? 'NONE'}
              hint={
                analytics.backups?.latestJob
                  ? `${analytics.backups.latestJob.jobType} • ${analytics.backups.latestJob.encrypted ? 'AES-256' : 'PLAIN'}`
                  : messages.portalFeatures.backupsSubtitle
              }
              icon={DatabaseBackup}
              accent={
                analytics.backups?.latestJob?.status === 'SUCCEEDED'
                  ? 'emerald'
                  : analytics.backups?.latestJob?.status === 'FAILED'
                    ? 'copper'
                    : 'neutral'
              }
              ltrValue
              entranceIndex={7}
              countUp
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={messages.admin.kpiActive7d}
              value={analytics.students.active7d ?? 0}
              hint={`${messages.admin.kpiActive30d}: ${analytics.students.active30d ?? 0}`}
              icon={Users}
              accent="emerald"
              ltrValue
              entranceIndex={8}
              countUp
            />
            <KpiCard
              label={messages.admin.kpiLessonsCompleted}
              value={analytics.learning.totalCompletedLessons ?? 0}
              hint={`${analytics.learning.completedEnrollments} / ${analytics.learning.totalEnrollments}`}
              icon={ShieldCheck}
              accent="gold"
              ltrValue
              entranceIndex={9}
              countUp
            />
            <KpiCard
              label={messages.admin.kpiPublishedCourses}
              value={analytics.learning.publishedCourses ?? 0}
              hint={`${messages.admin.kpiLessonsReady}: ${analytics.learning.totalLessonsReady ?? 0}`}
              icon={FileCheck2}
              accent="copper"
              ltrValue
              entranceIndex={10}
              countUp
            />
            <KpiCard
              label={messages.admin.kpiLessonsReady}
              value={analytics.learning.totalLessonsReady ?? 0}
              hint={messages.admin.encryptedHlsTag}
              icon={Radio}
              accent="neutral"
              ltrValue
              entranceIndex={11}
              countUp
            />
          </div>

          {analytics.learning.topCourses && analytics.learning.topCourses.length > 0 ? (
            <ChartContainer
              title={messages.admin.topCoursesTitle}
              subtitle={`${analytics.learning.topCourses.length}`}
              entranceIndex={3}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-portal-border text-portal-muted">
                      <th className="py-2 text-start font-semibold">{messages.admin.navCourses}</th>
                      <th className="py-2 text-center font-semibold">{locale === 'ar' ? 'المسجلون' : 'Enrollments'}</th>
                      <th className="py-2 text-center font-semibold">{messages.admin.navCertificates}</th>
                      <th className="py-2 text-end font-semibold">{messages.dashboard.statusCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-portal-border/60">
                    {analytics.learning.topCourses.map((course) => (
                      <tr key={course.id}>
                        <td className="py-2.5 font-semibold text-portal-ink">
                          {locale === 'ar' ? course.titleAr : course.titleEn}
                        </td>
                        <td dir="ltr" className="py-2.5 text-center font-mono text-gold-cta">
                          {course.enrollmentsCount}
                        </td>
                        <td dir="ltr" className="py-2.5 text-center font-mono text-portal-secondary">
                          {course.certificatesCount}
                        </td>
                        <td className="py-2.5 text-end">
                          <StatusBadge status={course.publishStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ChartContainer>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-2">
            {analytics.instructorQuality?.topInstructors &&
            analytics.instructorQuality.topInstructors.length > 0 ? (
              <ChartContainer
                title={locale === 'ar' ? 'أبرز المحاضرين (حسب الشهادات الممنوحة)' : 'Top Instructors (by Certificates)'}
                subtitle={`${analytics.instructorQuality.topInstructors.length}`}
                entranceIndex={4}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-portal-border text-portal-muted">
                        <th className="py-2 text-start font-semibold">{locale === 'ar' ? 'المحاضر' : 'Instructor'}</th>
                        <th className="py-2 text-center font-semibold">{locale === 'ar' ? 'الكورسات' : 'Courses'}</th>
                        <th className="py-2 text-center font-semibold">{locale === 'ar' ? 'الشهادات' : 'Certs'}</th>
                        <th className="py-2 text-end font-semibold">{locale === 'ar' ? 'التقييم' : 'Rating'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-portal-border/60">
                      {analytics.instructorQuality.topInstructors.map((inst) => (
                        <tr key={inst.instructorId}>
                          <td className="py-2.5">
                            <Link
                              href={`/${locale}/administration/users/${encodeURIComponent(inst.userId)}`}
                              className="font-semibold text-gold-cta hover:underline"
                            >
                              {inst.fullName}
                            </Link>
                          </td>
                          <td dir="ltr" className="py-2.5 text-center font-mono text-portal-secondary">
                            {inst.coursesCount}
                          </td>
                          <td dir="ltr" className="py-2.5 text-center font-mono font-bold text-gold-cta">
                            {inst.certificatesIssued} ({inst.certifiedStudentsCount})
                          </td>
                          <td dir="ltr" className="py-2.5 text-end font-mono text-portal-ink">
                            {inst.avgCourseRating !== null
                              ? `★ ${inst.avgCourseRating} (${inst.reviewsCount})`
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ChartContainer>
            ) : null}

            {analytics.instructorQuality?.topRatedCourses &&
            analytics.instructorQuality.topRatedCourses.length > 0 ? (
              <ChartContainer
                title={locale === 'ar' ? 'أعلى الكورسات تقييمًا' : 'Top Rated Courses'}
                subtitle={`${analytics.instructorQuality.topRatedCourses.length}`}
                entranceIndex={5}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-portal-border text-portal-muted">
                        <th className="py-2 text-start font-semibold">{messages.admin.navCourses}</th>
                        <th className="py-2 text-center font-semibold">{locale === 'ar' ? 'التقييم' : 'Rating'}</th>
                        <th className="py-2 text-end font-semibold">{locale === 'ar' ? 'الشهادات' : 'Certs'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-portal-border/60">
                      {analytics.instructorQuality.topRatedCourses.map((course) => (
                        <tr key={course.id}>
                          <td className="py-2.5 font-semibold text-portal-ink">
                            {locale === 'ar' ? course.titleAr : course.titleEn}
                          </td>
                          <td dir="ltr" className="py-2.5 text-center font-mono font-bold text-gold-cta">
                            {course.avgRating !== null
                              ? `★ ${course.avgRating} (${course.reviewsCount})`
                              : '—'}
                          </td>
                          <td dir="ltr" className="py-2.5 text-end font-mono text-portal-secondary">
                            {course.certificatesCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ChartContainer>
            ) : null}
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <ChartContainer
              title={messages.admin.chartCompletionTitle}
              subtitle={`${analytics.learning.completedEnrollments} / ${analytics.learning.totalEnrollments}`}
              entranceIndex={0}
            >
              <DonutRingChart
                percent={Math.round(analytics.learning.courseCompletionRate)}
                label={messages.admin.courseCompletionRate}
                sublabel={messages.admin.quizSubmissionsLabel}
              />
            </ChartContainer>

            <ChartContainer
              title={messages.admin.chartQuizPassTitle}
              subtitle={`${analytics.learning.quizAttemptsSubmitted} ${messages.admin.attemptsUnit}`}
              entranceIndex={1}
            >
              <DonutRingChart
                percent={Math.round(analytics.learning.quizPassRate)}
                label={messages.admin.quizPassRate}
                sublabel={messages.admin.certificatesIssuedSub}
              />
            </ChartContainer>

            <ChartContainer
              title={messages.admin.chartTierDistTitle}
              subtitle={messages.admin.liveBookingsLabel}
              entranceIndex={2}
            >
              <HorizontalBarChart
                data={analytics.students.byTier.map((t) => ({
                  label: locale === 'ar' ? t.nameAr : t.nameEn,
                  value: t.count,
                }))}
              />
            </ChartContainer>
          </div>

          {analytics.kycSummary ? (
            <ChartContainer
              title={messages.admin.navKyc}
              subtitle={messages.portalFeatures.kycSubtitle}
              entranceIndex={3}
            >
              <HorizontalBarChart
                data={[
                  { label: 'VERIFIED', value: analytics.kycSummary.VERIFIED ?? 0 },
                  { label: 'PENDING', value: analytics.kycSummary.PENDING ?? 0 },
                  { label: 'NOT_STARTED', value: analytics.kycSummary.NOT_STARTED ?? 0 },
                  { label: 'REJECTED', value: analytics.kycSummary.REJECTED ?? 0 },
                  { label: 'EXPIRED', value: analytics.kycSummary.EXPIRED ?? 0 },
                ]}
              />
            </ChartContainer>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                href: `/${locale}/administration/users`,
                label: messages.admin.navUsers,
                accent: 'copper' as const,
                hoverBorderClass: 'hover:border-copper-core/80 focus-visible:border-copper-core/80',
                labelHoverClass: 'group-hover:text-portal-accentInk',
                iconBadgeClass:
                  'border-copper-core/30 bg-portal-accentSurface/70 group-hover:border-copper-core/70 group-hover:bg-portal-accentSurface',
                sheenGradient:
                  'bg-[linear-gradient(90deg,transparent_0%,#FF6A00_35%,#F5C400_50%,#FF9A2E_65%,transparent_100%)]',
                icon: <Users className="h-4 w-4 text-portal-accentInk" />,
              },
              {
                href: `/${locale}/administration/kyc`,
                label: messages.admin.navKyc,
                accent: 'gold' as const,
                hoverBorderClass: 'hover:border-gold-cta/80 focus-visible:border-gold-cta/80',
                labelHoverClass: 'group-hover:text-gold-cta',
                iconBadgeClass:
                  'border-gold-cta/30 bg-gold-cta/10 group-hover:border-gold-cta/70 group-hover:bg-gold-cta/20',
                sheenGradient:
                  'bg-[linear-gradient(90deg,transparent_0%,#F5C400_35%,#FFD952_50%,#F5C400_65%,transparent_100%)]',
                icon: <ShieldPlus className="h-4 w-4 text-gold-cta" />,
              },
              {
                href: `/${locale}/administration/integrations`,
                label: messages.admin.navFxbo,
                accent: 'emerald' as const,
                hoverBorderClass: 'hover:border-emerald-500/75 focus-visible:border-emerald-500/75',
                labelHoverClass: 'group-hover:text-emerald-500 dark:group-hover:text-emerald-400',
                iconBadgeClass:
                  'border-emerald-500/30 bg-emerald-500/10 group-hover:border-emerald-500/65 group-hover:bg-emerald-500/20',
                sheenGradient:
                  'bg-[linear-gradient(90deg,transparent_0%,#10B981_35%,#34D399_50%,#10B981_65%,transparent_100%)]',
                icon: <Link2 className="h-4 w-4 text-emerald-500 dark:text-emerald-400" />,
              },
              {
                href: `/${locale}/administration/live-sessions`,
                label: messages.admin.navLive,
                accent: 'gold' as const,
                hoverBorderClass: 'hover:border-gold-cta/80 focus-visible:border-gold-cta/80',
                labelHoverClass: 'group-hover:text-gold-cta',
                iconBadgeClass:
                  'border-gold-cta/30 bg-gold-cta/10 group-hover:border-gold-cta/70 group-hover:bg-gold-cta/20',
                sheenGradient:
                  'bg-[linear-gradient(90deg,transparent_0%,#F5C400_35%,#FFD952_50%,#F5C400_65%,transparent_100%)]',
                icon: <Radio className="h-4 w-4 text-gold-cta" />,
              },
            ].map((item, idx) => {
              const reduced = Boolean(shouldReduceMotion);
              const entrance = getDashboardPanelEntranceMotionProps(idx, reduced);
              const sheenVariants = getKpiSheenVariants(reduced);
              const iconVariants = getKpiIconMotionVariants(reduced);
              const cardVariants = getQuickLinkCardVariants(item.accent, reduced);

              return (
                <motion.div
                  key={item.href}
                  initial={entrance.initial}
                  animate={reduced ? entrance.animate : undefined}
                  whileInView={reduced ? undefined : entrance.animate}
                  viewport={reduced ? undefined : entrance.viewport}
                  transition={entrance.transition}
                  className="will-change-transform rounded-card"
                >
                  <MotionLink
                    href={item.href}
                    initial={cardVariants ? 'rest' : { boxShadow: DASHBOARD_CARD_REST_SHADOW }}
                    animate={cardVariants ? 'rest' : undefined}
                    whileHover={cardVariants ? 'hover' : undefined}
                    whileFocus={cardVariants ? 'hover' : undefined}
                    whileTap={cardVariants ? 'tap' : undefined}
                    variants={cardVariants}
                    transition={QUICKLINK_CARD_SPRING}
                    className={`group relative flex items-center justify-between gap-3 overflow-hidden rounded-card border border-portal-border bg-portal-card p-4 transition-colors duration-300 ease-out will-change-transform focus:outline-none ${item.hoverBorderClass}`}
                  >
                    {!reduced ? (
                      <motion.span
                        aria-hidden="true"
                        variants={sheenVariants}
                        className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center will-change-transform ${item.sheenGradient}`}
                      />
                    ) : null}
                    <span
                      className={`text-xs font-bold text-portal-ink transition-colors duration-300 ease-out ${item.labelHoverClass}`}
                    >
                      {item.label}
                    </span>
                    <motion.span
                      variants={iconVariants ? { ...iconVariants } : undefined}
                      transition={DASHBOARD_CARD_SPRING}
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-300 ease-out ${item.iconBadgeClass}`}
                    >
                      {item.icon}
                    </motion.span>
                  </MotionLink>
                </motion.div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
