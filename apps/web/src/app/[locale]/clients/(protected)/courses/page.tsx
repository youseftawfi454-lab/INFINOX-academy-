'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  GraduationCap,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  FilterBar,
  PortalCardSkeleton,
} from '@/portals/shared/PortalLayoutPrimitives';
import { CertificateBadgeReveal } from '@/components/certificates/CertificateBadgeReveal';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { EmptyState, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { clientsApi } from '@/portals/clients/api';
import { useClientAuth } from '@/portals/clients/auth-context';
import type {
  ClientCourseListItem,
  ClientTradingPlatform,
} from '@/portals/clients/types';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  getCatalogCardArrowVariants,
  getCatalogCardEntranceProps,
  getCatalogCardHoverAnimation,
  getCatalogCardHoverTransition,
  getCatalogCardRestShadow,
  getCatalogCardSheenVariants,
  getCatalogGridVariants,
  getDashboardCardTapAnimation,
} from '@/components/dashboard/card-motion';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { getTierRank, isSafeHttpUrl } from '@/lib/security/safe-text';

const LEARNING_TRACKS: Array<{
  code: '01' | '02' | '03' | '04';
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
}> = [
  {
    code: '01',
    titleAr: 'أساسيات السوق',
    titleEn: 'Market Fundamentals',
    descAr: 'فهم السيولة، الأزواج، السبريد، وآليات تنفيذ الأوامر.',
    descEn: 'Understand liquidity, pairs, spreads, and order execution.',
  },
  {
    code: '02',
    titleAr: 'فئات الأصول',
    titleEn: 'Asset Classes',
    descAr: 'الفوركس، المؤشرات، السلع، الأسهم، والأصول العالمية.',
    descEn: 'Forex, indices, commodities, equities, and global markets.',
  },
  {
    code: '03',
    titleAr: 'استراتيجيات التداول',
    titleEn: 'Trading Strategies',
    descAr: 'التحليل الفني والأساسي وبناء خطط الدخول والخروج.',
    descEn: 'Technical and fundamental frameworks with entry/exit plans.',
  },
  {
    code: '04',
    titleAr: 'إدارة المخاطر',
    titleEn: 'Risk Management',
    descAr: 'حجم العقود، الرافعة المالية، وضبط التراجع ورأس المال.',
    descEn: 'Position sizing, leverage discipline, and drawdown control.',
  },
];

const PLATFORM_LABELS: Record<ClientTradingPlatform, string> = {
  MT4: 'MT4',
  MT5: 'MT5',
  IX_APP: 'IX App',
  IX_SOCIAL: 'IX Social',
};

export default function ClientCoursesPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const { dir } = useLocale();
  const { isDark } = useTheme();
  const { user } = useClientAuth();

  const [courses, setCourses] = useState<ClientCourseListItem[]>([]);
  const [search, setSearch] = useState('');
  const [selectedLevel, setSelectedLevel] = useState<string>('');
  const [selectedPlatform, setSelectedPlatform] = useState<ClientTradingPlatform | ''>('');
  const [selectedTier, setSelectedTier] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [upgradingId, setUpgradingId] = useState<string | null>(null);

  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const userRank = getTierRank(user?.accountTierCode ?? 'ACADEMY_FREE');
  const shouldReduceMotion = Boolean(useReducedMotion());
  const restShadow = getCatalogCardRestShadow(isDark);
  const hoverTransition = getCatalogCardHoverTransition(shouldReduceMotion);
  const sheenVariants = getCatalogCardSheenVariants(shouldReduceMotion);
  const arrowVariants = getCatalogCardArrowVariants(dir === 'rtl', shouldReduceMotion);
  const cardTap = getDashboardCardTapAnimation(shouldReduceMotion);

  useEffect(() => {
    let active = true;
    const handle = window.setTimeout(() => {
      setLoading(true);
      clientsApi
        .listCourses({
          levelCode: selectedLevel || undefined,
          platform: selectedPlatform || undefined,
          requiredTier: selectedTier || undefined,
          search: search.trim() || undefined,
          limit: 30,
        })
        .then((res) => {
          if (active) setCourses(res.items ?? []);
        })
        .catch((err) => {
          if (active) setError(err);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);

    return () => {
      active = false;
      window.clearTimeout(handle);
    };
  }, [search, selectedLevel, selectedPlatform, selectedTier]);

  const handleFxboUpgrade = async (courseId: string, requiredTier: string) => {
    setUpgradingId(courseId);
    setError(null);
    try {
      const accountType = requiredTier === 'DEMO_TRADER' ? 'DEMO' : 'LIVE';
      const res = await clientsApi.openFxboAccount({
        accountType,
        tradingAccountType: accountType === 'LIVE' ? 'STP' : 'DEMO',
        locale,
      });
      if (res.redirectUrl && isSafeHttpUrl(res.redirectUrl)) {
        window.location.assign(res.redirectUrl);
      }
    } catch (err) {
      setError(err);
    } finally {
      setUpgradingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-portal-ink flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-gold-cta" />
          <span>{isAr ? 'الكورسات والمسارات التعليمية (01–04)' : 'Courses & Learning Tracks (01–04)'}</span>
        </h2>
        <p className="text-xs text-portal-secondary">
          {isAr
            ? 'اختر مسارك حسب المستوى أو منصة التداول (MT4 / MT5 / IX App / IX Social). جميع الفيديوهات محمية ومشفّرة.'
            : 'Filter by track or trading platform (MT4 / MT5 / IX App / IX Social). All video lessons are encrypted and watermarked.'}
        </p>
      </div>

      {/* 4 Educational Tracks Strip */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {LEARNING_TRACKS.map((track) => {
          const active = selectedLevel === track.code;
          return (
            <button
              key={track.code}
              type="button"
              onClick={() => setSelectedLevel(active ? '' : track.code)}
              className={`rounded-card border p-4 text-start transition-colors ${
                active
                  ? 'border-gold-cta bg-portal-accentSurface'
                  : 'border-portal-border bg-portal-card hover:border-copper-core/60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span dir="ltr" className="font-mono text-xs font-bold text-gold-cta">
                  {track.code}
                </span>
                {active ? (
                  <Sparkles className="h-3.5 w-3.5 text-gold-cta" />
                ) : null}
              </div>
              <p className="mt-2 text-sm font-bold text-portal-ink">
                {isAr ? track.titleAr : track.titleEn}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-portal-secondary">
                {isAr ? track.descAr : track.descEn}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={isAr ? 'ابحث باسم الكورس أو الموضوع...' : 'Search courses or topics...'}
      >
        <select
          value={selectedPlatform}
          onChange={(e) => setSelectedPlatform(e.target.value as ClientTradingPlatform | '')}
          aria-label={isAr ? 'منصة التداول' : 'Platform'}
          dir="ltr"
          className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
        >
          <option value="">{isAr ? 'All Platforms' : 'All Platforms'}</option>
          <option value="MT4">MT4</option>
          <option value="MT5">MT5</option>
          <option value="IX_APP">IX App</option>
          <option value="IX_SOCIAL">IX Social</option>
        </select>

        <select
          value={selectedTier}
          onChange={(e) => setSelectedTier(e.target.value)}
          aria-label={isAr ? 'الفئة المطلوبة' : 'Required Tier'}
          className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
        >
          <option value="">{isAr ? 'كل فئات الحساب' : 'All Tiers'}</option>
          <option value="ACADEMY_FREE">{isAr ? 'مجاني (ACADEMY_FREE)' : 'ACADEMY_FREE'}</option>
          <option value="DEMO_TRADER">{isAr ? 'تجريبي (DEMO_TRADER)' : 'DEMO_TRADER'}</option>
          <option value="LIVE_CLIENT">{isAr ? 'حقيقي (LIVE_CLIENT)' : 'LIVE_CLIENT'}</option>
          <option value="VIP_CLIENT">{isAr ? 'VIP (VIP_CLIENT)' : 'VIP_CLIENT'}</option>
        </select>
      </FilterBar>

      <ProblemAlert error={error} />

      {loading ? (
        <PortalCardSkeleton rows={3} />
      ) : courses.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا توجد كورسات مطابقة' : 'No matching courses'}
          description={
            isAr
              ? 'جرّب مسح الفلاتر أو البحث بكلمات أخرى لاستعراض جميع المستويات التعليمية.'
              : 'Try clearing filters to explore all available learning tracks.'
          }
          actionLabel={isAr ? 'عرض جميع الكورسات' : 'Reset Filters'}
          onAction={() => {
            setSearch('');
            setSelectedLevel('');
            setSelectedPlatform('');
            setSelectedTier('');
          }}
        />
      ) : (
        <motion.div
          variants={getCatalogGridVariants(shouldReduceMotion)}
          initial="hidden"
          animate="visible"
          data-catalog-grid="portal-courses"
          className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
        >
          <AnimatePresence mode="popLayout">
            {courses.map((course, idx) => {
              const locked = getTierRank(course.requiredTier) > userRank;
              const platforms = course.targetPlatforms ?? [];
              const trackMeta = LEARNING_TRACKS.find((t) => t.code === course.level.code);
              const entranceMotion = getCatalogCardEntranceProps(idx, shouldReduceMotion);
              const hoverAnimation = getCatalogCardHoverAnimation({
                locked,
                isDark,
                reducedMotion: shouldReduceMotion,
                liftY: -5,
                scale: 1.014,
              });
              const cardHoverVariants = {
                rest: {
                  y: 0,
                  scale: 1,
                  boxShadow: restShadow,
                  transition: hoverTransition,
                },
                ...(hoverAnimation
                  ? {
                      hover: {
                        ...hoverAnimation,
                        transition: hoverTransition,
                      },
                    }
                  : {}),
              };

              return (
                <motion.div
                  key={course.id}
                  layout="position"
                  initial={entranceMotion.initial}
                  animate={entranceMotion.animate}
                  exit={entranceMotion.exit}
                  transition={entranceMotion.transition}
                  className="h-full will-change-transform"
                  data-course-card-entrance={idx}
                >
                <motion.article
                  variants={cardHoverVariants}
                  initial="rest"
                  animate="rest"
                  whileHover={hoverAnimation ? 'hover' : undefined}
                  whileTap={cardTap}
                  data-course-card={course.slug}
                  className={`group relative flex h-full flex-col justify-between overflow-hidden will-change-transform rounded-card border border-portal-border bg-portal-card p-5 transition-colors duration-300 ${
                    locked ? 'hover:border-gold-cta/60' : 'hover:border-copper-core/70'
                  }`}
                >
                  {!shouldReduceMotion ? (
                    <motion.div
                      aria-hidden="true"
                      variants={sheenVariants}
                      className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center will-change-transform ${
                        locked
                          ? 'bg-[linear-gradient(90deg,transparent_0%,#F5C400_35%,#FFD952_50%,#F5C400_65%,transparent_100%)]'
                          : 'bg-[linear-gradient(90deg,transparent_0%,#FF6A00_35%,#F5C400_50%,#FF9A2E_65%,transparent_100%)]'
                      }`}
                    />
                  ) : null}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        dir="ltr"
                        className="rounded border border-copper-core/40 bg-portal-accentSurface px-2 py-0.5 font-mono text-[11px] font-bold text-gold-cta"
                      >
                      {course.level.code} •{' '}
                      {trackMeta ? (isAr ? trackMeta.titleAr : trackMeta.titleEn) : ''}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(course.progressPercent ?? 0) >= 100 ? (
                        <CertificateBadgeReveal
                          index={idx}
                          delay={Math.min(idx * 0.055, 0.36) + 0.08}
                          sheen
                          glow={idx < 3}
                          className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400"
                        >
                          <AnimatedCheckmark
                            completed
                            pulse={idx < 3}
                            index={idx}
                            className="h-3.5 w-3.5 shrink-0"
                          />
                          <span>{isAr ? 'مكتمل' : 'Completed'}</span>
                        </CertificateBadgeReveal>
                      ) : null}
                      <TierBadge tier={course.requiredTier} locked={locked} />
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-portal-ink line-clamp-2">
                    {isAr ? course.titleAr : course.titleEn}
                  </h3>

                  <p className="text-xs leading-relaxed text-portal-secondary line-clamp-3">
                    {isAr ? course.summaryAr : course.summaryEn}
                  </p>

                  {platforms.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {platforms.map((p) => (
                        <span
                          key={p}
                          dir="ltr"
                          className="rounded border border-portal-border bg-portal-elevated px-2 py-0.5 font-mono text-[10px] font-semibold text-portal-secondary"
                        >
                          {PLATFORM_LABELS[p] ?? p}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="mt-5 border-t border-portal-border pt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-portal-muted">
                    <div className="min-w-0">
                      <span className="font-semibold text-portal-ink">{course.instructor.user.fullName}</span>
                      {(course.instructor.certificatesIssuedCount ?? 0) > 0 ? (
                        <CertificateBadgeReveal
                          index={idx}
                          delay={Math.min(idx * 0.055, 0.36) + 0.14}
                          sheen
                          className="ms-1.5 inline-flex items-center rounded border border-gold-cta/30 bg-gold-cta/10 px-1.5 py-0.5 text-[10px] font-semibold text-gold-cta"
                        >
                          <span>
                            {isAr
                              ? `منح ${course.instructor.certificatesIssuedCount} شهادة`
                              : `${course.instructor.certificatesIssuedCount} certs`}
                          </span>
                        </CertificateBadgeReveal>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {course.ratingSummary?.averageRating !== null &&
                      course.ratingSummary?.averageRating !== undefined ? (
                        <span dir="ltr" className="font-mono font-semibold text-gold-cta">
                          ★ {course.ratingSummary.averageRating} ({course.ratingSummary.reviewsCount})
                        </span>
                      ) : null}
                      {course.estimatedMinutes ? (
                        <span dir="ltr" className="inline-flex items-center gap-1 font-mono">
                          <Clock className="h-3 w-3" />
                          {Math.max(1, Math.round(course.estimatedMinutes / 60))}h
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {locked ? (
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled={upgradingId === course.id}
                        onClick={() => void handleFxboUpgrade(course.id, course.requiredTier)}
                        className="flex h-10 w-full items-center justify-center gap-2 rounded-cta border border-copper-glow bg-portal-accentSurface text-xs font-bold text-gold-cta hover:border-gold-cta disabled:opacity-50"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          {upgradingId === course.id
                            ? isAr
                              ? 'جاري تحويلك إلى FXBackOffice...'
                              : 'Redirecting to FXBackOffice...'
                            : isAr
                              ? 'ترقية الحساب عبر FXBackOffice'
                              : 'Upgrade via FXBackOffice'}
                        </span>
                      </button>
                      <Link
                        href={`/${locale}/clients/courses/${course.slug}`}
                        className="block text-center text-[11px] font-semibold text-portal-secondary hover:text-gold-cta"
                      >
                        {isAr ? 'معاينة المنهج والدروس المجانية' : 'Preview syllabus & free lessons'}
                      </Link>
                    </div>
                  ) : (
                    <Link
                      href={`/${locale}/clients/courses/${course.slug}`}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>{isAr ? 'دخول الكورس المحمي' : 'Open Protected Course'}</span>
                      <motion.span variants={arrowVariants} className="inline-flex">
                        <ArrowIcon className="h-3.5 w-3.5" />
                      </motion.span>
                    </Link>
                  )}
                </div>
                </motion.article>
              </motion.div>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}
