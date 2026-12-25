'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, ShieldCheck, Wallet } from 'lucide-react';
import { ResponsiveDataTable, StatusBadge, type DataColumn } from '@/components/dashboard/DashboardKit';
import { CardGridSkeleton, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { adminDashboardApi } from '@/lib/api/dashboard-services';
import type { AccountTierRecord } from '@/lib/api/dashboard-types';
import { fxboApi } from '@/lib/api/services';
import type { FxboStatusResponse } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function StudentTradingAccountPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [status, setStatus] = useState<FxboStatusResponse | null>(null);
  const [tiers, setTiers] = useState<AccountTierRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [openingType, setOpeningType] = useState<'DEMO' | 'LIVE' | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statusRes, tiersRes] = await Promise.all([
        fxboApi.myStatus(),
        adminDashboardApi.listAccountTiers().catch(() => [] as AccountTierRecord[]),
      ]);
      setStatus(statusRes);
      setTiers(Array.isArray(tiersRes) ? tiersRes : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleOpenAccount = async (accountType: 'DEMO' | 'LIVE') => {
    setOpeningType(accountType);
    setActionNotice(null);
    setError(null);
    try {
      const res = await fxboApi.openTradingAccount({
        accountType,
        preferredPlatform: 'MT5',
        locale,
      });
      if (res.redirectUrl && (res.redirectUrl.startsWith('https://') || res.redirectUrl.startsWith('http://'))) {
        window.open(res.redirectUrl, '_blank', 'noopener,noreferrer');
      } else {
        setActionNotice(res.referenceId ? `${messages.student.requestSubmitted}: ${res.referenceId}` : messages.student.requestSubmitted);
      }
    } catch (err) {
      setError(err);
    } finally {
      setOpeningType(null);
    }
  };

  const columns: DataColumn<AccountTierRecord>[] = [
    {
      key: 'name',
      header: messages.admin.tierNameCol,
      render: (row) => (
        <span className="font-bold text-white">{locale === 'ar' ? row.nameAr : row.nameEn}</span>
      ),
    },
    {
      key: 'level',
      header: messages.admin.tierMaxLevelCol,
      render: (row) => (
        <span dir="ltr" className="font-mono text-gold-cta">
          0{row.entitlement?.maxCourseLevelOrder ?? 1}
        </span>
      ),
    },
    {
      key: 'live',
      header: messages.admin.tierLiveLimitCol,
      render: (row) => (
        <span dir="ltr" className="font-mono">
          {row.entitlement?.monthlyLiveSessionsLimit === null
            ? '∞'
            : (row.entitlement?.monthlyLiveSessionsLimit ?? 0)}
        </span>
      ),
    },
    {
      key: 'devices',
      header: messages.admin.tierDevicesCol,
      render: (row) => (
        <span dir="ltr" className="font-mono">
          {row.entitlement?.maxConcurrentVideoDevices ?? 1}
        </span>
      ),
    },
    {
      key: 'cert',
      header: messages.admin.tierCertCol,
      render: (row) =>
        row.entitlement?.certificateEligible ? (
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
        ) : (
          <span className="text-ink-muted">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">{messages.student.navTradingAccount}</h2>
        <p className="text-xs text-ink-secondary">{messages.student.tradingAccountSubtitle}</p>
      </div>

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}

      {actionNotice ? (
        <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-4 text-xs text-emerald-300">
          {actionNotice}
        </div>
      ) : null}

      {loading ? (
        <CardGridSkeleton count={2} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-card border border-line-dark bg-[#121212] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">{messages.student.fxboCardTitle}</h3>
                <Wallet className="h-5 w-5 text-gold-cta" />
              </div>
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-ink-secondary">{messages.student.linkStatusLabel}</span>
                  <StatusBadge
                    status={status?.linked ? 'ACTIVE' : 'PENDING'}
                    label={status?.linked ? messages.student.linkedLabel : messages.student.notLinkedLabel}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-secondary">{messages.student.currentTierLabel}</span>
                  {status ? <TierBadge tier={status.accountTierCode} /> : null}
                </div>
                {status?.fxboClientId ? (
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">{messages.student.fxboIdLabel}</span>
                    <span dir="ltr" className="font-mono font-bold text-white">
                      {status.fxboClientId}
                    </span>
                  </div>
                ) : null}
                {status?.lastSyncedAt ? (
                  <div className="flex items-center justify-between">
                    <span className="text-ink-secondary">{messages.student.lastSyncLabel}</span>
                    <span dir="ltr" className="font-mono text-ink-muted">
                      {new Date(status.lastSyncedAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US')}
                    </span>
                  </div>
                ) : null}
              </div>
            </section>

            <section className="rounded-card border border-copper-core/50 bg-gradient-to-br from-[#190c04] to-[#121212] p-6 space-y-4">
              <div className="flex items-center gap-2 text-gold-cta">
                <ShieldCheck className="h-5 w-5" />
                <h3 className="text-sm font-bold text-white">{messages.student.upgradeTitle}</h3>
              </div>
              <p className="text-xs leading-relaxed text-ink-secondary">
                {messages.student.fxboSecurityNotice}
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={openingType !== null}
                  onClick={() => void handleOpenAccount('DEMO')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-cta border border-gold-cta/60 px-4 text-xs font-bold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold disabled:opacity-50"
                >
                  {openingType === 'DEMO' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5" />}
                  <span>{messages.student.openDemoCta}</span>
                </button>
                <button
                  type="button"
                  disabled={openingType !== null}
                  onClick={() => void handleOpenAccount('LIVE')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                >
                  {openingType === 'LIVE' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ExternalLink className="h-3.5 w-3.5" />}
                  <span>{messages.student.openLiveCta}</span>
                </button>
              </div>
            </section>
          </div>

          <section className="space-y-3">
            <h3 className="text-sm font-bold text-white">{messages.student.tierMatrixTitle}</h3>
            <ResponsiveDataTable
              rows={tiers}
              columns={columns}
              emptyTitle={messages.admin.emptyTiersTitle}
              emptyDescription={messages.admin.emptyTiersDesc}
            />
          </section>
        </>
      )}
    </div>
  );
}
