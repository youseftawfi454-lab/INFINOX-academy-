'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  DASHBOARD_CARD_REST_SHADOW,
  DASHBOARD_CARD_SPRING,
  getDashboardCardHoverAnimation,
  getDashboardCardTapAnimation,
  getDashboardPanelEntranceMotionProps,
} from '@/components/dashboard/card-motion';
import { KpiCard } from '@/components/dashboard/DashboardKit';
import { CardGridSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { contentAdminApi } from '@/lib/api/dashboard-services';
import type { VideoAssetRecord } from '@/lib/api/dashboard-types';
import { booksApi, coursesApi, liveSessionsApi } from '@/lib/api/services';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function InstructorOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages, dir } = useLocale();
  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const shouldReduceMotion = Boolean(useReducedMotion());
  const heroEntrance = getDashboardPanelEntranceMotionProps(0, shouldReduceMotion);

  const [coursesCount, setCoursesCount] = useState(0);
  const [booksCount, setBooksCount] = useState(0);
  const [liveCount, setLiveCount] = useState(0);
  const [assetsCount, setAssetsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, b, l, a] = await Promise.all([
        coursesApi.list({ page: 1, limit: 1 }),
        booksApi.list({ page: 1, limit: 1 }).catch(() => ({ items: [], meta: { total: 0 } })),
        liveSessionsApi.list().catch(() => []),
        contentAdminApi.listVideoAssets().catch(() => [] as VideoAssetRecord[]),
      ]);
      setCoursesCount(c.meta?.total ?? c.items?.length ?? 0);
      setBooksCount(b.meta?.total ?? b.items?.length ?? 0);
      setLiveCount(Array.isArray(l) ? l.length : 0);
      setAssetsCount(Array.isArray(a) ? a.length : 0);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const quickActions = [
    { href: `/${locale}/dashboard/instructor/courses`, label: messages.instructor.navCourses, icon: GraduationCap },
    { href: `/${locale}/dashboard/instructor/books`, label: messages.instructor.navBooks, icon: BookOpen },
    { href: `/${locale}/dashboard/instructor/quizzes`, label: messages.instructor.navQuizzes, icon: ClipboardCheck },
    { href: `/${locale}/dashboard/instructor/live-sessions`, label: messages.instructor.navLive, icon: Radio },
  ];

  return (
    <div className="space-y-6">
      <motion.div
        initial={heroEntrance.initial}
        animate={heroEntrance.animate}
        transition={heroEntrance.transition}
        className="flex flex-col gap-2 rounded-card border border-line-dark bg-gradient-to-br from-[#190c04] to-[#0e0e0e] p-6 will-change-transform"
      >
        <p className="text-xs font-semibold text-copper-amber">{messages.instructor.ownershipBadge}</p>
        <h2 className="text-xl font-bold text-white">{messages.instructor.dashboardTitle}</h2>
        <p className="max-w-2xl text-xs leading-relaxed text-ink-secondary">
          {messages.instructor.overviewSubtitle}
        </p>
      </motion.div>

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}

      {loading ? (
        <CardGridSkeleton count={4} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label={messages.instructor.kpiCourses}
            value={coursesCount}
            icon={GraduationCap}
            accent="copper"
            ltrValue
            entranceIndex={0}
            countUp
          />
          <KpiCard
            label={messages.instructor.kpiBooks}
            value={booksCount}
            icon={BookOpen}
            accent="gold"
            ltrValue
            entranceIndex={1}
            countUp
          />
          <KpiCard
            label={messages.instructor.kpiLive}
            value={liveCount}
            icon={Radio}
            accent="emerald"
            ltrValue
            entranceIndex={2}
            countUp
          />
          <KpiCard
            label={messages.instructor.kpiVideoAssets}
            value={assetsCount}
            hint={messages.instructor.encryptedOnlyHint}
            icon={ShieldCheck}
            accent="neutral"
            ltrValue
            entranceIndex={3}
            countUp
          />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {quickActions.map((item, idx) => {
          const Icon = item.icon;
          const entrance = getDashboardPanelEntranceMotionProps(idx, shouldReduceMotion);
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
              <motion.div
                initial={{ boxShadow: DASHBOARD_CARD_REST_SHADOW }}
                whileHover={getDashboardCardHoverAnimation('quicklink', 'gold', shouldReduceMotion)}
                whileTap={getDashboardCardTapAnimation(shouldReduceMotion)}
                transition={DASHBOARD_CARD_SPRING}
                className="will-change-transform rounded-card"
              >
                <Link
                  href={item.href}
                  className="flex items-center justify-between rounded-card border border-line-dark bg-[#121212] p-4 transition-colors hover:border-gold-cta/70"
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-copper-core/50 bg-copper-deep/25 text-copper-amber">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-bold text-white">{item.label}</span>
                  </div>
                  <ArrowIcon className="h-4 w-4 text-gold-cta" />
                </Link>
              </motion.div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
