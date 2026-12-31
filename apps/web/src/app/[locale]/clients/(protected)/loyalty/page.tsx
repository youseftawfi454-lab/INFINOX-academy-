'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Award, Ban, Sparkles, Trophy } from 'lucide-react';
import {
  CertificateBadgeReveal,
  CertificateBadgeStaggerGroup,
} from '@/components/certificates/CertificateBadgeReveal';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import {
  getTableContainerMotionProps,
  getTableEmptyStateMotionProps,
  getTableRowLayoutTransition,
  getTableRowMotionProps,
} from '@/components/dashboard/table-motion';
import { KpiCard, PortalCardSkeleton } from '@/portals/shared/PortalLayoutPrimitives';
import { clientsApi } from '@/portals/clients/api';
import type { ClientLoyaltyOverview } from '@/portals/clients/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export default function ClientLoyaltyPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const shouldReduceMotion = Boolean(useReducedMotion());
  const tableContainerMotion = getTableContainerMotionProps(shouldReduceMotion);
  const tableEmptyMotion = getTableEmptyStateMotionProps(shouldReduceMotion);
  const rowLayoutTransition = getTableRowLayoutTransition(shouldReduceMotion);

  const [data, setData] = useState<ClientLoyaltyOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [newlyUnlockedCode, setNewlyUnlockedCode] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    clientsApi
      .getMyLoyalty({ page: 1, limit: 30 })
      .then((res) => {
        if (!active) return;
        const prevCount = typeof window !== 'undefined' ? Number(localStorage.getItem('infx_badges_count') ?? '0') : res.badges.length;
        if (res.badges.length > prevCount) {
          const latestBadge = res.badges[res.badges.length - 1];
          if (latestBadge) {
            setNewlyUnlockedCode(latestBadge.badgeCode);
          }
        }
        if (typeof window !== 'undefined') {
          localStorage.setItem('infx_badges_count', String(res.badges.length));
        }
        setData(res);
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
  }, []);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-portal-ink">
          <Trophy className="h-6 w-6 text-gold-cta" />
          <span>{isAr ? 'نقاط الولاء والشارات والمسابقات' : 'Loyalty Points & Badges'}</span>
        </h1>
        <p className="text-xs text-portal-secondary">
          {isAr
            ? 'تابع رصيد نقاط التعلم والشارات المكتسبة وحالة المسابقات التعليمية التي يفعّلها فريق الإدارة.'
            : 'Track your learning points balance, earned badges, and educational contest status managed by academy administration.'}
        </p>
      </div>

      <ProblemAlert error={error} />

      {loading ? (
        <PortalCardSkeleton rows={4} />
      ) : !data ? null : !data.settings.isEnabled ? (
        <div className="flex flex-col items-center justify-center rounded-card border border-portal-border bg-portal-card p-12 text-center space-y-3">
          <Ban className="h-10 w-10 text-portal-muted" />
          <h2 className="text-base font-bold text-portal-ink">
            {isAr ? 'برنامج نقاط الولاء غير مفعّل حاليًا' : 'Loyalty Program Currently Disabled'}
          </h2>
          <p className="max-w-md text-xs text-portal-secondary">
            {isAr
              ? 'تم تعطيل برنامج النقاط مؤقتًا من إعدادات الإدارة. سيظهر رصيدك وسجل النقاط تلقائيًا فور إعادة التفعيل.'
              : 'The loyalty program is currently paused by administration. Your balance and history will appear once re-enabled.'}
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label={isAr ? 'رصيد النقاط الحالي' : 'Points Balance'}
              value={data.pointsBalance}
              icon={Trophy}
              accent="gold"
              ltrValue
            />
            <KpiCard
              label={isAr ? 'نقاط إكمال الدرس' : 'Points / Lesson'}
              value={data.settings.pointsPerLesson}
              icon={Sparkles}
              accent="copper"
              ltrValue
            />
            <KpiCard
              label={isAr ? 'نقاط اجتياز الاختبار' : 'Points / Quiz Pass'}
              value={data.settings.pointsPerQuizPass}
              icon={Award}
              accent="emerald"
              ltrValue
            />
            <KpiCard
              label={isAr ? 'نقاط إكمال الكورس' : 'Points / Course'}
              value={data.settings.pointsPerCourseComplete}
              icon={Trophy}
              accent="neutral"
              ltrValue
            />
          </div>

          {/* Contests Status */}
          <div className="rounded-card border border-portal-border bg-portal-card p-5 space-y-2">
            <h2 className="text-sm font-bold text-portal-ink">
              {isAr ? 'المسابقات التعليمية' : 'Educational Contests'}
            </h2>
            {data.settings.contestsEnabled ? (
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.24 }}
                className="flex items-center gap-2 text-xs text-emerald-400"
              >
                <AnimatedCheckmark completed pulse className="h-4 w-4 shrink-0" />
                <span>
                  {isAr
                    ? data.settings.activeContestTitleAr ?? 'توجد مسابقة تعليمية مفعّلة حاليًا.'
                    : data.settings.activeContestTitleEn ?? 'An educational contest is currently active.'}
                </span>
              </motion.div>
            ) : (
              <p className="text-xs text-portal-muted">
                {isAr
                  ? 'لا توجد مسابقات تعليمية نشطة في الوقت الحالي.'
                  : 'No educational contests are currently active.'}
              </p>
            )}
          </div>

          {/* Badges with Smooth Scale Animation on Unlock */}
          <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4">
            <h2 className="text-base font-bold text-portal-ink">
              {isAr ? 'الشارات المكتسبة' : 'Earned Badges'} ({data.badges.length})
            </h2>
            {data.badges.length === 0 ? (
              <p className="text-xs text-portal-muted">
                {isAr
                  ? 'لم تحصل على شارات بعد. استمر في إكمال الدروس واجتياز الاختبارات!'
                  : 'No badges earned yet. Keep completing lessons and passing quizzes!'}
              </p>
            ) : (
              <CertificateBadgeStaggerGroup
                className="flex flex-wrap gap-3"
                staggerStep={0.055}
                delayChildren={0.04}
              >
                {data.badges.map((badge, idx) => {
                  const isNewlyUnlocked = newlyUnlockedCode === badge.badgeCode;
                  return (
                    <CertificateBadgeReveal
                      key={badge.badgeCode}
                      index={idx}
                      inGroup
                      sheen
                      glow={isNewlyUnlocked || idx < 3}
                      hoverScale={1.04}
                      className={`items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs transition-colors ${
                        isNewlyUnlocked
                          ? 'border-gold-cta bg-gradient-to-r from-gold-cta/20 via-portal-accentSurface to-gold-cta/10 shadow-[0_0_24px_rgba(245,196,0,0.35)]'
                          : 'border-gold-cta/50 bg-portal-accentSurface'
                      }`}
                    >
                      <motion.div
                        animate={
                          isNewlyUnlocked && !shouldReduceMotion
                            ? { rotate: [0, -12, 12, -8, 8, 0], scale: [1, 1.25, 1] }
                            : undefined
                        }
                        transition={{ duration: 0.7, delay: 0.14 }}
                      >
                        <Award className="h-5 w-5 text-gold-cta" />
                      </motion.div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <p dir="ltr" className="font-mono font-bold text-portal-ink">
                            {badge.badgeCode}
                          </p>
                          {isNewlyUnlocked ? (
                            <motion.span
                              initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.7 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ type: 'spring', stiffness: 420, damping: 20, delay: 0.2 }}
                              className="rounded bg-gold-cta px-1 py-0.5 text-[9px] font-extrabold text-ink-onGold"
                            >
                              NEW!
                            </motion.span>
                          ) : null}
                        </div>
                        <p dir="ltr" className="font-mono text-[10px] text-portal-muted">
                          {new Date(badge.awardedAtIso).toLocaleDateString('en-GB')}
                        </p>
                      </div>
                    </CertificateBadgeReveal>
                  );
                })}
              </CertificateBadgeStaggerGroup>
            )}
          </div>

          {/* Ledger Table */}
          <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4">
            <h2 className="text-base font-bold text-portal-ink">
              {isAr ? 'سجل حركات النقاط' : 'Points Ledger'}
            </h2>
            <AnimatePresence mode="wait">
              {data.ledger.items.length === 0 ? (
                <motion.p
                  key="ledger-empty"
                  initial={tableEmptyMotion.initial}
                  animate={tableEmptyMotion.animate}
                  exit={tableEmptyMotion.exit}
                  transition={tableEmptyMotion.transition}
                  className="text-xs text-portal-muted"
                >
                  {isAr ? 'السجل فارغ حاليًا.' : 'No ledger transactions yet.'}
                </motion.p>
              ) : (
                <motion.div
                  key="ledger-table"
                  initial={tableContainerMotion.initial}
                  animate={tableContainerMotion.animate}
                  exit={tableContainerMotion.exit}
                  transition={tableContainerMotion.transition}
                  className="overflow-x-auto"
                >
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-portal-border text-portal-muted">
                        <th className="py-2.5 px-3 text-start">{isAr ? 'الحدث' : 'Event'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'التغيير' : 'Delta'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'الرصيد بعد' : 'Balance After'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'ملاحظة' : 'Note'}</th>
                        <th className="py-2.5 px-3 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <AnimatePresence>
                        {data.ledger.items.map((row, idx) => {
                          const rowMotion = getTableRowMotionProps(idx, shouldReduceMotion);
                          return (
                            <motion.tr
                              key={row.id}
                              layout="position"
                              initial={rowMotion.initial}
                              animate={rowMotion.animate}
                              exit={rowMotion.exit}
                              transition={{ ...rowMotion.transition, layout: rowLayoutTransition }}
                              className="border-b border-portal-border/60 last:border-0 transition-colors hover:bg-portal-hover"
                            >
                              <td dir="ltr" className="py-2.5 px-3 font-mono text-portal-ink">
                                {row.eventType}
                              </td>
                              <td
                                dir="ltr"
                                className={`py-2.5 px-3 font-mono font-bold ${
                                  row.pointsDelta >= 0 ? 'text-emerald-400' : 'text-red-400'
                                }`}
                              >
                                {row.pointsDelta >= 0 ? `+${row.pointsDelta}` : row.pointsDelta}
                              </td>
                              <td dir="ltr" className="py-2.5 px-3 font-mono text-gold-cta">
                                {row.balanceAfter}
                              </td>
                              <td className="py-2.5 px-3 text-portal-secondary">{row.note ?? '—'}</td>
                              <td dir="ltr" className="py-2.5 px-3 font-mono text-portal-muted">
                                {new Date(row.createdAt).toLocaleDateString('en-GB')}
                              </td>
                            </motion.tr>
                          );
                        })}
                      </AnimatePresence>
                    </tbody>
                  </table>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </>
      )}
    </div>
  );
}
