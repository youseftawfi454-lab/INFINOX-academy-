'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Award,
  Check,
  Copy,
  Download,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { PortalCardSkeleton, StatusBadge } from '@/portals/shared/PortalLayoutPrimitives';
import { EmptyState, ProblemAlert } from '@/components/ui/StateBlocks';
import { clientsApi } from '@/portals/clients/api';
import { useClientAuth } from '@/portals/clients/auth-context';
import type { ClientCertificateRecord } from '@/portals/clients/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { isSafeHttpUrl } from '@/lib/security/safe-text';

export default function ClientCertificatesPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const { user, refreshSession } = useClientAuth();

  const [certs, setCerts] = useState<ClientCertificateRecord[]>([]);
  const [privacyModeOverride, setPrivacyModeOverride] = useState<'FULL_NAME' | 'FIRST_NAME_INITIAL' | null>(null);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const privacyMode: 'FULL_NAME' | 'FIRST_NAME_INITIAL' =
    privacyModeOverride ?? user?.certificateDisplayMode ?? 'FULL_NAME';

  useEffect(() => {
    let active = true;
    clientsApi
      .listMyCertificates()
      .then((list) => {
        if (active) setCerts(Array.isArray(list) ? list : []);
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

  const handlePrivacyToggle = async (mode: 'FULL_NAME' | 'FIRST_NAME_INITIAL') => {
    setSavingPrivacy(true);
    setError(null);
    try {
      await clientsApi.updateCertificateDisplayMode(mode);
      setPrivacyModeOverride(mode);
      await refreshSession();
    } catch (err) {
      setError(err);
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleDownloadPdf = async (certId: string) => {
    setDownloadingId(certId);
    setError(null);
    try {
      const res = await clientsApi.getCertificateDownload(certId);
      if (!isSafeHttpUrl(res.signedUrl)) {
        throw new Error(isAr ? 'رابط تحميل الشهادة غير صالح.' : 'Invalid signed download URL.');
      }
      const anchor = document.createElement('a');
      anchor.href = res.signedUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      setError(err);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCopyVerifyLink = async (serialCode: string) => {
    const url = `${window.location.origin}/${locale}/verify/${encodeURIComponent(serialCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(serialCode);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-portal-ink flex items-center gap-2">
          <Award className="h-5 w-5 text-gold-cta" />
          <span>{isAr ? 'الشهادات المعتمدة والتحقق العام' : 'Certified Credentials'}</span>
        </h2>
        <p className="text-xs text-portal-secondary">
          {isAr
            ? 'حمّل شهاداتك بصيغة PDF أو شارك رابط التحقق العام مع أصحاب العمل أو الجهات المهتمة.'
            : 'Download your signed certificate PDFs or share your public QR verification URL.'}
        </p>
      </div>

      {/* Privacy Toggle Card */}
      <section className="rounded-card border border-portal-border bg-portal-card p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-portal-ink flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-gold-cta" />
            <span>{isAr ? 'خصوصية الاسم في صفحة التحقق العامة' : 'Public Verification Name Privacy'}</span>
          </h3>
          <p className="text-xs text-portal-secondary">
            {isAr
              ? 'اختر كيفية ظهور اسمك عند فتح رابط /verify/[code] للعامة.'
              : 'Choose how your name displays on the public /verify/[code] verification page.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={savingPrivacy}
            onClick={() => void handlePrivacyToggle('FULL_NAME')}
            className={`h-9 rounded-cta border px-3.5 text-xs font-bold transition-colors ${
              privacyMode === 'FULL_NAME'
                ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                : 'border-portal-border bg-portal-elevated text-portal-secondary hover:border-copper-core'
            }`}
          >
            {isAr ? 'الاسم الكامل (الافتراضي)' : 'FULL_NAME'}
          </button>
          <button
            type="button"
            disabled={savingPrivacy}
            onClick={() => void handlePrivacyToggle('FIRST_NAME_INITIAL')}
            className={`h-9 rounded-cta border px-3.5 text-xs font-bold transition-colors ${
              privacyMode === 'FIRST_NAME_INITIAL'
                ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                : 'border-portal-border bg-portal-elevated text-portal-secondary hover:border-copper-core'
            }`}
          >
            {isAr ? 'الاسم الأول + حرف العائلة' : 'FIRST_NAME_INITIAL'}
          </button>
        </div>
      </section>

      <ProblemAlert error={error} />

      {loading ? (
        <PortalCardSkeleton rows={2} />
      ) : certs.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا توجد شهادات مصدرة بعد' : 'No certificates issued yet'}
          description={
            isAr
              ? 'أكمل دروس أي دورة واجتز اختبارها النهائي بنجاح لتصدر شهادتك المعتمدة تلقائياً هنا.'
              : 'Complete a course and pass its final exam to receive your verified certificate here.'
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {certs.map((cert) => {
            const revoked = Boolean(cert.revokedAt) || cert.status === 'REVOKED';
            const title = isAr
              ? cert.course?.titleAr ?? cert.courseTitleAr ?? ''
              : cert.course?.titleEn ?? cert.courseTitleEn ?? '';

            return (
              <article
                key={cert.id}
                className="flex flex-col justify-between rounded-card border border-portal-border bg-portal-card p-5 space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span dir="ltr" className="font-mono text-xs font-bold text-gold-cta">
                      {cert.serialCode}
                    </span>
                    <StatusBadge status={revoked ? 'REVOKED' : 'VALID'} />
                  </div>
                  <h3 className="text-base font-bold text-portal-ink">{title}</h3>
                  <p dir="ltr" className="font-mono text-[11px] text-portal-muted">
                    {new Date(cert.issuedAt).toLocaleDateString(isAr ? 'ar-AE' : 'en-US')}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-portal-border pt-4">
                  <button
                    type="button"
                    disabled={revoked || downloadingId === cert.id}
                    onClick={() => void handleDownloadPdf(cert.id)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isAr ? 'تحميل / معاينة PDF' : 'Download PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyVerifyLink(cert.serialCode)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border bg-portal-elevated px-3.5 text-xs font-semibold text-portal-ink hover:border-gold-cta"
                  >
                    {copiedCode === cert.serialCode ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>{isAr ? 'تم النسخ' : 'Copied'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>{isAr ? 'نسخ رابط التحقق' : 'Copy Verify Link'}</span>
                      </>
                    )}
                  </button>

                  <Link
                    href={`/${locale}/verify/${encodeURIComponent(cert.serialCode)}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-copper-core/50 px-3 text-xs font-semibold text-portal-accentInk hover:border-gold-cta"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{isAr ? 'التحقق' : 'Verify'}</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
