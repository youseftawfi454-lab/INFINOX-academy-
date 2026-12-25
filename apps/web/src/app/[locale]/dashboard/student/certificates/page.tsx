'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Check, Copy, Download, ExternalLink, Loader2 } from 'lucide-react';
import { StatusBadge } from '@/components/dashboard/DashboardKit';
import { EmptyState, ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { studentDashboardApi } from '@/lib/api/dashboard-services';
import type { StudentCertificateRecord } from '@/lib/api/dashboard-types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function StudentCertificatesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();
  const { user, refreshUser } = useAuth();

  const [certs, setCerts] = useState<StudentCertificateRecord[]>([]);
  const [displayMode, setDisplayMode] = useState<'FULL_NAME' | 'FIRST_NAME_INITIAL'>(
    user?.certificateDisplayMode ?? 'FULL_NAME',
  );
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await studentDashboardApi.listMyCertificates();
      setCerts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleTogglePrivacy = async (next: 'FULL_NAME' | 'FIRST_NAME_INITIAL') => {
    setSavingPrivacy(true);
    setError(null);
    try {
      await studentDashboardApi.updateProfile({ certificateDisplayMode: next });
      setDisplayMode(next);
      await refreshUser();
    } catch (err) {
      setError(err);
    } finally {
      setSavingPrivacy(false);
    }
  };

  const handleDownload = async (certId: string) => {
    setDownloadingId(certId);
    setError(null);
    try {
      const { signedUrl } = await studentDashboardApi.getCertificateDownloadUrl(certId);
      if (signedUrl.startsWith('https://') || signedUrl.startsWith('http://')) {
        window.open(signedUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(err);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCopyVerify = async (serialCode: string) => {
    const url = `${window.location.origin}/${locale}/verify/${encodeURIComponent(serialCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(serialCode);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      setCopiedCode(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-card border border-line-dark bg-[#121212] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.student.navCertificates}</h2>
          <p className="text-xs text-ink-secondary">{messages.student.certificatesPrivacyLabel}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['FULL_NAME', 'FIRST_NAME_INITIAL'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              disabled={savingPrivacy}
              onClick={() => void handleTogglePrivacy(mode)}
              className={`inline-flex h-9 items-center rounded-cta border px-3 text-xs font-semibold transition-colors ${
                displayMode === mode
                  ? 'border-gold-cta bg-gold-cta/15 text-gold-cta'
                  : 'border-line-dark text-ink-secondary hover:text-white'
              }`}
            >
              {mode === 'FULL_NAME'
                ? messages.student.displayModeFull
                : messages.student.displayModeInitial}
            </button>
          ))}
        </div>
      </div>

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}

      {loading ? (
        <ListSkeleton rows={3} />
      ) : certs.length === 0 ? (
        <EmptyState
          title={messages.student.emptyCertsTitle}
          description={messages.student.emptyCertsDesc}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {certs.map((cert) => {
            const revoked = Boolean(cert.revokedAt) || cert.status === 'REVOKED';
            const courseTitle =
              locale === 'ar'
                ? cert.course?.titleAr ?? cert.courseTitleAr ?? ''
                : cert.course?.titleEn ?? cert.courseTitleEn ?? '';

            return (
              <div
                key={cert.id}
                className="flex flex-col justify-between rounded-card border border-line-dark bg-[#121212] p-5 space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-gold-cta/50 bg-gold-cta/10 text-gold-cta">
                      <Award className="h-5 w-5" />
                    </span>
                    <StatusBadge status={revoked ? 'REVOKED' : 'VALID'} />
                  </div>
                  <h3 className="text-sm font-bold text-white">{courseTitle}</h3>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
                    <span dir="ltr" className="font-mono text-gold-cta">
                      {cert.serialCode}
                    </span>
                    <span dir="ltr" className="font-mono text-[11px] text-ink-muted">
                      {new Date(cert.issuedAt).toLocaleDateString(locale === 'ar' ? 'ar-AE' : 'en-US')}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-line-dark pt-3">
                  <button
                    type="button"
                    disabled={revoked || downloadingId === cert.id}
                    onClick={() => void handleDownload(cert.id)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-3 text-xs font-bold text-ink-onGold disabled:opacity-40"
                  >
                    {downloadingId === cert.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>{messages.student.downloadPdf}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyVerify(cert.serialCode)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-line-dark px-3 text-xs font-semibold text-white hover:border-gold-cta"
                  >
                    {copiedCode === cert.serialCode ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{messages.student.copyVerifyLink}</span>
                  </button>
                  <Link
                    href={`/${locale}/verify/${encodeURIComponent(cert.serialCode)}`}
                    className="inline-flex h-9 items-center gap-1 rounded-cta border border-line-dark px-3 text-xs text-ink-secondary hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
