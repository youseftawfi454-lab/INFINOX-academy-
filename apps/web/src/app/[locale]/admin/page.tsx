'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Radio, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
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
  StatusBadge,
} from '@/components/dashboard/DashboardKit';
import { CardGridSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { adminDashboardApi } from '@/lib/api/dashboard-services';
import type { AdminAnalyticsOverview, FxboAdminStatusRecord } from '@/lib/api/dashboard-types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

const MotionLink = motion.create(Link);

export default function AdminOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();
  const shouldReduceMotion = Boolean(useReducedMotion());

  const [analytics, setAnalytics] = useState<AdminAnalyticsOverview | null>(null);
  const [fxbo, setFxbo] = useState<FxboAdminStatusRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewRes, fxboRes] = await Promise.all([
        adminDashboardApi.getAnalyticsOverview(),
        adminDashboardApi.getFxboStatus().catch(() => null),
      ]);
      setAnalytics(overviewRes);
      setFxbo(fxboRes);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">{messages.admin.overviewTitle}</h2>
          <p className="text-xs text-ink-secondary">{messages.admin.overviewSubtitle}</p>
        </div>
        {fxbo ? (
          <Link
            href={`/${locale}/admin/integrations/fxbo`}
            className="inline-flex items-center gap-2 rounded-cta border border-line-dark bg-[#121212] px-3 py-2 text-xs"
          >
            <span className="text-ink-secondary">FXBO</span>
            <StatusBadge
              status={fxbo.healthy ? 'HEALTHY' : 'FAILED'}
              label={`${fxbo.mode} • ${fxbo.circuitBreakerState}`}
            />
          </Link>
        ) : null}
      </div>

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}

      {loading || !analytics ? (
        <CardGridSkeleton count={4} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label={messages.admin.kpiTotalStudents}
              value={analytics.students.total}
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

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                href: `/${locale}/admin/users`,
                label: messages.admin.navUsers,
                accent: 'copper' as const,
                hoverBorderClass: 'hover:border-copper-core/80 focus-visible:border-copper-core/80',
                labelHoverClass: 'group-hover:text-copper-amber',
                iconBadgeClass:
                  'border-copper-core/30 bg-copper-core/10 group-hover:border-copper-core/70 group-hover:bg-copper-core/20',
                sheenGradient:
                  'bg-[linear-gradient(90deg,transparent_0%,#FF6A00_35%,#F5C400_50%,#FF9A2E_65%,transparent_100%)]',
                icon: <Users className="h-4 w-4 text-copper-amber" />,
              },
              {
                href: `/${locale}/admin/live-sessions`,
                label: messages.admin.navLive,
                accent: 'emerald' as const,
                hoverBorderClass: 'hover:border-emerald-500/75 focus-visible:border-emerald-500/75',
                labelHoverClass: 'group-hover:text-emerald-400',
                iconBadgeClass:
                  'border-emerald-500/30 bg-emerald-500/10 group-hover:border-emerald-500/65 group-hover:bg-emerald-500/20',
                sheenGradient:
                  'bg-[linear-gradient(90deg,transparent_0%,#10B981_35%,#34D399_50%,#10B981_65%,transparent_100%)]',
                icon: <Radio className="h-4 w-4 text-emerald-400" />,
              },
              {
                href: `/${locale}/admin/video-security`,
                label: messages.admin.navVideoSecurity,
                accent: 'gold' as const,
                hoverBorderClass: 'hover:border-gold-cta/80 focus-visible:border-gold-cta/80',
                labelHoverClass: 'group-hover:text-gold-cta',
                iconBadgeClass:
                  'border-gold-cta/30 bg-gold-cta/10 group-hover:border-gold-cta/70 group-hover:bg-gold-cta/20',
                sheenGradient:
                  'bg-[linear-gradient(90deg,transparent_0%,#F5C400_35%,#FFD952_50%,#F5C400_65%,transparent_100%)]',
                icon: <ShieldCheck className="h-4 w-4 text-gold-cta" />,
              },
              {
                href: `/${locale}/admin/certificates`,
                label: messages.admin.navCertificates,
                accent: 'gold' as const,
                hoverBorderClass: 'hover:border-gold-cta/80 focus-visible:border-gold-cta/80',
                labelHoverClass: 'group-hover:text-gold-cta',
                iconBadgeClass:
                  'border-gold-cta/30 bg-gold-cta/10 group-hover:border-gold-cta/70 group-hover:bg-gold-cta/20',
                sheenGradient:
                  'bg-[linear-gradient(90deg,transparent_0%,#F5C400_35%,#FFD952_50%,#F5C400_65%,transparent_100%)]',
                icon: <Award className="h-4 w-4 text-gold-cta" />,
              },
            ].map((item, idx) => {
              const entrance = getDashboardPanelEntranceMotionProps(idx, shouldReduceMotion);
              const sheenVariants = getKpiSheenVariants(shouldReduceMotion);
              const iconVariants = getKpiIconMotionVariants(shouldReduceMotion);
              const cardVariants = getQuickLinkCardVariants(item.accent, shouldReduceMotion);

              return (
                <motion.div
                  key={item.href}
                  initial={entrance.initial}
                  animate={shouldReduceMotion ? entrance.animate : undefined}
                  whileInView={shouldReduceMotion ? undefined : entrance.animate}
                  viewport={shouldReduceMotion ? undefined : entrance.viewport}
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
                    className={`group relative flex items-center justify-between gap-3 overflow-hidden rounded-card border border-line-dark bg-[#121212] p-4 transition-colors duration-300 ease-out will-change-transform focus:outline-none ${item.hoverBorderClass}`}
                  >
                    {!shouldReduceMotion ? (
                      <motion.span
                        aria-hidden="true"
                        variants={sheenVariants}
                        className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center will-change-transform ${item.sheenGradient}`}
                      />
                    ) : null}
                    <span
                      className={`text-xs font-bold text-white transition-colors duration-300 ease-out ${item.labelHoverClass}`}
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
