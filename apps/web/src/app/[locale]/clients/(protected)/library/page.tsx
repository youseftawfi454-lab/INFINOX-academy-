'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  BookOpen,
  Clock,
  FileText,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  getModalBackdropMotionProps,
  getModalPanelMotionProps,
} from '@/components/dashboard/modal-motion';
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
  FilterBar,
  PortalCardSkeleton,
} from '@/portals/shared/PortalLayoutPrimitives';
import { EmptyState, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { clientsApi } from '@/portals/clients/api';
import { useClientAuth } from '@/portals/clients/auth-context';
import type { BookListItem, BookSignedAccessResponse } from '@/portals/clients/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { getTierRank, isSafeHttpUrl } from '@/lib/security/safe-text';

export default function ClientLibraryPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const { user } = useClientAuth();

  const [books, setBooks] = useState<BookListItem[]>([]);
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  // Protected PDF Viewer modal state
  const [viewerBook, setViewerBook] = useState<BookListItem | null>(null);
  const [access, setAccess] = useState<BookSignedAccessResponse | null>(null);
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessError, setAccessError] = useState<unknown>(null);

  const { isDark } = useTheme();
  const userRank = getTierRank(user?.accountTierCode ?? 'ACADEMY_FREE');
  const shouldReduceMotion = Boolean(useReducedMotion());
  const backdropMotion = getModalBackdropMotionProps(shouldReduceMotion);
  const panelMotion = getModalPanelMotionProps(shouldReduceMotion);
  const cardTap = getDashboardCardTapAnimation(shouldReduceMotion);
  const sheenVariants = getCatalogCardSheenVariants(shouldReduceMotion);
  const bannerGlowVariants = getCatalogCardBannerGlowVariants(shouldReduceMotion);
  const iconVariants = getCatalogCardIconVariants(shouldReduceMotion);

  useEffect(() => {
    let active = true;
    const handle = window.setTimeout(() => {
      setLoading(true);
      clientsApi
        .listBooks({
          search: search.trim() || undefined,
          levelCode: levelFilter || undefined,
          requiredTier: tierFilter || undefined,
          limit: 30,
        })
        .then((res) => {
          if (active) setBooks(res.items ?? []);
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
  }, [search, levelFilter, tierFilter]);

  const requestSignedPdf = async (book: BookListItem) => {
    setViewerBook(book);
    setAccess(null);
    setAccessError(null);
    setAccessLoading(true);
    try {
      const signed = await clientsApi.getBookAccess(book.id);
      if (signed.signedUrl && !isSafeHttpUrl(signed.signedUrl)) {
        throw new Error(isAr ? 'رابط PDF الموقّع غير صالح.' : 'Invalid signed PDF URL.');
      }
      setAccess(signed);
    } catch (err) {
      setAccessError(err);
    } finally {
      setAccessLoading(false);
    }
  };

  // Auto-poll when server watermark job is still pending/processing.
  useEffect(() => {
    if (!viewerBook || !access) return;
    const wmStatus = access.watermark?.status;
    if (wmStatus !== 'PENDING' && wmStatus !== 'PROCESSING') return;

    const timer = window.setTimeout(() => {
      void requestSignedPdf(viewerBook);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [access?.watermark?.status, viewerBook?.id]);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-portal-ink flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-gold-cta" />
          <span>{isAr ? 'المكتبة الرقمية والكتب المحمية' : 'Protected Digital Library'}</span>
        </h2>
        <p className="text-xs text-portal-secondary">
          {isAr
            ? 'تُفتح ملفات PDF عبر روابط مؤقتة موقّعة مع علامة مائية مخصّصة باسمك وبياناتك.'
            : 'PDF references open exclusively via short-lived signed URLs stamped with your personal watermark.'}
        </p>
      </div>

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={isAr ? 'ابحث باسم الكتاب أو المؤلف...' : 'Search by book title or author...'}
      >
        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
        >
          <option value="">{isAr ? 'كل المستويات' : 'All Levels'}</option>
          <option value="01">01 — {isAr ? 'أساسيات السوق' : 'Fundamentals'}</option>
          <option value="02">02 — {isAr ? 'فئات الأصول' : 'Asset Classes'}</option>
          <option value="03">03 — {isAr ? 'استراتيجيات التداول' : 'Strategies'}</option>
          <option value="04">04 — {isAr ? 'إدارة المخاطر' : 'Risk Management'}</option>
        </select>
        <select
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value)}
          className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
        >
          <option value="">{isAr ? 'كل الفئات' : 'All Tiers'}</option>
          <option value="ACADEMY_FREE">ACADEMY_FREE</option>
          <option value="DEMO_TRADER">DEMO_TRADER</option>
          <option value="LIVE_CLIENT">LIVE_CLIENT</option>
          <option value="VIP_CLIENT">VIP_CLIENT</option>
        </select>
      </FilterBar>

      <ProblemAlert error={error} />

      {loading ? (
        <PortalCardSkeleton rows={3} />
      ) : books.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا توجد مراجع مطابقة' : 'No matching references'}
          description={
            isAr
              ? 'جرّب تعديل معايير البحث لاستعراض الكتب والمراجع المتاحة.'
              : 'Try adjusting your filters to view available books.'
          }
        />
      ) : (
        <motion.div
          variants={getCatalogGridVariants(shouldReduceMotion)}
          initial="hidden"
          animate="visible"
          data-catalog-grid="portal-library"
          className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
        >
          <AnimatePresence mode="popLayout">
            {books.map((book, idx) => {
              const locked = !book.isPreview && getTierRank(book.requiredTier) > userRank;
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
                  className={`group relative flex h-full flex-col justify-between overflow-hidden will-change-transform rounded-card border border-portal-border bg-portal-card p-5 space-y-4 transition-[border-color] duration-300 ${
                    locked ? 'hover:border-gold-cta/60' : 'hover:border-copper-core/70'
                  }`}
                >
                  {!shouldReduceMotion ? (
                    <>
                      <motion.div
                        aria-hidden="true"
                        variants={sheenVariants}
                        className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] origin-center will-change-transform ${
                          locked
                            ? 'bg-[linear-gradient(90deg,transparent_0%,#F5C400_35%,#FFD952_50%,#F5C400_65%,transparent_100%)]'
                            : 'bg-[linear-gradient(90deg,transparent_0%,#FF6A00_35%,#F5C400_50%,#FF9A2E_65%,transparent_100%)]'
                        }`}
                      />
                      <motion.div
                        aria-hidden="true"
                        variants={bannerGlowVariants}
                        className={`pointer-events-none absolute inset-x-0 top-0 h-28 ${
                          locked
                            ? isDark
                              ? 'bg-[radial-gradient(circle_at_50%_0%,rgba(245,196,0,0.16),transparent_72%)]'
                              : 'bg-[radial-gradient(circle_at_50%_0%,rgba(245,196,0,0.12),transparent_72%)]'
                            : isDark
                              ? 'bg-[radial-gradient(circle_at_50%_0%,rgba(255,106,0,0.18),transparent_72%)]'
                              : 'bg-[radial-gradient(circle_at_50%_0%,rgba(255,106,0,0.1),transparent_72%)]'
                        }`}
                      />
                    </>
                  ) : null}
                  <div className="relative z-10 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <motion.span
                        variants={iconVariants}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-copper-core/40 bg-portal-accentSurface text-gold-cta"
                      >
                        <FileText className="h-5 w-5" />
                      </motion.span>
                      <TierBadge tier={book.requiredTier} locked={locked} />
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-portal-ink line-clamp-2 transition-colors group-hover:text-copper-core">
                        {isAr ? book.titleAr : book.titleEn}
                      </h3>
                      <p className="mt-1 text-[11px] text-portal-muted">{book.authorName}</p>
                    </div>

                    <p className="text-xs leading-relaxed text-portal-secondary line-clamp-3">
                      {isAr ? book.descriptionAr : book.descriptionEn}
                    </p>
                  </div>

                  <div className="relative z-10 border-t border-portal-border pt-3 space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-portal-muted">
                      <span>
                        {book.level ? (isAr ? book.level.titleAr : book.level.titleEn) : book.category}
                      </span>
                      {book.pageCount ? (
                        <span dir="ltr" className="font-mono">
                          {book.pageCount} pp
                        </span>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => void requestSignedPdf(book)}
                      className={`flex h-10 w-full items-center justify-center gap-2 rounded-cta text-xs font-bold transition-colors ${
                        locked
                          ? 'border border-copper-glow/50 bg-portal-elevated text-portal-muted cursor-not-allowed'
                          : 'bg-gold-cta text-ink-onGold hover:bg-gold-hover'
                      }`}
                    >
                      {locked ? (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          <span>{isAr ? 'يتطلب ترقية الفئة' : 'Tier Upgrade Required'}</span>
                        </>
                      ) : (
                        <>
                          <motion.span variants={iconVariants} className="inline-flex">
                            <ShieldCheck className="h-3.5 w-3.5" />
                          </motion.span>
                          <span>{isAr ? 'فتح داخل العارض المحمي' : 'Open in Protected Viewer'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </motion.article>
              </motion.div>
              );
            })}
          </AnimatePresence>
        </motion.div>
      )}

      {/* In-App Protected Watermarked PDF Viewer Modal */}
      <AnimatePresence>
        {viewerBook ? (
          <motion.div
            key={viewerBook.id}
            initial={backdropMotion.initial}
            animate={backdropMotion.animate}
            exit={backdropMotion.exit}
            transition={backdropMotion.transition}
            data-modal-backdrop
            className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={panelMotion.initial}
              animate={panelMotion.animate}
              exit={panelMotion.exit}
              transition={panelMotion.transition}
              data-modal-panel
              className="flex h-[88vh] w-full max-w-5xl will-change-transform flex-col overflow-hidden rounded-card border border-portal-border bg-portal-card shadow-2xl"
            >
            <div className="flex items-center justify-between gap-3 border-b border-portal-border bg-portal-elevated px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-portal-ink">
                  {isAr ? viewerBook.titleAr : viewerBook.titleEn}
                </h3>
                <p className="text-[11px] text-portal-muted flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-gold-cta" />
                  <span>
                    {isAr
                      ? 'مستند محمي برابط مؤقت موقّع وعلامة مائية ديناميكية'
                      : 'Protected short-lived signed PDF with dynamic watermark'}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewerBook(null);
                  setAccess(null);
                }}
                aria-label={isAr ? 'إغلاق العارض' : 'Close viewer'}
                className="inline-flex h-9 w-9 items-center justify-center rounded-cta border border-portal-border text-portal-ink hover:border-gold-cta"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative flex-1 bg-portal-bg">
              {accessLoading && !access ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <Loader2 className="h-9 w-9 animate-spin text-gold-cta" />
                  <p className="text-xs text-portal-secondary">
                    {isAr ? 'جاري توليد الرابط المؤقت الموقّع...' : 'Generating short-lived signed link...'}
                  </p>
                </div>
              ) : accessError ? (
                <div className="flex h-full items-center justify-center p-6">
                  <div className="w-full max-w-md">
                    <ProblemAlert
                      error={accessError}
                      onRetry={() => void requestSignedPdf(viewerBook)}
                    />
                  </div>
                </div>
              ) : access?.watermark?.status === 'PENDING' || access?.watermark?.status === 'PROCESSING' ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <Clock className="h-10 w-10 text-gold-cta animate-pulse" />
                  <h4 className="text-sm font-bold text-portal-ink">
                    {isAr ? 'جاري تجهيز العلامة المائية الخاصة بك...' : 'Preparing your watermarked copy...'}
                  </h4>
                  <p className="max-w-md text-xs text-portal-secondary">
                    {isAr
                      ? 'يتم الآن طباعة بياناتك الأمنية على صفحات الكتاب في الخلفية. سيتم تحديث العرض تلقائياً خلال ثوانٍ.'
                      : 'Your personalized watermark is being stamped on the PDF in the background. Auto-refreshing shortly.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void requestSignedPdf(viewerBook)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-gold-cta px-4 text-xs font-bold text-gold-cta"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{isAr ? 'تحقق الآن' : 'Check Now'}</span>
                  </button>
                </div>
              ) : access?.signedUrl ? (
                <div className="relative h-full w-full" onContextMenu={(e) => e.preventDefault()}>
                  {access.watermark?.enabled && access.watermark.text ? (
                    <div
                      aria-hidden="true"
                      dir="ltr"
                      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden opacity-20 select-none"
                    >
                      <span className="-rotate-12 font-mono text-lg font-bold text-gold-cta">
                        {access.watermark.text}
                      </span>
                    </div>
                  ) : null}
                  <iframe
                    src={`${access.signedUrl}#toolbar=0&navpanes=0`}
                    title={isAr ? viewerBook.titleAr : viewerBook.titleEn}
                    className="h-full w-full border-0"
                    sandbox="allow-scripts allow-same-origin"
                  />
                </div>
              ) : null}
            </div>
          </motion.div>
        </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
