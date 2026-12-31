'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  FileCheck2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  getModalBackdropMotionProps,
  getModalPanelMotionProps,
} from '@/components/dashboard/modal-motion';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';
import { administrationApi } from '@/portals/administration/api';
import { useAdminAuth } from '@/portals/administration/auth-context';
import type { AdminKycRecord, KycStatusCode } from '@/portals/administration/types';
import {
  ConfirmActionModal,
  FilterBar,
  PortalCardSkeleton,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/portals/shared/PortalLayoutPrimitives';

export default function AdministrationKycPage({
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

  const canReviewKyc = user?.roleCode === 'SUPER_ADMIN' || user?.roleCode === 'ACADEMY_MANAGER';

  const [records, setRecords] = useState<AdminKycRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<KycStatusCode | ''>('');
  const [lockFilter, setLockFilter] = useState<'ALL' | 'LOCKED' | 'UNLOCKED'>('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const [lockOrEligModal, setLockOrEligModal] = useState<{
    kind: 'lock' | 'eligibility';
    record: AdminKycRecord;
    nextValue: boolean;
  } | null>(null);

  const [reviewModal, setReviewModal] = useState<AdminKycRecord | null>(null);
  const [reviewStatus, setReviewStatus] = useState<KycStatusCode>('VERIFIED');
  const [rejectReason, setRejectReason] = useState('');
  const [requireAdvanced, setRequireAdvanced] = useState(false);
  const [auditReason, setAuditReason] = useState('');

  const fetchKyc = useCallback(async () => {
    const res = await administrationApi.listKycRecords({
      page,
      limit: 20,
      status: statusFilter,
      manualEditLocked: lockFilter === 'ALL' ? undefined : lockFilter === 'LOCKED',
      search: search || undefined,
    });
    return {
      items: res.items ?? [],
      totalPages: Math.max(1, res.meta?.totalPages ?? 1),
    };
  }, [lockFilter, page, search, statusFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchKyc();
      setRecords(res.items);
      setTotalPages(res.totalPages);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [fetchKyc]);

  useEffect(() => {
    let active = true;
    fetchKyc()
      .then((res) => {
        if (!active) return;
        setRecords(res.items);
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
  }, [fetchKyc]);

  const handleSyncFxbo = async (userId: string) => {
    setBusyId(userId);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.syncKycWithFxbo(userId);
      setNotice(messages.admin.fxboSyncQueued);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmToggle = async (reason: string) => {
    if (!lockOrEligModal) return;
    setBusyId(lockOrEligModal.record.userId);
    setError(null);
    setNotice(null);
    try {
      if (lockOrEligModal.kind === 'lock') {
        await administrationApi.toggleKycLock(
          lockOrEligModal.record.userId,
          lockOrEligModal.nextValue,
          reason,
        );
      } else {
        await administrationApi.updateKycEligibility(
          lockOrEligModal.record.userId,
          lockOrEligModal.nextValue,
          reason,
        );
      }
      setLockOrEligModal(null);
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal || auditReason.trim().length < 5) return;
    setBusyId(reviewModal.userId);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.reviewKycRecord(reviewModal.userId, {
        status: reviewStatus,
        sanitizedRejectReason:
          reviewStatus === 'REJECTED' ? rejectReason.trim() || null : null,
        requireVerifiedForAdvanced: requireAdvanced,
        reason: auditReason.trim(),
      });
      setReviewModal(null);
      setAuditReason('');
      setRejectReason('');
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const openReview = (record: AdminKycRecord) => {
    setReviewStatus(record.status);
    setRejectReason(record.sanitizedRejectReason ?? '');
    setRequireAdvanced(record.requireVerifiedForAdvanced);
    setAuditReason('');
    setReviewModal(record);
  };

  const columns: DataColumn<AdminKycRecord>[] = [
    {
      key: 'user',
      header: messages.admin.userCol,
      render: (row) => (
        <div className="space-y-0.5">
          <Link
            href={`/${locale}/administration/users/${row.userId}`}
            className="font-bold text-portal-ink hover:text-gold-cta hover:underline"
          >
            {row.user?.fullName ?? row.userId}
          </Link>
          <p dir="ltr" className="ltr-code font-mono text-[10px] text-portal-accentInk">
            {row.user?.academyId ?? row.userId}
          </p>
          {row.user?.accountTier?.code ? (
            <span dir="ltr" className="font-mono text-[10px] text-portal-muted">
              {row.user.accountTier.code}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'status',
      header: messages.admin.kycStatusLabel,
      render: (row) => (
        <div className="space-y-1">
          <StatusBadge
            status={
              row.status === 'VERIFIED'
                ? 'VERIFIED'
                : row.status === 'PENDING'
                  ? 'PENDING'
                  : row.status === 'REJECTED' || row.status === 'EXPIRED'
                    ? 'REJECTED'
                    : 'DRAFT'
            }
            label={row.status}
          />
          {row.externalKycRef ? (
            <p dir="ltr" className="ltr-code font-mono text-[10px] text-portal-muted">
              {row.providerName ?? row.provider ?? 'FXBACKOFFICE'} • {row.externalKycRef}
            </p>
          ) : null}
          {row.sanitizedRejectReason ? (
            <p className="max-w-xs text-[11px] text-portal-accentInk">{row.sanitizedRejectReason}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'safeguards',
      header: messages.admin.manualLockLabel,
      render: (row) => (
        <div className="flex flex-col gap-1.5 items-start">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-portal-secondary">
            {row.manualEditLocked ? (
              <Lock className="h-3 w-3 text-emerald-500" />
            ) : (
              <Unlock className="h-3 w-3 text-gold-cta" />
            )}
            <span>{row.manualEditLocked ? 'FXBO LOCKED' : 'MANUAL UNLOCKED'}</span>
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-portal-muted">
            <ShieldCheck className="h-3 w-3 text-gold-cta" />
            <span>
              {row.requireVerifiedForAdvanced ? 'ADV GATE: ON' : 'ADV GATE: OFF'}
            </span>
          </span>
        </div>
      ),
    },
    {
      key: 'actions',
      header: messages.dashboard.actionsCol,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busyId === row.userId}
            onClick={() => void handleSyncFxbo(row.userId)}
            className="inline-flex h-7 items-center gap-1 rounded border border-gold-cta/60 px-2 text-[10px] font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold disabled:opacity-40"
          >
            <RefreshCw className={`h-3 w-3 ${busyId === row.userId ? 'animate-spin' : ''}`} />
            <span>FXBO</span>
          </button>

          {canReviewKyc ? (
            <>
              <button
                type="button"
                disabled={busyId === row.userId}
                onClick={() =>
                  setLockOrEligModal({
                    kind: 'lock',
                    record: row,
                    nextValue: !row.manualEditLocked,
                  })
                }
                className="inline-flex h-7 items-center gap-1 rounded border border-portal-border px-2 text-[10px] font-semibold text-portal-secondary hover:border-copper-glow hover:text-portal-ink"
              >
                {row.manualEditLocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                <span>{row.manualEditLocked ? 'Unlock' : 'Lock'}</span>
              </button>

              <button
                type="button"
                disabled={busyId === row.userId}
                onClick={() =>
                  setLockOrEligModal({
                    kind: 'eligibility',
                    record: row,
                    nextValue: !row.requireVerifiedForAdvanced,
                  })
                }
                className="inline-flex h-7 items-center gap-1 rounded border border-portal-border px-2 text-[10px] font-semibold text-portal-secondary hover:border-gold-cta hover:text-portal-ink"
              >
                <ShieldCheck className="h-3 w-3" />
                <span>{row.requireVerifiedForAdvanced ? 'Relax Adv' : 'Require Adv'}</span>
              </button>

              <button
                type="button"
                disabled={busyId === row.userId || row.manualEditLocked}
                title={
                  row.manualEditLocked
                    ? 'Unlock manualEditLocked before manual review'
                    : messages.portalFeatures.kycReviewReason
                }
                onClick={() => openReview(row)}
                className="inline-flex h-7 items-center gap-1 rounded bg-gold-cta px-2.5 text-[10px] font-bold text-ink-onGold disabled:opacity-40"
              >
                <FileCheck2 className="h-3 w-3" />
                <span>{messages.portalFeatures.kycApproveBtn}</span>
              </button>
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <AdminGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT']}>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-portal-ink">{messages.portalFeatures.kycTitle}</h2>
          <p className="text-xs text-portal-secondary">{messages.portalFeatures.kycSubtitle}</p>
        </div>

        <div className="flex items-start gap-2.5 rounded-card border border-copper-core/40 bg-portal-accentSurface p-3.5 text-xs text-portal-ink">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold-cta" />
          <span>{messages.student.fxboSecurityNotice}</span>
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
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value as KycStatusCode | '');
            }}
            dir="ltr"
            className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="">ALL KYC STATUS</option>
            <option value="NOT_STARTED">NOT_STARTED</option>
            <option value="PENDING">PENDING</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="EXPIRED">EXPIRED</option>
          </select>

          <select
            value={lockFilter}
            onChange={(e) => {
              setPage(1);
              setLockFilter(e.target.value as 'ALL' | 'LOCKED' | 'UNLOCKED');
            }}
            dir="ltr"
            className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="ALL">ALL LOCK STATES</option>
            <option value="LOCKED">FXBO SYNC LOCKED</option>
            <option value="UNLOCKED">MANUAL UNLOCKED</option>
          </select>
        </FilterBar>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        ) : null}

        {loading && records.length === 0 ? (
          <PortalCardSkeleton rows={5} />
        ) : (
          <>
            <ResponsiveDataTable
              rows={records}
              columns={columns}
              isUpdating={loading}
              emptyTitle={messages.portalFeatures.kycTitle}
              emptyDescription={messages.portalFeatures.kycSubtitle}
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

        <ConfirmActionModal
          open={Boolean(lockOrEligModal)}
          title={
            lockOrEligModal?.kind === 'lock'
              ? messages.admin.manualLockLabel
              : messages.admin.requireKycAdvancedLabel
          }
          description={
            lockOrEligModal
              ? `${lockOrEligModal.record.user?.academyId ?? lockOrEligModal.record.userId} → ${
                  lockOrEligModal.nextValue ? 'ENABLE' : 'DISABLE'
                }`
              : ''
          }
          confirmLabel={messages.dashboard.confirmAction}
          requireReason
          busy={Boolean(lockOrEligModal && busyId === lockOrEligModal.record.userId)}
          danger={false}
          onCancel={() => setLockOrEligModal(null)}
          onConfirm={(reason) => void handleConfirmToggle(reason)}
        />

        <AnimatePresence>
          {reviewModal ? (
            <motion.div
              key={reviewModal.id}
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
                onSubmit={(e) => void handleSubmitReview(e)}
                className="w-full max-w-md will-change-transform rounded-card border border-portal-border bg-portal-card p-6 shadow-2xl space-y-4"
              >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-portal-ink">
                  {messages.portalFeatures.kycTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setReviewModal(null)}
                  aria-label={messages.common.close}
                  className="text-portal-muted hover:text-portal-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p dir="ltr" className="font-mono text-xs text-portal-accentInk">
                {reviewModal.user?.academyId ?? reviewModal.userId} • {reviewModal.user?.fullName ?? ''}
              </p>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-portal-secondary">
                  {messages.admin.kycStatusLabel}
                </label>
                <select
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value as KycStatusCode)}
                  dir="ltr"
                  className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                >
                  <option value="VERIFIED">VERIFIED</option>
                  <option value="PENDING">PENDING</option>
                  <option value="REJECTED">REJECTED</option>
                  <option value="EXPIRED">EXPIRED</option>
                  <option value="NOT_STARTED">NOT_STARTED</option>
                </select>
              </div>

              {reviewStatus === 'REJECTED' ? (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-portal-secondary">
                    {messages.portalFeatures.kycReviewReason}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Sanitized note without national ID or IBAN numbers"
                    className="w-full resize-none rounded-lg border border-portal-border bg-portal-input p-2.5 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                </div>
              ) : null}

              <label className="inline-flex items-center gap-2 text-xs text-portal-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireAdvanced}
                  onChange={(e) => setRequireAdvanced(e.target.checked)}
                  className="accent-gold-cta"
                />
                <span>{messages.admin.requireKycAdvancedLabel}</span>
              </label>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-portal-secondary">
                  {messages.dashboard.auditReasonLabel}
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  maxLength={500}
                  value={auditReason}
                  onChange={(e) => setAuditReason(e.target.value)}
                  placeholder={messages.dashboard.auditReasonPlaceholder}
                  className="w-full resize-none rounded-lg border border-portal-border bg-portal-input p-2.5 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewModal(null)}
                  className="h-10 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-secondary"
                >
                  {messages.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={busyId === reviewModal.userId || auditReason.trim().length < 5}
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
