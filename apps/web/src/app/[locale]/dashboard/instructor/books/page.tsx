'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { Loader2, UploadCloud } from 'lucide-react';
import { ResponsiveDataTable, StatusBadge, type DataColumn } from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { contentAdminApi } from '@/lib/api/dashboard-services';
import { booksApi } from '@/lib/api/services';
import type { AccountTierCode, BookListItem } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

const MAX_PDF_BYTES = 15 * 1024 * 1024;

export default function InstructorBooksPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [books, setBooks] = useState<BookListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const [slug, setSlug] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [category, setCategory] = useState('TRADING_FUNDAMENTALS');
  const [requiredTier, setRequiredTier] = useState<AccountTierCode>('ACADEMY_FREE');
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await booksApi.list({ page: 1, limit: 30 });
      setBooks(res.items ?? []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? '');
        const idx = result.indexOf(',');
        resolve(idx >= 0 ? result.slice(idx + 1) : result);
      };
      reader.onerror = () => reject(new Error('Failed to read PDF file'));
      reader.readAsDataURL(file);
    });

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    if (selectedFile.type !== 'application/pdf' || selectedFile.size > MAX_PDF_BYTES) {
      setError(new Error(messages.instructor.pdfValidationError));
      return;
    }

    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const contentBase64 = await fileToBase64(selectedFile);
      await contentAdminApi.uploadBook({
        slug: slug.trim().toLowerCase(),
        titleAr: titleAr.trim(),
        titleEn: titleEn.trim(),
        descriptionAr: descriptionAr.trim(),
        descriptionEn: descriptionEn.trim(),
        authorName: authorName.trim(),
        category,
        originalFileName: selectedFile.name,
        mimeType: 'application/pdf',
        contentBase64,
        watermarkEnabled,
        requiredTier,
        publishStatus: 'DRAFT',
      });
      setNotice(messages.dashboard.savedSuccess);
      setSlug('');
      setTitleAr('');
      setTitleEn('');
      setDescriptionAr('');
      setDescriptionEn('');
      setAuthorName('');
      setSelectedFile(null);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setUploading(false);
    }
  };

  const columns: DataColumn<BookListItem>[] = [
    {
      key: 'title',
      header: messages.instructor.bookTitleCol,
      render: (row) => (
        <div>
          <p className="font-bold text-white">{locale === 'ar' ? row.titleAr : row.titleEn}</p>
          <p className="text-[11px] text-ink-muted">{row.authorName}</p>
        </div>
      ),
    },
    {
      key: 'tier',
      header: messages.instructor.requiredTierLabel,
      render: (row) => <TierBadge tier={row.requiredTier} />,
    },
    {
      key: 'watermark',
      header: messages.instructor.watermarkToggleLabel,
      render: (row) => (
        <StatusBadge status={row.watermarkEnabled ? 'ACTIVE' : 'DRAFT'} label={row.watermarkEnabled ? 'ON' : 'OFF'} />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">{messages.instructor.navBooks}</h2>
        <p className="text-xs text-ink-secondary">{messages.instructor.booksSubtitle}</p>
      </div>

      {error ? <ProblemAlert error={error} /> : null}
      {notice ? (
        <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
          {notice}
        </div>
      ) : null}

      <form onSubmit={handleUpload} className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4">
        <div className="flex items-center gap-2 text-gold-cta">
          <UploadCloud className="h-5 w-5" />
          <h3 className="text-sm font-bold text-white">{messages.instructor.uploadPdfTitle}</h3>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <input
            type="text"
            required
            dir="ltr"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="risk-management-handbook"
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
          <input
            type="text"
            required
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder={messages.instructor.authorPlaceholder}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
          <input
            type="text"
            required
            value={titleAr}
            onChange={(e) => setTitleAr(e.target.value)}
            placeholder={messages.instructor.titleArPlaceholder}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
          <input
            type="text"
            required
            dir="ltr"
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            placeholder={messages.instructor.titleEnPlaceholder}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
          <textarea
            rows={2}
            required
            value={descriptionAr}
            onChange={(e) => setDescriptionAr(e.target.value)}
            placeholder={messages.instructor.descArPlaceholder}
            className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
          />
          <textarea
            rows={2}
            required
            dir="ltr"
            value={descriptionEn}
            onChange={(e) => setDescriptionEn(e.target.value)}
            placeholder={messages.instructor.descEnPlaceholder}
            className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          >
            <option value="TRADING_FUNDAMENTALS">TRADING_FUNDAMENTALS</option>
            <option value="TECHNICAL_ANALYSIS">TECHNICAL_ANALYSIS</option>
            <option value="RISK_MANAGEMENT">RISK_MANAGEMENT</option>
            <option value="INSTITUTIONAL">INSTITUTIONAL</option>
          </select>
          <select
            value={requiredTier}
            onChange={(e) => setRequiredTier(e.target.value as AccountTierCode)}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          >
            <option value="ACADEMY_FREE">ACADEMY_FREE</option>
            <option value="DEMO_TRADER">DEMO_TRADER</option>
            <option value="LIVE_CLIENT">LIVE_CLIENT</option>
            <option value="VIP_CLIENT">VIP_CLIENT</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <input
            type="file"
            required
            accept="application/pdf"
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            className="text-xs text-ink-secondary file:me-3 file:rounded-cta file:border-0 file:bg-copper-deep file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
          />
          <label className="inline-flex items-center gap-2 text-xs text-white/90">
            <input
              type="checkbox"
              checked={watermarkEnabled}
              onChange={(e) => setWatermarkEnabled(e.target.checked)}
              className="accent-gold-cta"
            />
            <span>{messages.instructor.watermarkToggleLabel}</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={uploading}
          className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
        >
          {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          <span>{messages.instructor.uploadPdfTitle}</span>
        </button>
      </form>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <ResponsiveDataTable
          rows={books}
          columns={columns}
          emptyTitle={messages.library.emptyTitle}
          emptyDescription={messages.library.emptyDesc}
        />
      )}
    </div>
  );
}
