'use client';

import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  GraduationCap,
  Lock,
  MonitorSmartphone,
  RotateCcw,
  Search,
  User,
  X,
} from 'lucide-react';
import { fxboApi } from '@/lib/api/services';
import type { AccountTierCode, CourseListItem, PaginatedMeta } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { isSafeHttpUrl } from '@/lib/security/safe-text';
import {
  CardGridSkeleton,
  EmptyState,
  ProblemAlert,
  TierBadge,
} from '@/components/ui/StateBlocks';
import {
  getCatalogCardArrowVariants,
  getCatalogCardBannerGlowVariants,
  getCatalogCardEntranceProps,
  getCatalogCardHoverAnimation,
  getCatalogCardHoverTransition,
  getCatalogCardRestShadow,
  getCatalogCardSheenVariants,
  getCatalogGridVariants,
  getDashboardCardTapAnimation,
} from '@/components/dashboard/card-motion';
import {
  filterCatalogCoursesByTrackAndPlatform,
  resolveLevelTrackMetaByCode,
  TRADING_PLATFORM_OPTIONS,
  type TradingPlatformBadge,
} from './carousel-helpers';

const LEVEL_CODES = ['', '01', '02', '03', '04'] as const;
const TIER_OPTIONS: Array<'' | AccountTierCode> = [
  '',
  'ACADEMY_FREE',
  'DEMO_TRADER',
  'LIVE_CLIENT',
  'VIP_CLIENT',
];

const CARD_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const MAX_TILT_DEG = 4.5;
const TILT_SPRING = { stiffness: 200, damping: 26, mass: 0.7 } as const;
const LAYOUT_SPRING = { type: 'spring', stiffness: 320, damping: 32, mass: 0.85 } as const;
const PILL_SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;
const BADGE_SPRING = { type: 'spring', stiffness: 460, damping: 32, mass: 0.55 } as const;
const FILTER_SECTION_SPRING = { type: 'spring', stiffness: 360, damping: 32, mass: 0.7 } as const;
const HOVER_PILL_SPRING = { type: 'spring', stiffness: 520, damping: 38 } as const;

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}

interface CourseCatalogCardProps {
  course: CourseListItem;
  index: number;
  locale: SupportedLocale;
  isDark: boolean;
  locked: boolean;
  activeLevel: string;
  activePlatform: '' | TradingPlatformBadge;
  upgradingTier: boolean;
  upgradeTierCta: string;
  openCourseCta: string;
  onUpgradeViaFxbo: () => void;
  ArrowIcon: typeof ArrowLeft;
}

const CourseCatalogCard = forwardRef<HTMLDivElement, CourseCatalogCardProps>(function CourseCatalogCard(
  {
    course,
    index,
    locale,
    isDark,
    locked,
    activeLevel,
    activePlatform,
    upgradingTier,
    upgradeTierCta,
    openCourseCta,
    onUpgradeViaFxbo,
    ArrowIcon,
  },
  ref,
) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const entranceMotion = getCatalogCardEntranceProps(index, shouldReduceMotion);
  const restShadow = getCatalogCardRestShadow(isDark);
  const hoverPreset = getCatalogCardHoverAnimation({
    locked,
    isDark,
    reducedMotion: shouldReduceMotion,
    liftY: -6,
    scale: 1.014,
  });
  const hoverTransition = getCatalogCardHoverTransition(shouldReduceMotion);
  const sheenVariants = getCatalogCardSheenVariants(shouldReduceMotion);
  const bannerGlowVariants = getCatalogCardBannerGlowVariants(shouldReduceMotion);
  const arrowVariants = getCatalogCardArrowVariants(locale === 'ar', shouldReduceMotion);
  const tapPreset = getDashboardCardTapAnimation(shouldReduceMotion);
  const cardHoverVariants = {
    rest: {
      y: 0,
      scale: 1,
      boxShadow: restShadow,
      transition: hoverTransition,
    },
    ...(hoverPreset
      ? {
          hover: {
            ...hoverPreset,
            transition: hoverTransition,
          },
        }
      : {}),
  };

  const title = locale === 'ar' ? course.titleAr : course.titleEn;
  const summary = locale === 'ar' ? course.summaryAr : course.summaryEn;
  const hours = Math.max(1, Math.round((course.estimatedMinutes ?? 120) / 60));
  const trackMeta = resolveLevelTrackMetaByCode(course.level.code);
  const trackLabel = locale === 'ar' ? trackMeta.trackLabelAr : trackMeta.trackLabelEn;
  const isLevelMatched = Boolean(activeLevel) && activeLevel === course.level.code;

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, TILT_SPRING);
  const rotateY = useSpring(rawRotateY, TILT_SPRING);

  const spotX = useMotionValue(50);
  const spotY = useMotionValue(50);
  const rawSpotOpacity = useMotionValue(0);
  const spotOpacity = useSpring(rawSpotOpacity, { stiffness: 240, damping: 28 });

  const spotlightBg = useMotionTemplate`radial-gradient(320px circle at ${spotX}% ${spotY}%, ${
    isDark ? 'rgba(255, 106, 0, 0.16)' : 'rgba(255, 106, 0, 0.1)'
  }, transparent 68%)`;

  const resetTilt = useCallback(() => {
    rawRotateX.set(0);
    rawRotateY.set(0);
    rawSpotOpacity.set(0);
  }, [rawRotateX, rawRotateY, rawSpotOpacity]);

  useEffect(() => {
    resetTilt();
  }, [activeLevel, activePlatform, resetTilt]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (shouldReduceMotion || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = clampUnit((e.clientX - rect.left) / rect.width);
    const py = clampUnit((e.clientY - rect.top) / rect.height);

    rawRotateX.set((0.5 - py) * MAX_TILT_DEG * 2);
    rawRotateY.set((px - 0.5) * MAX_TILT_DEG * 2);
    spotX.set(px * 100);
    spotY.set(py * 100);
    rawSpotOpacity.set(1);
  };

  return (
    <motion.div
      ref={ref}
      layout="position"
      data-course-card-entrance={index}
      initial={entranceMotion.initial}
      animate={entranceMotion.animate}
      exit={entranceMotion.exit}
      transition={
        shouldReduceMotion
          ? { duration: 0.16 }
          : {
              ...entranceMotion.transition,
              layout: LAYOUT_SPRING,
            }
      }
      className="h-full will-change-transform"
    >
      <motion.article
        data-course-card={course.slug}
        variants={cardHoverVariants}
        initial="rest"
        animate="rest"
        whileHover={hoverPreset ? 'hover' : undefined}
        whileTap={
          tapPreset
            ? {
                y: -2,
                scale: tapPreset.scale,
                transition: { duration: 0.14, ease: CARD_EASE },
              }
            : undefined
        }
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        onPointerCancel={resetTilt}
        style={
          shouldReduceMotion
            ? { borderRadius: 18 }
            : {
                borderRadius: 18,
                rotateX,
                rotateY,
                transformPerspective: 900,
                willChange: 'transform',
              }
        }
        className={`group relative flex h-full flex-col overflow-hidden rounded-card border border-portal-border bg-portal-card transition-[border-color] duration-300 ${
          locked ? 'hover:border-gold-cta/65' : 'hover:border-copper-core/75'
        }`}
      >
      {!shouldReduceMotion ? (
        <>
          <motion.div
            aria-hidden="true"
            variants={sheenVariants}
            className={`pointer-events-none absolute inset-x-0 top-0 z-30 h-[2px] origin-center will-change-transform ${
              locked
                ? 'bg-[linear-gradient(90deg,transparent_0%,#F5C400_35%,#FFD952_50%,#F5C400_65%,transparent_100%)]'
                : 'bg-[linear-gradient(90deg,transparent_0%,#FF6A00_35%,#F5C400_50%,#FF9A2E_65%,transparent_100%)]'
            }`}
          />
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background: spotlightBg,
              opacity: spotOpacity,
            }}
          />
        </>
      ) : null}

      <LayoutGroup id={`card-badges-${course.id}`}>
        <div
          className={`relative flex h-36 flex-col justify-between overflow-hidden border-b border-portal-border p-5 ${
            isDark
              ? 'bg-[linear-gradient(135deg,#2a0d00_0%,#120804_55%,#0a0a0a_100%)] text-white'
              : 'bg-[linear-gradient(135deg,#fff5eb_0%,#fffaf5_55%,#f8fafc_100%)] text-portal-ink'
          }`}
        >
          {!shouldReduceMotion ? (
            <motion.div
              aria-hidden="true"
              variants={bannerGlowVariants}
              className={`pointer-events-none absolute inset-0 ${
                locked
                  ? isDark
                    ? 'bg-[radial-gradient(circle_at_50%_0%,rgba(245,196,0,0.22),transparent_70%)]'
                    : 'bg-[radial-gradient(circle_at_50%_0%,rgba(245,196,0,0.16),transparent_70%)]'
                  : isDark
                    ? 'bg-[radial-gradient(circle_at_50%_0%,rgba(255,106,0,0.26),transparent_70%)]'
                    : 'bg-[radial-gradient(circle_at_50%_0%,rgba(255,106,0,0.15),transparent_70%)]'
              }`}
            />
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <motion.div
              layout="position"
              transition={shouldReduceMotion ? { duration: 0 } : BADGE_SPRING}
              className="flex flex-wrap items-center gap-1.5"
            >
              <motion.span
                layout="position"
                dir="ltr"
                animate={
                  shouldReduceMotion
                    ? undefined
                    : { scale: isLevelMatched ? 1.06 : 1 }
                }
                transition={shouldReduceMotion ? { duration: 0 } : BADGE_SPRING}
                className={`rounded border px-2.5 py-0.5 font-mono text-xs font-bold transition-colors ${
                  isLevelMatched
                    ? 'border-gold-cta bg-gold-cta/20 text-gold-cta shadow-[0_0_16px_-4px_rgba(245,196,0,0.45)]'
                    : isDark
                      ? 'border-copper-glow/40 bg-black/60 text-copper-amber'
                      : 'border-copper-core/40 bg-orange-50 text-copper-core'
                }`}
              >
                {course.level.code}
              </motion.span>
              <motion.span
                layout="position"
                animate={
                  shouldReduceMotion
                    ? undefined
                    : { scale: isLevelMatched ? 1.04 : 1 }
                }
                transition={shouldReduceMotion ? { duration: 0 } : BADGE_SPRING}
                className={`rounded border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  isLevelMatched
                    ? isDark
                      ? 'border-gold-cta/70 bg-gold-cta/20 text-gold-cta'
                      : 'border-amber-500 bg-amber-100 text-amber-950'
                    : isDark
                      ? 'border-gold-cta/35 bg-gold-cta/10 text-gold-cta'
                      : 'border-amber-500/35 bg-amber-50 text-amber-900'
                }`}
              >
                {trackLabel}
              </motion.span>
            </motion.div>
            <motion.div
              layout="position"
              transition={shouldReduceMotion ? { duration: 0 } : BADGE_SPRING}
            >
              <TierBadge tier={course.requiredTier} locked={locked} />
            </motion.div>
          </div>
          <div
            className={`flex items-center justify-between gap-2 text-xs ${
              isDark ? 'text-white/80' : 'text-portal-secondary'
            }`}
          >
            <span className="truncate inline-flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-copper-amber shrink-0" />
              {course.instructor?.user?.fullName ?? 'INFINOX Faculty'}
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Clock className="h-3.5 w-3.5 text-portal-muted" />
              <span dir="ltr">{hours}h</span>
            </span>
          </div>
        </div>

        <div className="relative z-20 flex flex-1 flex-col p-5 space-y-3">
          <h2 className="line-clamp-2 text-base font-bold text-portal-ink group-hover:text-copper-core transition-colors">
            {title}
          </h2>
          <p className="line-clamp-3 flex-1 text-xs leading-relaxed text-portal-secondary">
            {summary}
          </p>

          <motion.div
            layout="position"
            transition={shouldReduceMotion ? { duration: 0 } : BADGE_SPRING}
            className="flex flex-wrap items-center gap-1.5 pt-1"
          >
            {trackMeta.platforms.map((platform) => {
              const isHighlighted = activePlatform === platform;
              const isDimmed = Boolean(activePlatform) && !isHighlighted;
              return (
                <motion.span
                  key={platform}
                  layout="position"
                  dir="ltr"
                  animate={
                    shouldReduceMotion
                      ? { opacity: isDimmed ? 0.6 : 1 }
                      : {
                          scale: isHighlighted ? 1.07 : 1,
                          opacity: isDimmed ? 0.56 : 1,
                        }
                  }
                  transition={shouldReduceMotion ? { duration: 0.12 } : BADGE_SPRING}
                  className={`relative rounded border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                    isHighlighted
                      ? isDark
                        ? 'border-gold-cta text-gold-cta'
                        : 'border-amber-500 text-amber-950'
                      : isDark
                        ? 'border-portal-border bg-black/50 text-white/75'
                        : 'border-portal-border bg-portal-elevated text-portal-secondary'
                  }`}
                >
                  {isHighlighted ? (
                    <motion.span
                      layoutId={`card-${course.id}-platform-highlight`}
                      transition={shouldReduceMotion ? { duration: 0 } : BADGE_SPRING}
                      className={`absolute inset-0 z-0 rounded-[3px] ${
                        isDark
                          ? 'bg-gold-cta/20 shadow-[0_0_16px_-4px_rgba(245,196,0,0.45)]'
                          : 'bg-amber-200/70'
                      }`}
                    />
                  ) : null}
                  <span className="relative z-10">{platform}</span>
                </motion.span>
              );
            })}
          </motion.div>

        <div className="flex items-center justify-between gap-2 border-t border-portal-border pt-4">
          {locked ? (
            <button
              type="button"
              disabled={upgradingTier}
              onClick={onUpgradeViaFxbo}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-cta border border-copper-glow bg-portal-accentSurface px-3 text-xs font-semibold text-copper-core transition-colors hover:bg-gold-cta hover:text-ink-onGold"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{upgradeTierCta}</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          ) : (
            <Link
              href={`/${locale}/courses/${encodeURIComponent(course.slug)}`}
              prefetch={false}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-cta bg-gold-cta px-3 text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover"
            >
              <span>{openCourseCta}</span>
              <motion.span variants={arrowVariants} className="inline-flex">
                <ArrowIcon className="h-3.5 w-3.5" />
              </motion.span>
            </Link>
          )}
          </div>
        </div>
      </LayoutGroup>
      </motion.article>
    </motion.div>
  );
});

export function CoursesCatalogClient({
  locale,
  initialItems,
  initialMeta,
  initialLevel = '',
}: {
  locale: SupportedLocale;
  initialItems: CourseListItem[];
  initialMeta: PaginatedMeta;
  initialLevel?: string;
}) {
  const router = useRouter();
  const { messages, dir } = useLocale();
  const { isDark } = useTheme();
  const { hasTierAtLeast, user } = useAuth();

  const shouldReduceMotion = useReducedMotion();

  const [items, setItems] = useState<CourseListItem[]>(initialItems);
  const [meta, setMeta] = useState<PaginatedMeta>(initialMeta);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [levelCode, setLevelCode] = useState<string>(initialLevel);
  const [serverLevelCode, setServerLevelCode] = useState<string>(initialLevel);
  const [selectedPlatform, setSelectedPlatform] = useState<'' | TradingPlatformBadge>('');
  const [hoveredLevel, setHoveredLevel] = useState<string | null>(null);
  const [hoveredPlatform, setHoveredPlatform] = useState<'' | TradingPlatformBadge | null>(null);
  const [requiredTier, setRequiredTier] = useState<'' | AccountTierCode>('');
  const [page, setPage] = useState(1);
  const [upgradingTier, setUpgradingTier] = useState(false);
  const isFirstRender = useRef(true);
  const hasFullSet = useRef(!initialLevel && initialMeta.totalPages <= 1);

  const loadCourses = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '9',
      });
      if (search) params.set('search', search);
      if (serverLevelCode) params.set('levelCode', serverLevelCode);
      if (requiredTier) params.set('requiredTier', requiredTier);

      const res = await fetch(`/api/public/courses?${params.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        items: CourseListItem[];
        meta: PaginatedMeta;
      };
      setItems(data.items);
      setMeta(data.meta);
      hasFullSet.current = !serverLevelCode && page === 1 && data.meta.totalPages <= 1;
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, search, serverLevelCode, requiredTier]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    void loadCourses();
  }, [loadCourses]);

  const visibleItems = useMemo(
    () =>
      filterCatalogCoursesByTrackAndPlatform(items, {
        levelCode,
        platform: selectedPlatform,
      }),
    [items, levelCode, selectedPlatform],
  );

  const facetedLevelCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const code of LEVEL_CODES) {
      counts[code] = filterCatalogCoursesByTrackAndPlatform(items, {
        levelCode: code,
        platform: selectedPlatform,
      }).length;
    }
    return counts;
  }, [items, selectedPlatform]);

  const facetedPlatformCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const platform of ['', ...TRADING_PLATFORM_OPTIONS] as const) {
      counts[platform] = filterCatalogCoursesByTrackAndPlatform(items, {
        levelCode,
        platform,
      }).length;
    }
    return counts;
  }, [items, levelCode]);

  const hasActiveTrackOrPlatformFilter = Boolean(levelCode || selectedPlatform);
  const hasAnyActiveFilter = Boolean(levelCode || selectedPlatform || requiredTier || search);
  const allPlatformsLabel = locale === 'ar' ? 'جميع المنصات' : 'All Platforms';
  const trackGroupLabel = locale === 'ar' ? 'المسار' : 'Track';
  const activeLevelMeta = levelCode ? resolveLevelTrackMetaByCode(levelCode) : null;
  const activeLevelLabel = activeLevelMeta
    ? locale === 'ar'
      ? activeLevelMeta.trackLabelAr
      : activeLevelMeta.trackLabelEn
    : '';
  const resultsWord = locale === 'ar' ? 'كورس' : visibleItems.length === 1 ? 'course' : 'courses';

  const handleSelectLevel = (code: string) => {
    setLevelCode(code);
    if (!hasFullSet.current) {
      setPage(1);
      setServerLevelCode(code);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    hasFullSet.current = false;
    setPage(1);
    setServerLevelCode(levelCode);
    setSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearch('');
    setLevelCode('');
    setSelectedPlatform('');
    setRequiredTier('');
    setPage(1);
    if (!hasFullSet.current || search || requiredTier || page !== 1) {
      setServerLevelCode('');
    }
  };

  const handleUpgradeViaFxbo = async () => {
    if (!user) {
      router.push(`/${locale}/clients/register`);
      return;
    }
    setUpgradingTier(true);
    try {
      const opening = await fxboApi.openTradingAccount({
        accountType: 'LIVE',
        preferredPlatform: 'MT5',
        locale,
      });
      if (opening.redirectUrl && isSafeHttpUrl(opening.redirectUrl)) {
        window.location.assign(opening.redirectUrl);
      }
    } catch (err) {
      setError(err);
    } finally {
      setUpgradingTier(false);
    }
  };

  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <div className="mx-auto max-w-academy px-4 py-10 sm:px-6 lg:px-8 space-y-8 text-portal-ink">
      {/* Header */}
      <section
        className={`rounded-card border border-portal-border p-6 sm:p-8 ${
          isDark
            ? 'bg-[radial-gradient(circle_at_80%_0%,rgba(255,106,0,0.2),rgba(10,10,10,0.95)_55%)]'
            : 'bg-[radial-gradient(circle_at_80%_0%,rgba(255,106,0,0.12),rgba(255,255,255,0.98)_60%)]'
        }`}
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-copper-amber">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
              <span>{messages.courses.catalogKicker}</span>
            </span>
            <h1 className="text-2xl font-bold text-portal-ink sm:text-3xl">
              {messages.courses.catalogTitle}
            </h1>
            <p className="max-w-2xl text-sm text-portal-secondary">
              {messages.courses.catalogSubtitle}
            </p>
          </div>
          {user ? (
            <div className="flex items-center gap-2 text-xs text-portal-secondary">
              <span>{messages.courses.currentTierLabel}:</span>
              <TierBadge tier={user.accountTierCode} />
            </div>
          ) : null}
        </div>
      </section>

      {/* Filters */}
      <motion.section
        layout
        style={{ borderRadius: 18 }}
        transition={shouldReduceMotion ? { duration: 0 } : { layout: FILTER_SECTION_SPRING }}
        className="rounded-card border border-portal-border bg-portal-card p-4 sm:p-5 space-y-4"
      >
        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute inset-y-0 start-3.5 my-auto h-4 w-4 text-portal-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={messages.courses.searchPlaceholder}
              className="h-11 w-full rounded-cta border border-portal-border bg-portal-input ps-10 pe-4 text-sm text-portal-ink placeholder:text-portal-muted focus:border-gold-cta focus:outline-none"
            />
          </div>
          <select
            aria-label={messages.courses.filterTierLabel}
            value={requiredTier}
            onChange={(e) => {
              hasFullSet.current = false;
              setRequiredTier(e.target.value as '' | AccountTierCode);
              setServerLevelCode(levelCode);
              setPage(1);
            }}
            className="h-11 rounded-cta border border-portal-border bg-portal-input px-3.5 text-sm text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            {TIER_OPTIONS.map((tier) => (
              <option key={tier || 'all'} value={tier}>
                {tier === '' ? messages.courses.allTiers : messages.tiers[tier]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex h-11 items-center justify-center rounded-cta bg-gold-cta px-6 text-sm font-bold text-ink-onGold hover:bg-gold-hover"
          >
            {messages.common.search}
          </button>
        </form>

        <LayoutGroup id="catalog-filter-pills">
          <motion.div
            layout="position"
            transition={shouldReduceMotion ? { duration: 0 } : { layout: FILTER_SECTION_SPRING }}
            className="space-y-3 border-t border-portal-border pt-3.5"
          >
            {/* Level track filter pills */}
            <motion.div
              layout="position"
              transition={shouldReduceMotion ? { duration: 0 } : { layout: FILTER_SECTION_SPRING }}
              onPointerLeave={() => setHoveredLevel(null)}
              className="flex flex-wrap items-center gap-2"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-portal-muted me-1">
                <GraduationCap className="h-3.5 w-3.5 text-gold-cta" aria-hidden="true" />
                <span>{trackGroupLabel}:</span>
              </span>
              {LEVEL_CODES.map((code) => {
                const active = levelCode === code;
                const hovered = !shouldReduceMotion && hoveredLevel === code && !active;
                const count = facetedLevelCounts[code] ?? 0;
                const isZero = count === 0 && !active;
                const trackMeta = code ? resolveLevelTrackMetaByCode(code) : null;
                const trackLabel = trackMeta
                  ? locale === 'ar'
                    ? trackMeta.trackLabelAr
                    : trackMeta.trackLabelEn
                  : '';

                return (
                  <motion.button
                    key={code || 'all'}
                    layout="position"
                    type="button"
                    whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                    aria-pressed={active}
                    onPointerEnter={(e) => {
                      if (!shouldReduceMotion && e.pointerType === 'mouse') {
                        setHoveredLevel(code);
                      }
                    }}
                    onClick={() => handleSelectLevel(code)}
                    style={{ borderRadius: 10 }}
                    transition={shouldReduceMotion ? { duration: 0 } : { layout: PILL_SPRING }}
                    className={`relative inline-flex h-9 items-center rounded-cta border px-3 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-gold-cta text-ink-onGold'
                        : isZero
                          ? 'border-portal-border/70 bg-portal-elevated/60 text-portal-muted opacity-70 hover:opacity-100 hover:border-copper-core/60 hover:text-portal-ink'
                          : 'border-portal-border bg-portal-elevated text-portal-secondary hover:border-copper-core/80 hover:text-portal-ink'
                    }`}
                  >
                    {hovered ? (
                      <motion.span
                        layoutId="catalog-level-hover-pill"
                        style={{ borderRadius: 10 }}
                        transition={HOVER_PILL_SPRING}
                        className={`absolute inset-0 z-0 ${
                          isDark ? 'bg-copper-core/15' : 'bg-orange-100/70'
                        }`}
                      />
                    ) : null}
                    {active ? (
                      <motion.span
                        layoutId="catalog-level-active-pill"
                        style={{ borderRadius: 10 }}
                        transition={shouldReduceMotion ? { duration: 0 } : PILL_SPRING}
                        className="absolute inset-0 z-0 bg-gold-cta shadow-[0_0_20px_-6px_rgba(245,196,0,0.55)]"
                      />
                    ) : null}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      {code === '' ? (
                        <span>{messages.courses.allLevels}</span>
                      ) : (
                        <>
                          <span dir="ltr" className="font-mono font-bold">
                            {code}
                          </span>
                          <span>{trackLabel}</span>
                        </>
                      )}
                      <span
                        className={`relative inline-flex h-4 min-w-[1.15rem] items-center justify-center overflow-hidden rounded px-1 font-mono text-[10px] font-bold transition-colors ${
                          active
                            ? 'bg-black/15 text-ink-onGold'
                            : isDark
                              ? 'bg-white/10 text-portal-secondary'
                              : 'bg-black/5 text-portal-secondary'
                        }`}
                      >
                        <AnimatePresence mode="popLayout" initial={false}>
                          <motion.span
                            key={count}
                            dir="ltr"
                            initial={shouldReduceMotion ? { opacity: 0 } : { y: -7, opacity: 0 }}
                            animate={shouldReduceMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
                            exit={shouldReduceMotion ? { opacity: 0 } : { y: 7, opacity: 0 }}
                            transition={shouldReduceMotion ? { duration: 0.1 } : BADGE_SPRING}
                          >
                            {count}
                          </motion.span>
                        </AnimatePresence>
                      </span>
                    </span>
                  </motion.button>
                );
              })}

              <AnimatePresence mode="wait" initial={false}>
                {activeLevelMeta ? (
                  <motion.span
                    key={activeLevelMeta.levelCode}
                    initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: dir === 'rtl' ? 8 : -8 }}
                    animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: dir === 'rtl' ? -8 : 8 }}
                    transition={shouldReduceMotion ? { duration: 0.12 } : BADGE_SPRING}
                    className="hidden sm:inline-flex items-center gap-1.5 ms-auto text-[11px] font-medium text-copper-amber"
                  >
                    <span dir="ltr" className="font-mono font-bold">
                      {activeLevelMeta.levelCode}
                    </span>
                    <span className="opacity-60">·</span>
                    <span>
                      {locale === 'ar' ? activeLevelMeta.levelLabelAr : activeLevelMeta.levelLabelEn}
                    </span>
                  </motion.span>
                ) : null}
              </AnimatePresence>
            </motion.div>

            {/* Trading platform filter pills */}
            <motion.div
              layout="position"
              transition={shouldReduceMotion ? { duration: 0 } : { layout: FILTER_SECTION_SPRING }}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div
                onPointerLeave={() => setHoveredPlatform(null)}
                className="flex flex-wrap items-center gap-2"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-portal-muted me-1">
                  <MonitorSmartphone className="h-3.5 w-3.5 text-copper-amber" aria-hidden="true" />
                  <span>{messages.carousel.platformsLabel}:</span>
                </span>
                {(['', ...TRADING_PLATFORM_OPTIONS] as const).map((platform) => {
                  const active = selectedPlatform === platform;
                  const hovered = !shouldReduceMotion && hoveredPlatform === platform && !active;
                  const count = facetedPlatformCounts[platform] ?? 0;
                  const isZero = count === 0 && !active;
                  return (
                    <motion.button
                      key={platform || 'all-platforms'}
                      layout="position"
                      type="button"
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
                      aria-pressed={active}
                      onPointerEnter={(e) => {
                        if (!shouldReduceMotion && e.pointerType === 'mouse') {
                          setHoveredPlatform(platform);
                        }
                      }}
                      onClick={() => setSelectedPlatform(platform)}
                      style={{ borderRadius: 10 }}
                      transition={shouldReduceMotion ? { duration: 0 } : { layout: PILL_SPRING }}
                      className={`relative inline-flex h-8 items-center rounded-cta border px-3 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-copper-glow text-copper-amber'
                          : isZero
                            ? 'border-portal-border/70 bg-portal-elevated/60 text-portal-muted opacity-70 hover:opacity-100 hover:border-copper-core/60 hover:text-portal-ink'
                            : 'border-portal-border bg-portal-elevated text-portal-secondary hover:border-copper-core/70 hover:text-portal-ink'
                      }`}
                    >
                      {hovered ? (
                        <motion.span
                          layoutId="catalog-platform-hover-pill"
                          style={{ borderRadius: 10 }}
                          transition={HOVER_PILL_SPRING}
                          className={`absolute inset-0 z-0 ${
                            isDark ? 'bg-white/5' : 'bg-orange-50/90'
                          }`}
                        />
                      ) : null}
                      {active ? (
                        <motion.span
                          layoutId="catalog-platform-active-pill"
                          style={{ borderRadius: 10 }}
                          transition={shouldReduceMotion ? { duration: 0 } : PILL_SPRING}
                          className={`absolute inset-0 z-0 ${
                            isDark
                              ? 'bg-copper-core/25 shadow-[0_0_20px_-6px_rgba(255,106,0,0.55)]'
                              : 'bg-orange-100/90'
                          }`}
                        />
                      ) : null}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        <span
                          dir={platform ? 'ltr' : undefined}
                          className={platform ? 'font-mono' : ''}
                        >
                          {platform === '' ? allPlatformsLabel : platform}
                        </span>
                        <span
                          className={`relative inline-flex h-4 min-w-[1.1rem] items-center justify-center overflow-hidden rounded px-1 font-mono text-[10px] font-bold transition-colors ${
                            active
                              ? isDark
                                ? 'bg-copper-glow/25 text-copper-amber'
                                : 'bg-orange-200/80 text-copper-core'
                              : isDark
                                ? 'bg-white/10 text-portal-muted'
                                : 'bg-black/5 text-portal-muted'
                          }`}
                        >
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span
                              key={count}
                              dir="ltr"
                              initial={shouldReduceMotion ? { opacity: 0 } : { y: -7, opacity: 0 }}
                              animate={shouldReduceMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
                              exit={shouldReduceMotion ? { opacity: 0 } : { y: 7, opacity: 0 }}
                              transition={shouldReduceMotion ? { duration: 0.1 } : BADGE_SPRING}
                            >
                              {count}
                            </motion.span>
                          </AnimatePresence>
                        </span>
                      </span>
                    </motion.button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 text-xs text-portal-secondary">
                <span className="inline-flex items-center gap-1">
                  <span className="relative inline-flex h-5 min-w-[1.25rem] items-center justify-center overflow-hidden">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={visibleItems.length}
                        dir="ltr"
                        initial={shouldReduceMotion ? { opacity: 0 } : { y: -10, opacity: 0 }}
                        animate={shouldReduceMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
                        exit={shouldReduceMotion ? { opacity: 0 } : { y: 10, opacity: 0 }}
                        transition={shouldReduceMotion ? { duration: 0.1 } : BADGE_SPRING}
                        className="font-mono font-bold text-portal-ink"
                      >
                        {visibleItems.length}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                  <span>{resultsWord}</span>
                </span>
                <AnimatePresence initial={false}>
                  {hasActiveTrackOrPlatformFilter ? (
                    <motion.button
                      key="quick-reset-btn"
                      layout
                      type="button"
                      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.88 }}
                      animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.88 }}
                      transition={shouldReduceMotion ? { duration: 0.12 } : BADGE_SPRING}
                      onClick={() => {
                        setSelectedPlatform('');
                        handleSelectLevel('');
                      }}
                      className="inline-flex items-center gap-1 rounded border border-portal-border bg-portal-elevated px-2 py-1 text-[11px] font-semibold text-portal-secondary transition-colors hover:border-copper-core hover:text-portal-ink"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>{messages.courses.resetFilters}</span>
                    </motion.button>
                  ) : null}
                </AnimatePresence>
              </div>
            </motion.div>

            {/* Active filter summary badges */}
            <AnimatePresence initial={false}>
              {hasAnyActiveFilter ? (
                <motion.div
                  key="active-filter-chips"
                  layout
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: 0.22, ease: CARD_EASE }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-wrap items-center gap-2 border-t border-portal-border/70 pt-3">
                    <AnimatePresence mode="popLayout" initial={false}>
                      {levelCode ? (
                        <motion.button
                          key="chip-level"
                          layout
                          type="button"
                          onClick={() => handleSelectLevel('')}
                          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: 4 }}
                          animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
                          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.84, y: -4 }}
                          transition={shouldReduceMotion ? { duration: 0.12 } : BADGE_SPRING}
                          className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            isDark
                              ? 'border-gold-cta/50 bg-gold-cta/15 text-gold-cta hover:bg-gold-cta/25'
                              : 'border-amber-500/50 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          }`}
                        >
                          <span dir="ltr" className="font-mono font-bold">
                            {levelCode}
                          </span>
                          <span>{activeLevelLabel}</span>
                          <X className="h-3 w-3 opacity-80" aria-hidden="true" />
                        </motion.button>
                      ) : null}

                      {selectedPlatform ? (
                        <motion.button
                          key="chip-platform"
                          layout
                          type="button"
                          onClick={() => setSelectedPlatform('')}
                          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: 4 }}
                          animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
                          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.84, y: -4 }}
                          transition={shouldReduceMotion ? { duration: 0.12 } : BADGE_SPRING}
                          className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            isDark
                              ? 'border-copper-glow/55 bg-copper-core/20 text-copper-amber hover:bg-copper-core/30'
                              : 'border-copper-core/45 bg-orange-50 text-copper-core hover:bg-orange-100'
                          }`}
                        >
                          <span dir="ltr" className="font-mono">
                            {selectedPlatform}
                          </span>
                          <X className="h-3 w-3 opacity-80" aria-hidden="true" />
                        </motion.button>
                      ) : null}

                      {requiredTier ? (
                        <motion.button
                          key="chip-tier"
                          layout
                          type="button"
                          onClick={() => {
                            hasFullSet.current = false;
                            setRequiredTier('');
                            setServerLevelCode(levelCode);
                            setPage(1);
                          }}
                          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: 4 }}
                          animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
                          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.84, y: -4 }}
                          transition={shouldReduceMotion ? { duration: 0.12 } : BADGE_SPRING}
                          className="inline-flex items-center gap-1.5 rounded border border-portal-border bg-portal-elevated px-2.5 py-1 text-[11px] font-semibold text-portal-ink transition-colors hover:border-copper-core"
                        >
                          <span>{messages.tiers[requiredTier]}</span>
                          <X className="h-3 w-3 opacity-70" aria-hidden="true" />
                        </motion.button>
                      ) : null}

                      {search ? (
                        <motion.button
                          key="chip-search"
                          layout
                          type="button"
                          onClick={() => {
                            hasFullSet.current = false;
                            setSearchInput('');
                            setSearch('');
                            setServerLevelCode(levelCode);
                            setPage(1);
                          }}
                          initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: 4 }}
                          animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
                          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.84, y: -4 }}
                          transition={shouldReduceMotion ? { duration: 0.12 } : BADGE_SPRING}
                          className="inline-flex items-center gap-1.5 rounded border border-portal-border bg-portal-elevated px-2.5 py-1 text-[11px] font-semibold text-portal-ink transition-colors hover:border-copper-core"
                        >
                          <Search className="h-3 w-3 opacity-70" aria-hidden="true" />
                          <span className="max-w-[160px] truncate">{search}</span>
                          <X className="h-3 w-3 opacity-70" aria-hidden="true" />
                        </motion.button>
                      ) : null}
                    </AnimatePresence>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        </LayoutGroup>
      </motion.section>

      <motion.div
        layout="position"
        transition={shouldReduceMotion ? { duration: 0 } : { layout: FILTER_SECTION_SPRING }}
      >
        <ProblemAlert error={error} onRetry={() => void loadCourses()} />
      </motion.div>

      {loading && items.length === 0 ? (
        <CardGridSkeleton count={6} />
      ) : (
        <LayoutGroup id="catalog-courses-grid">
          <AnimatePresence mode="wait">
            {visibleItems.length === 0 ? (
              <motion.div
                key="catalog-empty-state"
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
                animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
                transition={{ duration: 0.25, ease: CARD_EASE }}
              >
                <EmptyState
                  title={messages.courses.emptyTitle}
                  description={messages.courses.emptyDescription}
                  actionLabel={messages.courses.resetFilters}
                  onAction={handleResetFilters}
                />
              </motion.div>
            ) : (
              <motion.div
                key="catalog-card-grid"
                layout="position"
                variants={getCatalogGridVariants(Boolean(shouldReduceMotion))}
                initial="hidden"
                animate={{ opacity: loading ? 0.65 : 1 }}
                transition={{ duration: 0.2, layout: LAYOUT_SPRING }}
                data-catalog-grid="courses"
                className="relative grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
              >
                <AnimatePresence mode="popLayout">
                  {visibleItems.map((course, index) => (
                    <CourseCatalogCard
                      key={course.id}
                      course={course}
                      index={index}
                      locale={locale}
                      isDark={isDark}
                      locked={!hasTierAtLeast(course.requiredTier)}
                      activeLevel={levelCode}
                      activePlatform={selectedPlatform}
                      upgradingTier={upgradingTier}
                      upgradeTierCta={messages.courses.upgradeTierCta}
                      openCourseCta={messages.courses.openCourseCta}
                      onUpgradeViaFxbo={() => void handleUpgradeViaFxbo()}
                      ArrowIcon={ArrowIcon}
                    />
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </LayoutGroup>
      )}

      {visibleItems.length > 0 && meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                disabled={!meta.hasPreviousPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-10 items-center gap-1 rounded-cta border border-portal-border bg-portal-card px-4 text-xs font-semibold text-portal-ink disabled:opacity-40 hover:border-gold-cta"
              >
                {dir === 'rtl' ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                <span>{messages.common.previous}</span>
              </button>
              <span dir="ltr" className="font-mono text-xs text-portal-secondary">
                {meta.page} / {meta.totalPages}
              </span>
              <button
                type="button"
                disabled={!meta.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex h-10 items-center gap-1 rounded-cta border border-portal-border bg-portal-card px-4 text-xs font-semibold text-portal-ink disabled:opacity-40 hover:border-gold-cta"
              >
                <span>{messages.common.next}</span>
                {dir === 'rtl' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
          </div>
      ) : null}
    </div>
  );
}
