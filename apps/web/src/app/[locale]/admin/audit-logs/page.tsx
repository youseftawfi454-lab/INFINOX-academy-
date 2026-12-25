'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import {
  FilterBar,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { adminDashboardApi } from '@/lib/api/dashboard-services';
import type { AuditLogRecord } from '@/lib/api/dashboard-types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminAuditLogsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminDashboardApi.listAuditLogs({
        page: 1,
        limit: 40,
        action: actionFilter || undefined,
      });
      setLogs(res.items ?? []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const columns: DataColumn<AuditLogRecord>[] = [
    {
      key: 'time',
      header: messages.admin.timestampCol,
      render: (row) => (
        <span dir="ltr" className="font-mono text-[11px] text-ink-muted">
          {new Date(row.createdAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US')}
        </span>
      ),
    },
    {
      key: 'action',
      header: messages.admin.actionCol,
      render: (row) => (
        <span dir="ltr" className="font-mono text-xs font-bold text-white">
          {row.action}
        </span>
      ),
    },
    {
      key: 'actor',
      header: messages.admin.actorCol,
      render: (row) => (
        <span dir="ltr" className="font-mono text-[11px] text-copper-amber">
          {row.actorRoleCode ?? 'SYSTEM'}
        </span>
      ),
    },
    {
      key: 'entity',
      header: messages.admin.entityCol,
      render: (row) => (
        <span dir="ltr" className="font-mono text-[11px] text-ink-secondary">
          {row.entityType}
        </span>
      ),
    },
    {
      key: 'severity',
      header: messages.admin.severityCol,
      render: (row) => <StatusBadge status={row.severity} />,
    },
  ];

  return (
    <DashboardRoleGuard locale={locale} allowedRoles={['SUPER_ADMIN']} enforceAdminMfa>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.admin.navAuditLogs}</h2>
          <p className="text-xs text-ink-secondary">{messages.admin.auditLogsSubtitle}</p>
        </div>

        <FilterBar
          searchValue={actionFilter}
          onSearchChange={setActionFilter}
          searchPlaceholder={messages.dashboard.searchPlaceholder}
        />

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}

        {loading ? (
          <ListSkeleton rows={6} />
        ) : (
          <ResponsiveDataTable
            rows={logs}
            columns={columns}
            emptyTitle={messages.admin.emptyAuditTitle}
            emptyDescription={messages.admin.emptyAuditDesc}
          />
        )}
      </div>
    </DashboardRoleGuard>
  );
}
