'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { BookOpen, FileText } from 'lucide-react';
import { FilterBar } from '@/components/dashboard/DashboardKit';
import { ProtectedPdfViewerModal } from '@/components/library/ProtectedPdfViewerModal';
import { CardGridSkeleton, EmptyState, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { booksApi } from '@/lib/api/services';
import type { BookListItem } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function StudentLibraryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [books, setBooks] = useState<BookListItem[]>([]);
  const [search, setSearch] = useState('');
  const [activeBook, setActiveBook] = useState<BookListItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadBooks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await booksApi.list({ page: 1, limit: 24, search: search || undefined });
      setBooks(res.items ?? []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadBooks();
  }, [loadBooks]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">{messages.student.navLibrary}</h2>
        <p className="text-xs text-ink-secondary">{messages.student.librarySubtitle}</p>
      </div>

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={messages.dashboard.searchPlaceholder}
      />

      {error ? <ProblemAlert error={error} onRetry={loadBooks} /> : null}

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : books.length === 0 ? (
        <EmptyState title={messages.library.emptyTitle} description={messages.library.emptyDesc} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {books.map((book) => (
            <div
              key={book.id}
              className="flex flex-col justify-between rounded-card border border-line-dark bg-[#121212] p-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-copper-core/50 bg-copper-deep/25 text-copper-amber">
                    <BookOpen className="h-4 w-4" />
                  </span>
                  <TierBadge tier={book.requiredTier} />
                </div>
                <h3 className="text-sm font-bold text-white">
                  {locale === 'ar' ? book.titleAr : book.titleEn}
                </h3>
                <p className="text-xs text-ink-secondary line-clamp-2">
                  {locale === 'ar' ? book.descriptionAr : book.descriptionEn}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-line-dark pt-3">
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                  <FileText className="h-3.5 w-3.5" />
                  <span dir="ltr" className="font-mono">
                    {book.pageCount ?? '—'}p
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveBook(book)}
                  className="inline-flex h-8 items-center rounded-cta bg-gold-cta px-3 text-[11px] font-bold text-ink-onGold hover:bg-gold-hover"
                >
                  {messages.library.openProtected}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeBook ? (
        <ProtectedPdfViewerModal book={activeBook} onClose={() => setActiveBook(null)} />
      ) : null}
    </div>
  );
}
