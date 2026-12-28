'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Radio, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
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

export default function AdminOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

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
            <Link
              href={`/${locale}/admin/users`}
              className="flex items-center justify-between rounded-card border border-line-dark bg-[#121212] p-4 hover:border-gold-cta/60"
            >
              <span className="text-xs font-bold text-white">{messages.admin.navUsers}</span>
              <Users className="h-4 w-4 text-copper-amber" />
            </Link>
            <Link
              href={`/${locale}/admin/live-sessions`}
              className="flex items-center justify-between rounded-card border border-line-dark bg-[#121212] p-4 hover:border-gold-cta/60"
            >
              <span className="text-xs font-bold text-white">{messages.admin.navLive}</span>
              <Radio className="h-4 w-4 text-emerald-400" />
            </Link>
            <Link
              href={`/${locale}/admin/video-security`}
              className="flex items-center justify-between rounded-card border border-line-dark bg-[#121212] p-4 hover:border-gold-cta/60"
            >
              <span className="text-xs font-bold text-white">{messages.admin.navVideoSecurity}</span>
              <ShieldCheck className="h-4 w-4 text-gold-cta" />
            </Link>
            <Link
              href={`/${locale}/admin/certificates`}
              className="flex items-center justify-between rounded-card border border-line-dark bg-[#121212] p-4 hover:border-gold-cta/60"
            >
              <span className="text-xs font-bold text-white">{messages.admin.navCertificates}</span>
              <Award className="h-4 w-4 text-gold-cta" />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
