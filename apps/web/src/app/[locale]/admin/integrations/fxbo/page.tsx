'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { Activity, Link2, RefreshCw, ShieldCheck } from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import {
  KpiCard,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { adminDashboardApi } from '@/lib/api/dashboard-services';
import type { FxboAdminStatusRecord, FxboWebhookEventRecord } from '@/lib/api/dashboard-types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminFxboIntegrationPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [status, setStatus] = useState<FxboAdminStatusRecord | null>(null);
  const [webhooks, setWebhooks] = useState<FxboWebhookEventRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, wRes] = await Promise.all([
        adminDashboardApi.getFxboStatus(),
        adminDashboardApi.listFxboWebhooks({
          page: 1,
          limit: 30,
          status: statusFilter || undefined,
        }),
      ]);
      setStatus(sRes);
      setWebhooks(wRes.items ?? []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRetry = async (id: string) => {
    setRetryingId(id);
    setError(null);
    setNotice(null);
    try {
      await adminDashboardApi.retryFxboWebhook(id);
      setNotice(messages.admin.webhookRetryQueued);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setRetryingId(null);
    }
  };

  const columns: DataColumn<FxboWebhookEventRecord>[] = [
    {
      key: 'event',
      header: 'Event',
      render: (row) => (
        <div>
          <p dir="ltr" className="font-mono text-xs font-bold text-white">
            {row.eventType}
          </p>
          <p dir="ltr" className="font-mono text-[10px] text-ink-muted">
            {row.eventId}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: messages.dashboard.statusCol,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'attempts',
      header: messages.admin.attemptsCol,
      render: (row) => (
        <span dir="ltr" className="font-mono">
          {row.attempts}
        </span>
      ),
    },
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
      key: 'retry',
      header: messages.dashboard.actionsCol,
      render: (row) =>
        row.status === 'FAILED' || row.status === 'DLQ' ? (
          <button
            type="button"
            disabled={retryingId === row.id}
            onClick={() => void handleRetry(row.id)}
            className="inline-flex h-8 items-center gap-1 rounded border border-gold-cta/60 px-2.5 text-[11px] font-semibold text-gold-cta disabled:opacity-40"
          >
            <RefreshCw className={`h-3 w-3 ${retryingId === row.id ? 'animate-spin' : ''}`} />
            <span>{messages.common.retry}</span>
          </button>
        ) : (
          <span className="text-ink-muted">—</span>
        ),
    },
  ];

  return (
    <DashboardRoleGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER']} enforceAdminMfa>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">{messages.admin.navFxbo}</h2>
            <p className="text-xs text-ink-secondary">{messages.admin.fxboSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-gold-cta/60 px-3 text-xs font-semibold text-gold-cta"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{messages.admin.healthCheckBtn}</span>
          </button>
        </div>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
            {notice}
          </div>
        ) : null}

        {loading ? (
          <ListSkeleton rows={5} />
        ) : (
          <>
            {status ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <KpiCard
                    label={messages.admin.fxboModeLabel}
                    value={status.mode}
                    icon={Link2}
                    accent="gold"
                    ltrValue
                  />
                  <KpiCard
                    label={messages.admin.fxboHealthLabel}
                    value={status.healthy ? 'HEALTHY' : 'DEGRADED'}
                    icon={Activity}
                    accent={status.healthy ? 'emerald' : 'copper'}
                    ltrValue
                  />
                  <KpiCard
                    label={messages.admin.fxboCircuitLabel}
                    value={status.circuitBreakerState}
                    icon={ShieldCheck}
                    accent={status.circuitBreakerState === 'CLOSED' ? 'emerald' : 'copper'}
                    ltrValue
                  />
                  <KpiCard
                    label={messages.admin.fxboQueueLabel}
                    value={status.queueCounts?.dlq ?? 0}
                    hint={`PENDING: ${status.queueCounts?.pending ?? 0} • FAILED: ${status.queueCounts?.failed ?? 0}`}
                    icon={RefreshCw}
                    accent="neutral"
                    ltrValue
                  />
                </div>

                {/* Secrets Status ONLY — NEVER expose secret values */}
                <section className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-3">
                  <h3 className="text-sm font-bold text-white">{messages.admin.secretsStatusTitle}</h3>
                  <div className="grid gap-3 sm:grid-cols-2 text-xs">
                    <div className="flex items-center justify-between rounded-lg border border-line-dark bg-[#0d0d0d] p-3">
                      <span dir="ltr" className="font-mono text-ink-secondary">
                        FXBO_API_KEY
                      </span>
                      <StatusBadge
                        status={status.apiKeyConfigured ? 'ACTIVE' : 'PENDING'}
                        label={
                          status.apiKeyConfigured
                            ? messages.admin.configuredLabel
                            : messages.admin.notConfiguredLabel
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-line-dark bg-[#0d0d0d] p-3">
                      <span dir="ltr" className="font-mono text-ink-secondary">
                        FXBO_WEBHOOK_SECRET
                      </span>
                      <StatusBadge
                        status={status.webhookSecretConfigured ? 'ACTIVE' : 'PENDING'}
                        label={
                          status.webhookSecretConfigured
                            ? messages.admin.configuredLabel
                            : messages.admin.notConfiguredLabel
                        }
                      />
                    </div>
                  </div>
                </section>
              </>
            ) : null}

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">{messages.admin.webhookEventsTitle}</h3>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  dir="ltr"
                  className="h-9 rounded-cta border border-line-dark bg-black px-3 font-mono text-xs text-white"
                >
                  <option value="">ALL</option>
                  <option value="PENDING">PENDING</option>
                  <option value="PROCESSED">PROCESSED</option>
                  <option value="FAILED">FAILED</option>
                  <option value="DLQ">DLQ</option>
                </select>
              </div>
              <ResponsiveDataTable
                rows={webhooks}
                columns={columns}
                emptyTitle={messages.admin.emptyWebhooksTitle}
                emptyDescription={messages.admin.emptyWebhooksDesc}
              />
            </section>
          </>
        )}
      </div>
    </DashboardRoleGuard>
  );
}
