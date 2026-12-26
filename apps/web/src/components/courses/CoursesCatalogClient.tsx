'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  GraduationCap,
  Lock,
  Search,
  User,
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

const LEVEL_CODES = ['', '01', '02', '03', '04'] as const;
const TIER_OPTIONS: Array<'' | AccountTierCode> = [
  '',
  'ACADEMY_FREE',
  'DEMO_TRADER',
  'LIVE_CLIENT',
  'VIP_CLIENT',
];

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

  const [items, setItems] = useState<CourseListItem[]>(initialItems);
  const [meta, setMeta] = useState<PaginatedMeta>(initialMeta);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [levelCode, setLevelCode] = useState<string>(initialLevel);
  const [requiredTier, setRequiredTier] = useState<'' | AccountTierCode>('');
  const [page, setPage] = useState(1);
  const [upgradingTier, setUpgradingTier] = useState(false);
  const isFirstRender = useRef(true);

  const loadCourses = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '9',
      });
      if (search) params.set('search', search);
      if (levelCode) params.set('levelCode', levelCode);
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
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, search, levelCode, requiredTier]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    void loadCourses();
  }, [loadCourses]);

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearch('');
    setLevelCode('');
    setRequiredTier('');
    setPage(1);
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
      <section className="rounded-card border border-portal-border bg-portal-card p-4 sm:p-5 space-y-4">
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
              setRequiredTier(e.target.value as '' | AccountTierCode);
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

        <div className="flex flex-wrap items-center gap-2">
          {LEVEL_CODES.map((code) => {
            const active = levelCode === code;
            return (
              <button
                key={code || 'all'}
                type="button"
                onClick={() => {
                  setLevelCode(code);
                  setPage(1);
                }}
                className={`inline-flex h-9 items-center rounded-cta border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                    : 'border-portal-border bg-portal-elevated text-portal-secondary hover:border-copper-core hover:text-portal-ink'
                }`}
              >
                {code === '' ? (
                  messages.courses.allLevels
                ) : (
                  <span>
                    <span dir="ltr" className="font-mono me-1">
                      {code}
                    </span>
                    {messages.courses.levelWord}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <ProblemAlert error={error} onRetry={() => void loadCourses()} />

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : items.length === 0 ? (
        <EmptyState
          title={messages.courses.emptyTitle}
          description={messages.courses.emptyDescription}
          actionLabel={messages.courses.resetFilters}
          onAction={handleResetFilters}
        />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((course) => {
              const title = locale === 'ar' ? course.titleAr : course.titleEn;
              const summary = locale === 'ar' ? course.summaryAr : course.summaryEn;
              const locked = !hasTierAtLeast(course.requiredTier);
              const hours = Math.max(1, Math.round((course.estimatedMinutes ?? 120) / 60));

              return (
                <article
                  key={course.id}
                  className="group flex flex-col overflow-hidden rounded-card border border-portal-border bg-portal-card transition-colors hover:border-copper-core/70"
                >
                  <div
                    className={`relative flex h-36 flex-col justify-between border-b border-portal-border p-5 ${
                      isDark
                        ? 'bg-[linear-gradient(135deg,#2a0d00_0%,#120804_55%,#0a0a0a_100%)] text-white'
                        : 'bg-[linear-gradient(135deg,#fff5eb_0%,#fffaf5_55%,#f8fafc_100%)] text-portal-ink'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        dir="ltr"
                        className={`rounded border px-2.5 py-0.5 font-mono text-xs font-bold ${
                          isDark
                            ? 'border-copper-glow/40 bg-black/60 text-copper-amber'
                            : 'border-copper-core/40 bg-orange-50 text-copper-core'
                        }`}
                      >
                        {course.level.code}
                      </span>
                      <TierBadge tier={course.requiredTier} locked={locked} />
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

                  <div className="flex flex-1 flex-col p-5 space-y-3">
                    <h2 className="line-clamp-2 text-base font-bold text-portal-ink group-hover:text-copper-core transition-colors">
                      {title}
                    </h2>
                    <p className="line-clamp-3 flex-1 text-xs leading-relaxed text-portal-secondary">
                      {summary}
                    </p>

                    <div className="flex items-center justify-between gap-2 border-t border-portal-border pt-4">
                      {locked ? (
                        <button
                          type="button"
                          disabled={upgradingTier}
                          onClick={() => void handleUpgradeViaFxbo()}
                          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-cta border border-copper-glow bg-portal-accentSurface px-3 text-xs font-semibold text-copper-core transition-colors hover:bg-gold-cta hover:text-ink-onGold"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>{messages.courses.upgradeTierCta}</span>
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      ) : (
                        <Link
                          href={`/${locale}/courses/${encodeURIComponent(course.slug)}`}
                          prefetch={false}
                          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-cta bg-gold-cta px-3 text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover"
                        >
                          <span>{messages.courses.openCourseCta}</span>
                          <ArrowIcon className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {meta && meta.totalPages > 1 ? (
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
        </>
      )}
    </div>
  );
}
