'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  getModalBackdropMotionProps,
  getModalPanelMotionProps,
} from '@/components/dashboard/modal-motion';
import { ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';
import { administrationApi } from '@/portals/administration/api';
import { useAdminAuth } from '@/portals/administration/auth-context';
import type {
  AccountTierCode,
  AdminClientExtendedRecord,
  TradingAccountSubtype,
} from '@/portals/administration/types';
import {
  FilterBar,
  PortalCardSkeleton,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/portals/shared/PortalLayoutPrimitives';

export default function AdministrationClientsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();
  const { user } = useAdminAuth();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const backdropMotion = getModalBackdropMotionProps(shouldReduceMotion);
  const panelMotion = getModalPanelMotionProps(shouldReduceMotion);

  const canManageTier = user?.roleCode === 'SUPER_ADMIN' || user?.roleCode === 'ACADEMY_MANAGER';

  const [clients, setClients] = useState<AdminClientExtendedRecord[]>([]);
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'GUEST' | AccountTierCode | ''>('');
  const [typeFilter, setTypeFilter] = useState<TradingAccountSubtype | ''>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [overrideTarget, setOverrideTarget] = useState<{
    client: AdminClientExtendedRecord;
    tierCode: 'GUEST' | AccountTierCode;
  } | null>(null);
  const [overrideExpiresAt, setOverrideExpiresAt] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const fetchClients = useCallback(async () => {
    const res = await administrationApi.listClients({
      page,
      limit: 20,
      search: search || undefined,
      accountTierCode: tierFilter,
      fxboType: typeFilter,
    });
    return {
      items: res.items ?? [],
      totalPages: Math.max(1, res.meta?.totalPages ?? 1),
    };
  }, [page, search, tierFilter, typeFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchClients();
      setClients(res.items);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [fetchClients]);

  useEffect(() => {
    let active = true;
    fetchClients()
      .then((res) => {
        if (!active) return;
        setClients(res.items);
        setTotalPages(res.totalPages);
        setError(null);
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
  }, [fetchClients]);

  const handleSyncFxbo = async (clientId: string) => {
    setBusyId(clientId);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.syncFxboClient(clientId);
      setNotice(messages.admin.fxboSyncQueued);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleOverrideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideTarget || overrideReason.trim().length < 5) return;
    setBusyId(overrideTarget.client.id);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.overrideClientTier(overrideTarget.client.id, {
        tierCode: overrideTarget.tierCode,
        reason: overrideReason.trim(),
        expiresAt: overrideExpiresAt ? new Date(overrideExpiresAt).toISOString() : undefined,
      });
      setOverrideTarget(null);
      setOverrideReason('');
      setOverrideExpiresAt('');
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const columns: DataColumn<AdminClientExtendedRecord>[] = [
    {
      key: 'client',
      header: messages.admin.userCol,
      render: (row) => (
        <div className="space-y-0.5">
          <Link
            href={`/${locale}/administration/users/${row.id}`}
            className="font-bold text-portal-ink hover:text-gold-cta hover:underline"
          >
            {row.fullName}
          </Link>
          <p dir="ltr" className="ltr-code font-mono text-[11px] text-portal-accentInk">
            {row.academyId}
          </p>
          <StatusBadge status={row.status} />
        </div>
      ),
    },
    {
      key: 'fxbo',
      header: messages.admin.tradingTypeLabel,
      render: (row) =>
        row.fxboLink?.fxboClientId ? (
          <div className="space-y-1">
            <p dir="ltr" className="ltr-code font-mono text-xs font-semibold text-portal-ink">
              {row.fxboLink.fxboClientId}
            </p>
            <div className="flex flex-wrap gap-1">
              {row.fxboLink.tradingAccountType || row.fxboLink.accountType ? (
                <StatusBadge
                  status="ACTIVE"
                  label={row.fxboLink.tradingAccountType ?? row.fxboLink.accountType}
                />
              ) : null}
              {row.fxboLink.accountStatus || row.fxboLink.status ? (
                <StatusBadge status={row.fxboLink.accountStatus ?? row.fxboLink.status ?? 'PENDING'} />
              ) : null}
            </div>
          </div>
        ) : (
          <StatusBadge status="PENDING" label={messages.student.notLinkedLabel} />
        ),
    },
    {
      key: 'tier',
      header: messages.admin.tierNameCol,
      render: (row) => (
        <div className="space-y-1">
          {row.accountTier.code === 'GUEST' ? (
            <StatusBadge status="PENDING" label={messages.tiers.GUEST} />
          ) : (
            <TierBadge tier={row.accountTier.code} />
          )}
          {row.tierSource ? (
            <p dir="ltr" className="font-mono text-[10px] text-portal-muted">
              {row.tierSource}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'metrics',
      header: messages.instructor.navCourses,
      render: (row) => (
        <span dir="ltr" className="font-mono text-xs text-portal-secondary">
          {row._count ? `${row._count.enrollments}c / ${row._count.certificates}cert` : '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: messages.dashboard.actionsCol,
      render: (row) =>
        canManageTier ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={row.accountTier.code}
              onChange={(e) => {
                setOverrideReason('');
                setOverrideExpiresAt('');
                setOverrideTarget({
                  client: row,
                  tierCode: e.target.value as 'GUEST' | AccountTierCode,
                });
              }}
              dir="ltr"
              aria-label={messages.admin.tierOverrideTitle}
              className="h-8 rounded border border-portal-border bg-portal-input px-2 font-mono text-[10px] text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="GUEST">GUEST</option>
              <option value="ACADEMY_FREE">ACADEMY_FREE</option>
              <option value="DEMO_TRADER">DEMO_TRADER</option>
              <option value="LIVE_CLIENT">LIVE_CLIENT</option>
              <option value="VIP_CLIENT">VIP_CLIENT</option>
            </select>
            <button
              type="button"
              disabled={busyId === row.id}
              onClick={() => void handleSyncFxbo(row.id)}
              className="inline-flex h-8 items-center gap-1 rounded border border-gold-cta/60 px-2.5 text-[10px] font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${busyId === row.id ? 'animate-spin' : ''}`} />
              <span>FXBO</span>
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1 text-[10px] text-portal-muted">
            <SlidersHorizontal className="h-3 w-3" />
            <span>{messages.admin.readOnlySupport}</span>
          </span>
        ),
    },
  ];

  return (
    <AdminGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT']}>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-portal-ink">{messages.admin.navClients}</h2>
          <p className="text-xs text-portal-secondary">{messages.admin.clientsSubtitle}</p>
        </div>

        <FilterBar
          searchValue={search}
          onSearchChange={(val) => {
            setPage(1);
            setSearch(val);
          }}
          searchPlaceholder={messages.dashboard.searchPlaceholder}
        >
          <select
            value={tierFilter}
            onChange={(e) => {
              setPage(1);
              setTierFilter(e.target.value as 'GUEST' | AccountTierCode | '');
            }}
            dir="ltr"
            className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="">ALL TIERS</option>
            <option value="GUEST">GUEST</option>
            <option value="ACADEMY_FREE">ACADEMY_FREE</option>
            <option value="DEMO_TRADER">DEMO_TRADER</option>
            <option value="LIVE_CLIENT">LIVE_CLIENT</option>
            <option value="VIP_CLIENT">VIP_CLIENT</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => {
              setPage(1);
              setTypeFilter(e.target.value as TradingAccountSubtype | '');
            }}
            dir="ltr"
            className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="">ALL FXBO TYPES</option>
            <option value="DEMO">DEMO</option>
            <option value="STP">STP</option>
            <option value="ECN">ECN</option>
            <option value="PAMM">PAMM</option>
            <option value="SWAP_FREE">SWAP_FREE</option>
          </select>
        </FilterBar>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        ) : null}

        {loading && clients.length === 0 ? (
          <PortalCardSkeleton rows={5} />
        ) : (
          <>
            <ResponsiveDataTable
              rows={clients}
              columns={columns}
              isUpdating={loading}
              emptyTitle={messages.admin.emptyClientsTitle}
              emptyDescription={messages.admin.emptyClientsDesc}
            />

            {totalPages > 1 ? (
              <div className="flex items-center justify-between pt-2 text-xs text-portal-secondary">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-9 items-center rounded-cta border border-portal-border bg-portal-card px-4 font-semibold hover:border-gold-cta disabled:opacity-40"
                >
                  {messages.common.previous}
                </button>
                <span dir="ltr" className="font-mono">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex h-9 items-center rounded-cta border border-portal-border bg-portal-card px-4 font-semibold hover:border-gold-cta disabled:opacity-40"
                >
                  {messages.common.next}
                </button>
              </div>
            ) : null}
          </>
        )}

        <AnimatePresence>
          {overrideTarget ? (
            <motion.div
              key={`${overrideTarget.client.id}-${overrideTarget.tierCode}`}
              initial={backdropMotion.initial}
              animate={backdropMotion.animate}
              exit={backdropMotion.exit}
              transition={backdropMotion.transition}
              data-modal-backdrop
              className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
            >
              <motion.form
                initial={panelMotion.initial}
                animate={panelMotion.animate}
                exit={panelMotion.exit}
                transition={panelMotion.transition}
                data-modal-panel
                onSubmit={(e) => void handleOverrideSubmit(e)}
                className="w-full max-w-md will-change-transform rounded-card border border-portal-border bg-portal-card p-6 shadow-2xl space-y-4"
              >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-portal-ink">{messages.admin.tierOverrideTitle}</h3>
                <button
                  type="button"
                  onClick={() => setOverrideTarget(null)}
                  aria-label={messages.common.close}
                  className="text-portal-muted hover:text-portal-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p dir="ltr" className="font-mono text-xs text-portal-accentInk">
                {overrideTarget.client.academyId} ({overrideTarget.client.fullName}):{' '}
                {overrideTarget.client.accountTier.code} → {overrideTarget.tierCode}
              </p>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-portal-secondary">
                  Expiry (optional)
                </label>
                <input
                  type="datetime-local"
                  dir="ltr"
                  value={overrideExpiresAt}
                  onChange={(e) => setOverrideExpiresAt(e.target.value)}
                  className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-portal-secondary">
                  {messages.dashboard.auditReasonLabel}
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  maxLength={500}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder={messages.dashboard.auditReasonPlaceholder}
                  className="w-full resize-none rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOverrideTarget(null)}
                  className="h-10 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-secondary"
                >
                  {messages.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={busyId === overrideTarget.client.id || overrideReason.trim().length < 5}
                  className="h-10 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
                >
                  {messages.dashboard.confirmAction}
                </button>
              </div>
              </motion.form>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </AdminGuard>
  );
}
