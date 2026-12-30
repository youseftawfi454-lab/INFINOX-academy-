'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Loader2, RefreshCw, ShieldCheck, X } from 'lucide-react';
import {
  getModalBackdropMotionProps,
  getModalPanelMotionProps,
} from '@/components/dashboard/modal-motion';
import { booksApi } from '@/lib/api/services';
import type { BookListItem, BookSignedAccessResponse } from '@/lib/api/types';
import { useLocale } from '@/lib/i18n/locale-context';
import { isSafeHttpUrl } from '@/lib/security/safe-text';
import { ProblemAlert } from '@/components/ui/StateBlocks';

export function ProtectedPdfViewerModal({
  book,
  onClose,
}: {
  book: BookListItem;
  onClose: () => void;
}) {
  const { messages, locale } = useLocale();
  const [access, setAccess] = useState<BookSignedAccessResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadSignedAccess = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const response = await booksApi.getAccess(book.id);
      setAccess(response);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [book.id]);

  useEffect(() => {
    void loadSignedAccess();
  }, [loadSignedAccess]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && (e.key.toLowerCase() === 's' || e.key.toLowerCase() === 'p')) {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const title = locale === 'ar' ? book.titleAr : book.titleEn;
  const safeSignedUrl =
    access?.signedUrl && isSafeHttpUrl(access.signedUrl) ? access.signedUrl : null;
  const isWatermarkJobPending = Boolean(
    access?.watermark.enabled &&
      (access.watermark.status === 'PENDING' || access.watermark.status === 'PROCESSING'),
  );

  const shouldReduceMotion = Boolean(useReducedMotion());
  const backdropMotion = getModalBackdropMotionProps(shouldReduceMotion);
  const panelMotion = getModalPanelMotionProps(shouldReduceMotion);

  return (
    <motion.div
      initial={backdropMotion.initial}
      animate={backdropMotion.animate}
      transition={backdropMotion.transition}
      data-modal-backdrop
      className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/90 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onContextMenu={(e) => e.preventDefault()}
    >
      <motion.div
        initial={panelMotion.initial}
        animate={panelMotion.animate}
        transition={panelMotion.transition}
        data-modal-panel
        className="flex h-[90vh] w-full max-w-5xl will-change-transform flex-col overflow-hidden rounded-card border border-line-dark bg-[#0c0c0c] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-line-dark px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-copper-amber">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>{messages.library.protectedViewerLabel}</span>
            </div>
            <h2 className="truncate text-sm font-bold text-white sm:text-base">{title}</h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadSignedAccess()}
              aria-label={messages.common.retry}
              className="inline-flex h-9 w-9 items-center justify-center rounded-cta border border-line-dark text-white hover:border-gold-cta hover:text-gold-cta"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={messages.common.close}
              className="inline-flex h-9 w-9 items-center justify-center rounded-cta border border-line-dark text-white hover:border-copper-glow hover:text-copper-amber"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="relative flex-1 overflow-hidden bg-black">
          {loading ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <Loader2 className="h-9 w-9 animate-spin text-gold-cta" />
              <p className="text-sm text-white">{messages.library.preparingWatermarkedPdf}</p>
            </div>
          ) : error ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="w-full max-w-md">
                <ProblemAlert error={error} onRetry={() => void loadSignedAccess()} />
              </div>
            </div>
          ) : isWatermarkJobPending ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
              <Loader2 className="h-10 w-10 animate-spin text-copper-amber" />
              <h3 className="text-base font-bold text-white">
                {messages.library.watermarkJobPendingTitle}
              </h3>
              <p className="max-w-md text-xs leading-relaxed text-ink-secondary">
                {messages.library.watermarkJobPendingDesc}
              </p>
              {access?.watermark.jobId ? (
                <p dir="ltr" className="font-mono text-[11px] text-ink-muted">
                  JOB: {access.watermark.jobId}
                </p>
              ) : null}
              <button
                type="button"
                onClick={() => void loadSignedAccess()}
                className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{messages.library.checkWatermarkStatusButton}</span>
              </button>
            </div>
          ) : safeSignedUrl ? (
            <>
              {/* Intentionally omit `allow-scripts` to prevent sandbox escape alongside `allow-same-origin`; native browser PDF viewers render PDF streams without page scripts. */}
              <iframe
                title={title}
                src={`${safeSignedUrl}#toolbar=0&navpanes=0&scrollbar=1`}
                sandbox="allow-same-origin"
                referrerPolicy="no-referrer"
                className="h-full w-full border-0 bg-white"
              />
              {access?.watermark.enabled && access.watermark.text ? (
                <div
                  aria-hidden="true"
                  dir="ltr"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                >
                  <p className="rotate-[-24deg] select-none rounded bg-black/15 px-4 py-2 font-mono text-xs font-bold text-black/35 sm:text-sm">
                    {access.watermark.text}
                  </p>
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        {/* Protection Metadata Footer (zero direct download anchor) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-dark bg-[#090909] px-5 py-2.5 text-[11px] text-ink-muted">
          <span>
            {messages.library.noDownloadPolicy}
          </span>
          {access?.expiresAt ? (
            <span dir="ltr" className="font-mono">
              EXP: {new Date(access.expiresAt).toLocaleTimeString()}
            </span>
          ) : null}
        </div>
      </motion.div>
    </motion.div>
  );
}
