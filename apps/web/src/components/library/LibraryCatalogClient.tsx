'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  ExternalLink,
  FileText,
  Lock,
  Search,
  ShieldCheck,
  User,
} from 'lucide-react';
import { fxboApi } from '@/lib/api/services';
import type { AccountTierCode, BookListItem } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { isSafeHttpUrl } from '@/lib/security/safe-text';
import { ProtectedPdfViewerModal } from '@/components/library/ProtectedPdfViewerModal';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  CATALOG_HOVER_EASE,
  getCatalogCardBannerGlowVariants,
  getCatalogCardEntranceProps,
  getCatalogCardHoverVariants,
  getCatalogCardIconVariants,
  getCatalogCardSheenVariants,
  getCatalogGridVariants,
  getDashboardCardTapAnimation,
} from '@/components/dashboard/card-motion';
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

export function LibraryCatalogClient({
  locale,
  initialItems,
}: {
  locale: SupportedLocale;
  initialItems: BookListItem[];
}) {
  const router = useRouter();
  const { messages } = useLocale();
  const { isDark } = useTheme();
  const { user, hasTierAtLeast } = useAuth();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const cardTap = getDashboardCardTapAnimation(shouldReduceMotion);
  const sheenVariants = getCatalogCardSheenVariants(shouldReduceMotion);
  const bannerGlowVariants = getCatalogCardBannerGlowVariants(shouldReduceMotion);
  const iconVariants = getCatalogCardIconVariants(shouldReduceMotion);

  const [books, setBooks] = useState<BookListItem[]>(initialItems);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [levelCode, setLevelCode] = useState('');
  const [requiredTier, setRequiredTier] = useState<'' | AccountTierCode>('');
  const [activeBook, setActiveBook] = useState<BookListItem | null>(null);
  const isFirstRender = useRef(true);

  const loadBooks = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: '1', limit: '24' });
      if (search) params.set('search', search);
      if (requiredTier) params.set('requiredTier', requiredTier);
      const res = await fetch(`/api/public/books?${params.toString()}`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { items: BookListItem[] };
      setBooks(data.items);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search, requiredTier]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    void loadBooks();
  }, [loadBooks]);

  const filteredBooks = levelCode
    ? books.filter((b) => b.level?.code === levelCode)
    : books;

  const handleOpenBook = (book: BookListItem) => {
    if (!user && !book.isPreview) {
      router.push(
        `/${locale}/clients/login?next=${encodeURIComponent(`/${locale}/library`)}`,
      );
      return;
    }
    if (!user && book.isPreview) {
      router.push(
        `/${locale}/clients/login?next=${encodeURIComponent(`/${locale}/library`)}`,
      );
      return;
    }
    setActiveBook(book);
  };

  const handleUpgrade = async () => {
    if (!user) {
      router.push(`/${locale}/clients/register`);
      return;
    }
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
    }
  };

  return (
    <div className="mx-auto max-w-academy px-4 py-10 sm:px-6 lg:px-8 space-y-8 text-portal-ink">
      <section
        className={`rounded-card border border-portal-border p-6 sm:p-8 space-y-2 ${
          isDark
            ? 'bg-[radial-gradient(circle_at_15%_0%,rgba(255,106,0,0.2),rgba(10,10,10,0.95)_55%)]'
            : 'bg-[radial-gradient(circle_at_15%_0%,rgba(255,106,0,0.12),rgba(255,255,255,0.98)_60%)]'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-copper-amber">
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>{messages.library.kicker}</span>
        </span>
        <h1 className="text-2xl font-bold text-portal-ink sm:text-3xl">{messages.library.title}</h1>
        <p className="max-w-2xl text-sm text-portal-secondary">{messages.library.subtitle}</p>
      </section>

      {/* Filters */}
      <section className="rounded-card border border-portal-border bg-portal-card p-4 sm:p-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(searchInput.trim());
          }}
          className="flex flex-col gap-3 md:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto h-4 w-4 text-portal-muted" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={messages.library.searchPlaceholder}
              className="h-11 w-full rounded-cta border border-portal-border bg-portal-input ps-10 pe-4 text-sm text-portal-ink placeholder:text-portal-muted focus:border-gold-cta focus:outline-none"
            />
          </div>
          <select
            aria-label={messages.courses.filterTierLabel}
            value={requiredTier}
            onChange={(e) => setRequiredTier(e.target.value as '' | AccountTierCode)}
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
            className="inline-flex h-11 items-center justify-center rounded-cta bg-gold-cta px-6 text-sm font-bold text-ink-onGold"
          >
            {messages.common.search}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {LEVEL_CODES.map((code) => (
            <button
              key={code || 'all'}
              type="button"
              onClick={() => setLevelCode(code)}
              className={`inline-flex h-9 items-center rounded-cta border px-3.5 text-xs font-semibold transition-colors ${
                levelCode === code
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
          ))}
        </div>
      </section>

      <ProblemAlert error={error} onRetry={() => void loadBooks()} />

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : filteredBooks.length === 0 ? (
        <EmptyState
          title={messages.library.emptyTitle}
          description={messages.library.emptyDesc}
          actionLabel={messages.courses.resetFilters}
          onAction={() => {
            setSearchInput('');
            setSearch('');
            setLevelCode('');
            setRequiredTier('');
          }}
        />
      ) : (
        <motion.div
          variants={getCatalogGridVariants(shouldReduceMotion)}
          initial="hidden"
          animate="visible"
          data-catalog-grid="library"
          className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <AnimatePresence mode="popLayout">
            {filteredBooks.map((book, idx) => {
              const title = locale === 'ar' ? book.titleAr : book.titleEn;
              const desc = locale === 'ar' ? book.descriptionAr : book.descriptionEn;
              const locked = !book.isPreview && !hasTierAtLeast(book.requiredTier);
              const entranceMotion = getCatalogCardEntranceProps(idx, shouldReduceMotion);
              const cardHoverVariants = getCatalogCardHoverVariants({
                locked,
                isDark,
                reducedMotion: shouldReduceMotion,
                liftY: -5,
                scale: 1.014,
              });

              return (
                <motion.div
                  key={book.id}
                  layout="position"
                  initial={entranceMotion.initial}
                  animate={entranceMotion.animate}
                  exit={entranceMotion.exit}
                  transition={entranceMotion.transition}
                  className="h-full will-change-transform"
                  data-book-card-entrance={idx}
                >
                <motion.article
                  variants={cardHoverVariants}
                  initial="rest"
                  animate="rest"
                  whileHover={!shouldReduceMotion ? 'hover' : undefined}
                  whileTap={
                    cardTap
                      ? {
                          y: -2,
                          scale: cardTap.scale,
                          transition: { duration: 0.14, ease: CATALOG_HOVER_EASE },
                        }
                      : undefined
                  }
                  data-book-card={book.id}
                  className={`group relative flex h-full flex-col overflow-hidden will-change-transform rounded-card border border-portal-border bg-portal-card transition-[border-color] duration-300 ${
                    locked ? 'hover:border-gold-cta/65' : 'hover:border-copper-core/75'
                  }`}
                >
                  {!shouldReduceMotion ? (
                    <motion.div
                      aria-hidden="true"
                      variants={sheenVariants}
                      className={`pointer-events-none absolute inset-x-0 top-0 z-20 h-[2px] origin-center will-change-transform ${
                        locked
                          ? 'bg-[linear-gradient(90deg,transparent_0%,#F5C400_35%,#FFD952_50%,#F5C400_65%,transparent_100%)]'
                          : 'bg-[linear-gradient(90deg,transparent_0%,#FF6A00_35%,#F5C400_50%,#FF9A2E_65%,transparent_100%)]'
                      }`}
                    />
                  ) : null}
                  <div
                    className={`relative flex items-center justify-between gap-2 overflow-hidden border-b border-portal-border p-4 ${
                      isDark
                        ? 'bg-[linear-gradient(135deg,#220c00_0%,#0d0a08_100%)]'
                        : 'bg-[linear-gradient(135deg,#fff5eb_0%,#f8fafc_100%)]'
                    }`}
                  >
                    {!shouldReduceMotion ? (
                      <motion.div
                        aria-hidden="true"
                        variants={bannerGlowVariants}
                        className={`pointer-events-none absolute inset-0 ${
                          locked
                            ? isDark
                              ? 'bg-[radial-gradient(circle_at_50%_0%,rgba(245,196,0,0.22),transparent_72%)]'
                              : 'bg-[radial-gradient(circle_at_50%_0%,rgba(245,196,0,0.16),transparent_72%)]'
                            : isDark
                              ? 'bg-[radial-gradient(circle_at_50%_0%,rgba(255,106,0,0.26),transparent_72%)]'
                              : 'bg-[radial-gradient(circle_at_50%_0%,rgba(255,106,0,0.15),transparent_72%)]'
                        }`}
                      />
                    ) : null}
                    <span
                      dir="ltr"
                      className={`relative z-10 rounded border px-2.5 py-0.5 font-mono text-xs font-bold ${
                        isDark
                          ? 'border-copper-glow/40 bg-black/60 text-copper-amber'
                          : 'border-copper-core/40 bg-orange-50 text-copper-core'
                      }`}
                    >
                      {book.level?.code ?? 'REF'}
                    </span>
                    <div className="relative z-10">
                      <TierBadge tier={book.requiredTier} locked={locked} />
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col p-5 space-y-3">
                    <h2 className="line-clamp-2 text-base font-bold text-portal-ink transition-colors group-hover:text-copper-core">
                      {title}
                    </h2>
                    <p className="line-clamp-3 flex-1 text-xs leading-relaxed text-portal-secondary">
                      {desc}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-portal-muted">
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3.5 w-3.5 text-copper-amber" />
                        {book.authorName}
                      </span>
                      {book.pageCount ? (
                        <span className="inline-flex items-center gap-1">
                          <FileText className="h-3.5 w-3.5" />
                          <span dir="ltr">{book.pageCount}</span> {messages.content.pagesLabel}
                        </span>
                      ) : null}
                      {book.watermarkEnabled ? (
                        <span className="inline-flex items-center gap-1 text-copper-core">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {messages.library.watermarkedBadge}
                        </span>
                      ) : null}
                    </div>

                    <div className="border-t border-portal-border pt-4">
                      {locked ? (
                        <button
                          type="button"
                          onClick={() => void handleUpgrade()}
                          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-cta border border-copper-glow bg-portal-accentSurface text-xs font-semibold text-copper-core transition-colors hover:bg-gold-cta hover:text-ink-onGold"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>{messages.courses.upgradeTierCta}</span>
                          <motion.span variants={iconVariants} className="inline-flex">
                            <ExternalLink className="h-3 w-3" />
                          </motion.span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenBook(book)}
                          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover"
                        >
                          <motion.span variants={iconVariants} className="inline-flex">
                            <BookOpen className="h-4 w-4" />
                          </motion.span>
                          <span>{messages.library.openBookButton}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </motion.article>
              </motion.div>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}

      {activeBook ? (
        <ProtectedPdfViewerModal book={activeBook} onClose={() => setActiveBook(null)} />
      ) : null}
    </div>
  );
}
