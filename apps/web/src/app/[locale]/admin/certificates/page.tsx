'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { Award, ExternalLink, Loader2, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import { ConfirmActionModal, StatusBadge } from '@/components/dashboard/DashboardKit';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { adminDashboardApi } from '@/lib/api/dashboard-services';
import { certificatesApi } from '@/lib/api/services';
import type { CertificateVerifyResponse } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminCertificatesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();
  const { user } = useAuth();
  const canMutate = user?.roleCode === 'SUPER_ADMIN' || user?.roleCode === 'ACADEMY_MANAGER';

  const [serialCode, setSerialCode] = useState('');
  const [certIdInput, setCertIdInput] = useState('');
  const [result, setResult] = useState<CertificateVerifyResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'revoke' | 'reissue' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialCode.trim()) return;
    setSearching(true);
    setError(null);
    setNotice(null);
    try {
      const res = await certificatesApi.verifyPublic(serialCode.trim());
      setResult(res);
    } catch (err) {
      setResult(null);
      setError(err);
    } finally {
      setSearching(false);
    }
  };

  const handleConfirmAction = async (reason: string) => {
    const targetId = certIdInput.trim();
    if (!targetId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (confirmMode === 'revoke') {
        await adminDashboardApi.revokeCertificate(targetId, reason);
      } else if (confirmMode === 'reissue') {
        await adminDashboardApi.reissueCertificate(targetId);
      }
      setConfirmMode(null);
      setNotice(messages.dashboard.savedSuccess);
      if (result) {
        const refreshed = await certificatesApi.verifyPublic(result.serialCode).catch(() => null);
        if (refreshed) setResult(refreshed);
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardRoleGuard
      locale={locale}
      allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT']}
      enforceAdminMfa
    >
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.admin.navCertificates}</h2>
          <p className="text-xs text-ink-secondary">{messages.admin.certificatesSubtitle}</p>
        </div>

        <form
          onSubmit={handleLookup}
          className="flex flex-col gap-3 rounded-card border border-line-dark bg-[#121212] p-4 sm:flex-row"
        >
          <input
            type="text"
            dir="ltr"
            required
            value={serialCode}
            onChange={(e) => setSerialCode(e.target.value)}
            placeholder="INF-2026-XXXXXX"
            className="h-10 flex-1 rounded-cta border border-line-dark bg-black px-3 font-mono text-xs text-white focus:border-gold-cta focus:outline-none"
          />
          <button
            type="submit"
            disabled={searching}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            <span>{messages.admin.lookupCertBtn}</span>
          </button>
        </form>

        {error ? <ProblemAlert error={error} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
            {notice}
          </div>
        ) : null}

        {result ? (
          <section className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Award className="h-6 w-6 text-gold-cta" />
                <div>
                  <p dir="ltr" className="font-mono text-sm font-bold text-gold-cta">
                    {result.serialCode}
                  </p>
                  <p className="text-xs text-ink-secondary">{result.holderName}</p>
                </div>
              </div>
              <StatusBadge status={result.status} />
            </div>

            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg border border-line-dark bg-[#0d0d0d] p-3">
                <p className="text-ink-muted">{messages.instructor.courseTitleCol}</p>
                <p className="mt-1 font-semibold text-white">
                  {locale === 'ar' ? result.courseTitleAr : result.courseTitleEn}
                </p>
              </div>
              <div className="rounded-lg border border-line-dark bg-[#0d0d0d] p-3">
                <p className="text-ink-muted">{messages.admin.timestampCol}</p>
                <p dir="ltr" className="mt-1 font-mono text-white">
                  {new Date(result.issuedAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US')}
                </p>
              </div>
            </div>

            <Link
              href={`/${locale}/verify/${encodeURIComponent(result.serialCode)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-line-dark px-3 text-xs font-semibold text-white hover:border-gold-cta"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{messages.admin.openVerifyPage}</span>
            </Link>
          </section>
        ) : null}

        {canMutate ? (
          <section className="rounded-card border border-copper-core/50 bg-[#121212] p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">{messages.admin.certModerationTitle}</h3>
            <p className="text-xs text-ink-secondary">{messages.admin.certModerationDesc}</p>
            <input
              type="text"
              dir="ltr"
              value={certIdInput}
              onChange={(e) => setCertIdInput(e.target.value)}
              placeholder="Certificate UUID"
              className="h-10 w-full max-w-md rounded-cta border border-line-dark bg-black px-3 font-mono text-xs text-white"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!certIdInput.trim()}
                onClick={() => setConfirmMode('revoke')}
                className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-copper-core px-4 text-xs font-bold text-white disabled:opacity-40"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>{messages.admin.revokeCertBtn}</span>
              </button>
              <button
                type="button"
                disabled={!certIdInput.trim()}
                onClick={() => setConfirmMode('reissue')}
                className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-gold-cta/60 px-4 text-xs font-bold text-gold-cta disabled:opacity-40"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{messages.admin.reissueCertBtn}</span>
              </button>
            </div>
          </section>
        ) : null}

        <ConfirmActionModal
          open={Boolean(confirmMode)}
          title={confirmMode === 'revoke' ? messages.admin.revokeCertBtn : messages.admin.reissueCertBtn}
          description={certIdInput}
          confirmLabel={messages.dashboard.confirmAction}
          requireReason={confirmMode === 'revoke'}
          busy={busy}
          danger={confirmMode === 'revoke'}
          onCancel={() => setConfirmMode(null)}
          onConfirm={(reason) => void handleConfirmAction(reason)}
        />
      </div>
    </DashboardRoleGuard>
  );
}
