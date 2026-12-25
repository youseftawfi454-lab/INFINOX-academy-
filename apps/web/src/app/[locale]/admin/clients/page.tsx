'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { RefreshCw, SlidersHorizontal } from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import {
  ConfirmActionModal,
  FilterBar,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { adminDashboardApi } from '@/lib/api/dashboard-services';
import type { ClientRecord } from '@/lib/api/dashboard-types';
import type { AccountTierCode } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminClientsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();
  const { user } = useAuth();

  const canManageTier = user?.roleCode === 'SUPER_ADMIN' || user?.roleCode === 'ACADEMY_MANAGER';

  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<AccountTierCode | ''>('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [overrideTarget, setOverrideTarget] = useState<{
    client: ClientRecord;
    tierCode: AccountTierCode;
  } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminDashboardApi.listClients({
        page: 1,
        limit: 30,
        search: search || undefined,
        accountTierCode: tierFilter,
      });
      setClients(res.items ?? []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search, tierFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSyncFxbo = async (clientId: string) => {
    setBusyId(clientId);
    setError(null);
    setNotice(null);
    try {
      await adminDashboardApi.syncFxboClient(clientId);
      setNotice(messages.admin.fxboSyncQueued);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleOverride = async (reason: string) => {
    if (!overrideTarget) return;
    setBusyId(overrideTarget.client.id);
    setError(null);
    try {
      await adminDashboardApi.overrideClientTier(overrideTarget.client.id, {
        accountTierCode: overrideTarget.tierCode,
        reason,
        lockManualOverride: true,
      });
      setOverrideTarget(null);
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const columns: DataColumn<ClientRecord>[] = [
    {
      key: 'client',
      header: messages.admin.userCol,
      render: (row) => (
        <div>
          <p className="font-bold text-white">{row.fullName}</p>
          <p dir="ltr" className="font-mono text-[10px] text-ink-muted">
            {row.email}
          </p>
        </div>
      ),
    },
    {
      key: 'fxbo',
      header: 'FXBO ID',
      render: (row) =>
        row.fxboClientId ? (
          <span dir="ltr" className="font-mono text-xs text-white">
            {row.fxboClientId}
          </span>
        ) : (
          <StatusBadge status="PENDING" label={messages.student.notLinkedLabel} />
        ),
    },
    {
      key: 'tier',
      header: messages.admin.tierNameCol,
      render: (row) => <TierBadge tier={row.accountTier.code} />,
    },
    {
      key: 'actions',
      header: messages.dashboard.actionsCol,
      render: (row) =>
        canManageTier ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={row.accountTier.code}
              onChange={(e) =>
                setOverrideTarget({
                  client: row,
                  tierCode: e.target.value as AccountTierCode,
                })
              }
              dir="ltr"
              className="h-8 rounded border border-line-dark bg-black px-2 font-mono text-[10px] text-white"
            >
              <option value="ACADEMY_FREE">ACADEMY_FREE</option>
              <option value="DEMO_TRADER">DEMO_TRADER</option>
              <option value="LIVE_CLIENT">LIVE_CLIENT</option>
              <option value="VIP_CLIENT">VIP_CLIENT</option>
            </select>
            <button
              type="button"
              disabled={busyId === row.id}
              onClick={() => void handleSyncFxbo(row.id)}
              className="inline-flex h-8 items-center gap-1 rounded border border-gold-cta/60 px-2.5 text-[10px] font-semibold text-gold-cta disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${busyId === row.id ? 'animate-spin' : ''}`} />
              <span>FXBO</span>
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1 text-[10px] text-ink-muted">
            <SlidersHorizontal className="h-3 w-3" />
            <span>{messages.admin.readOnlySupport}</span>
          </span>
        ),
    },
  ];

  return (
    <DashboardRoleGuard
      locale={locale}
      allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT']}
      enforceAdminMfa
    >
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.admin.navClients}</h2>
          <p className="text-xs text-ink-secondary">{messages.admin.clientsSubtitle}</p>
        </div>

        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder={messages.dashboard.searchPlaceholder}
        >
          <select
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as AccountTierCode | '')}
            dir="ltr"
            className="h-10 rounded-cta border border-line-dark bg-black px-3 font-mono text-xs text-white"
          >
            <option value="">ALL TIERS</option>
            <option value="ACADEMY_FREE">ACADEMY_FREE</option>
            <option value="DEMO_TRADER">DEMO_TRADER</option>
            <option value="LIVE_CLIENT">LIVE_CLIENT</option>
            <option value="VIP_CLIENT">VIP_CLIENT</option>
          </select>
        </FilterBar>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
            {notice}
          </div>
        ) : null}

        {loading ? (
          <ListSkeleton rows={6} />
        ) : (
          <ResponsiveDataTable
            rows={clients}
            columns={columns}
            emptyTitle={messages.admin.emptyClientsTitle}
            emptyDescription={messages.admin.emptyClientsDesc}
          />
        )}

        <ConfirmActionModal
          open={Boolean(overrideTarget)}
          title={messages.admin.tierOverrideTitle}
          description={overrideTarget ? `${overrideTarget.client.email} → ${overrideTarget.tierCode}` : ''}
          confirmLabel={messages.dashboard.confirmAction}
          requireReason
          busy={Boolean(overrideTarget && busyId === overrideTarget.client.id)}
          danger={false}
          onCancel={() => setOverrideTarget(null)}
          onConfirm={(reason) => void handleOverride(reason)}
        />
      </div>
    </DashboardRoleGuard>
  );
}
