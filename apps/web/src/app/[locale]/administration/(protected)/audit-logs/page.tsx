'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  getModalBackdropMotionProps,
  getModalPanelMotionProps,
} from '@/components/dashboard/modal-motion';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';
import { administrationApi } from '@/portals/administration/api';
import type { AuditLogRecord } from '@/portals/administration/types';
import {
  FilterBar,
  PortalCardSkeleton,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/portals/shared/PortalLayoutPrimitives';

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function AdministrationAuditLogsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const backdropMotion = getModalBackdropMotionProps(shouldReduceMotion);
  const panelMotion = getModalPanelMotionProps(shouldReduceMotion);

  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [actorIdInput, setActorIdInput] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [inspectLog, setInspectLog] = useState<AuditLogRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const actorIdValid = actorIdInput.trim() === '' || UUID_V4_REGEX.test(actorIdInput.trim());

  const fetchAuditLogs = useCallback(async () => {
    const res = await administrationApi.listAuditLogs({
      page,
      limit: 30,
      action: actionFilter || undefined,
      actorId:
        actorIdInput.trim() && UUID_V4_REGEX.test(actorIdInput.trim())
          ? actorIdInput.trim()
          : undefined,
      severity: severityFilter || undefined,
    });
    return {
      items: res.items ?? [],
      totalPages: Math.max(1, res.meta?.totalPages ?? 1),
    };
  }, [actionFilter, actorIdInput, page, severityFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAuditLogs();
      setLogs(data.items);
      setTotalPages(data.totalPages);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [fetchAuditLogs]);

  useEffect(() => {
    let active = true;
    fetchAuditLogs()
      .then((data) => {
        if (!active) return;
        setLogs(data.items);
        setTotalPages(data.totalPages);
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
  }, [fetchAuditLogs]);

  const columns: DataColumn<AuditLogRecord>[] = [
    {
      key: 'timestamp',
      header: messages.admin.timestampCol,
      render: (row) => (
        <span dir="ltr" className="ltr-code font-mono text-[11px] text-portal-secondary whitespace-nowrap">
          {new Date(row.createdAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US')}
        </span>
      ),
    },
    {
      key: 'action',
      header: messages.admin.actionCol,
      render: (row) => (
        <span dir="ltr" className="ltr-code font-mono text-xs font-bold text-portal-ink">
          {row.action}
        </span>
      ),
    },
    {
      key: 'severity',
      header: messages.admin.severityCol,
      render: (row) => <StatusBadge status={row.severity} />,
    },
    {
      key: 'actor',
      header: messages.admin.actorCol,
      render: (row) => (
        <div>
          <p dir="ltr" className="ltr-code font-mono text-[11px] font-semibold text-portal-accentInk">
            {row.actorRoleCode ?? 'SYSTEM'}
          </p>
          {row.actorId ? (
            UUID_V4_REGEX.test(row.actorId) ? (
              <Link
                href={`/${locale}/administration/users/${row.actorId}`}
                dir="ltr"
                className="ltr-code block font-mono text-[10px] text-portal-muted hover:text-gold-cta hover:underline"
              >
                {row.actorId.slice(0, 13)}…
              </Link>
            ) : (
              <p dir="ltr" className="ltr-code font-mono text-[10px] text-portal-muted">
                {row.actorId.slice(0, 13)}…
              </p>
            )
          ) : null}
        </div>
      ),
    },
    {
      key: 'entity',
      header: messages.admin.entityCol,
      render: (row) => (
        <div dir="ltr" className="ltr-code font-mono text-[11px] text-portal-secondary">
          <span>{row.entityType}</span>
          {row.entityId ? <span className="block text-[10px] text-portal-muted">{row.entityId.slice(0, 13)}…</span> : null}
        </div>
      ),
    },
    {
      key: 'inspect',
      header: messages.dashboard.actionsCol,
      render: (row) => (
        <button
          type="button"
          onClick={() => setInspectLog(row)}
          className="inline-flex h-7 items-center gap-1 rounded border border-portal-border px-2.5 text-[10px] font-semibold text-portal-ink hover:border-gold-cta hover:text-gold-cta"
        >
          <Eye className="h-3 w-3" />
          <span>JSON</span>
        </button>
      ),
    },
  ];

  return (
    <AdminGuard locale={locale} allowedRoles={['SUPER_ADMIN']}>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-portal-ink">{messages.admin.navAuditLogs}</h2>
          <p className="text-xs text-portal-secondary">{messages.admin.auditLogsSubtitle}</p>
        </div>

        <FilterBar
          searchValue={actionFilter}
          onSearchChange={(val) => {
            setPage(1);
            setActionFilter(val);
          }}
          searchPlaceholder="ACTION_CODE (e.g. KYC_MANUAL_REVIEW)"
        >
          <input
            type="text"
            dir="ltr"
            value={actorIdInput}
            onChange={(e) => {
              setPage(1);
              setActorIdInput(e.target.value);
            }}
            placeholder="Actor UUID v4"
            className={`h-10 w-56 rounded-cta border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:outline-none ${
              actorIdValid ? 'border-portal-border focus:border-gold-cta' : 'border-copper-glow'
            }`}
          />
          <select
            value={severityFilter}
            onChange={(e) => {
              setPage(1);
              setSeverityFilter(e.target.value);
            }}
            dir="ltr"
            className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="">ALL SEVERITIES</option>
            <option value="LOW">LOW</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="HIGH">HIGH</option>
            <option value="CRITICAL">CRITICAL</option>
          </select>
        </FilterBar>

        {!actorIdValid ? (
          <p dir="ltr" className="font-mono text-[11px] text-copper-glow">
            Actor filter requires a complete UUID v4 before server filtering activates.
          </p>
        ) : null}

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}

        {loading && logs.length === 0 ? (
          <PortalCardSkeleton rows={5} />
        ) : (
          <>
            <ResponsiveDataTable
              rows={logs}
              columns={columns}
              isUpdating={loading}
              emptyTitle={messages.admin.emptyAuditTitle}
              emptyDescription={messages.admin.emptyAuditDesc}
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
          {inspectLog ? (
            <motion.div
              key={inspectLog.id}
              initial={backdropMotion.initial}
              animate={backdropMotion.animate}
              exit={backdropMotion.exit}
              transition={backdropMotion.transition}
              data-modal-backdrop
              className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
            >
              <motion.div
                initial={panelMotion.initial}
                animate={panelMotion.animate}
                exit={panelMotion.exit}
                transition={panelMotion.transition}
                data-modal-panel
                className="w-full max-w-xl will-change-transform rounded-card border border-portal-border bg-portal-card p-6 shadow-2xl space-y-4"
              >
              <div className="flex items-center justify-between border-b border-portal-border pb-3">
                <p dir="ltr" className="ltr-code font-mono text-xs font-bold text-gold-cta">
                  {inspectLog.action}
                </p>
                <button
                  type="button"
                  onClick={() => setInspectLog(null)}
                  aria-label={messages.common.close}
                  className="text-portal-muted hover:text-portal-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <pre
                dir="ltr"
                className="max-h-80 overflow-auto rounded-lg border border-portal-border bg-portal-elevated p-4 font-mono text-[11px] text-portal-ink"
              >
                {JSON.stringify(
                  {
                    id: inspectLog.id,
                    actorId: inspectLog.actorId,
                    actorRoleCode: inspectLog.actorRoleCode,
                    entityType: inspectLog.entityType,
                    entityId: inspectLog.entityId,
                    severity: inspectLog.severity,
                    createdAt: inspectLog.createdAt,
                    metadata: inspectLog.metadata ?? null,
                  },
                  null,
                  2,
                )}
              </pre>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </AdminGuard>
  );
}
