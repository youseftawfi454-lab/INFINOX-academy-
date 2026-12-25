'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { Activity, KeyRound, Link2, RefreshCw, ShieldCheck } from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';
import { administrationApi } from '@/portals/administration/api';
import type { FxboDualStatusRecord, FxboWebhookEventRecord } from '@/portals/administration/types';
import {
  KpiCard,
  PortalCardSkeleton,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/portals/shared/PortalLayoutPrimitives';

export default function AdministrationIntegrationsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [status, setStatus] = useState<FxboDualStatusRecord | null>(null);
  const [webhooks, setWebhooks] = useState<FxboWebhookEventRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('');
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const fetchFxbo = useCallback(async () => {
    const [sRes, wRes] = await Promise.all([
      administrationApi.getFxboStatus(),
      administrationApi.listFxboWebhooks({
        page: 1,
        limit: 30,
        status: statusFilter || undefined,
        eventType: eventTypeFilter || undefined,
      }),
    ]);
    return {
      status: sRes,
      webhooks: wRes.items ?? [],
    };
  }, [eventTypeFilter, statusFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchFxbo();
      setStatus(res.status);
      setWebhooks(res.webhooks);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [fetchFxbo]);

  useEffect(() => {
    let active = true;
    fetchFxbo()
      .then((res) => {
        if (!active) return;
        setStatus(res.status);
        setWebhooks(res.webhooks);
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
  }, [fetchFxbo]);

  const handleRetry = async (id: string) => {
    setRetryingId(id);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.retryFxboWebhook(id);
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
          <p dir="ltr" className="ltr-code font-mono text-xs font-bold text-portal-ink">
            {row.eventType}
          </p>
          <p dir="ltr" className="ltr-code font-mono text-[10px] text-portal-muted">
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
        <span dir="ltr" className="font-mono text-portal-ink">
          {row.attempts}
        </span>
      ),
    },
    {
      key: 'time',
      header: messages.admin.timestampCol,
      render: (row) => (
        <span dir="ltr" className="font-mono text-[11px] text-portal-muted">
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
            className="inline-flex h-8 items-center gap-1 rounded border border-gold-cta/60 px-2.5 text-[11px] font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold disabled:opacity-40"
          >
            <RefreshCw className={`h-3 w-3 ${retryingId === row.id ? 'animate-spin' : ''}`} />
            <span>{messages.common.retry}</span>
          </button>
        ) : (
          <span className="text-portal-muted">—</span>
        ),
    },
  ];

  const checklistItems = status
    ? [
        { key: 'FXBO_REST_BASE_URL', configured: status.configurationChecklist.baseUrlConfigured },
        { key: 'FXBO_REST_API_KEY', configured: status.configurationChecklist.apiKeyConfigured },
        { key: 'FXBO_CLIENT_API_BASE_URL', configured: status.configurationChecklist.clientApiBaseUrlConfigured },
        { key: 'FXBO_CLIENT_API_KEY', configured: status.configurationChecklist.clientApiKeyConfigured },
        { key: 'FXBO_WEBHOOK_SECRET', configured: status.configurationChecklist.webhookSecretConfigured },
        { key: 'FXBO_SSO_SECRET', configured: status.configurationChecklist.ssoSecretConfigured },
      ]
    : [];

  return (
    <AdminGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER']}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-portal-ink">{messages.admin.navFxbo}</h2>
            <p className="text-xs text-portal-secondary">{messages.admin.fxboSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-gold-cta/60 px-3.5 text-xs font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{messages.admin.healthCheckBtn}</span>
          </button>
        </div>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        ) : null}

        {loading ? (
          <PortalCardSkeleton rows={5} />
        ) : (
          <>
            {status ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <KpiCard
                    label={messages.admin.fxboRestLabel}
                    value={status.restApi.health.healthy ? 'HEALTHY' : 'DEGRADED'}
                    hint={`${status.restApi.mode} • CB: ${status.restApi.circuitBreaker.state}`}
                    icon={Activity}
                    accent={status.restApi.health.healthy ? 'emerald' : 'copper'}
                    ltrValue
                  />
                  <KpiCard
                    label={messages.admin.fxboClientApiLabel}
                    value={status.clientApi.health.healthy ? 'HEALTHY' : 'DEGRADED'}
                    hint={`${status.clientApi.mode} • CB: ${status.clientApi.circuitBreaker.state}`}
                    icon={Link2}
                    accent={status.clientApi.health.healthy ? 'emerald' : 'copper'}
                    ltrValue
                  />
                  <KpiCard
                    label={messages.admin.fxboCircuitLabel}
                    value={status.circuitBreaker.state}
                    hint={status.restApi.health.detail ?? status.clientApi.health.detail}
                    icon={ShieldCheck}
                    accent={status.circuitBreaker.state === 'CLOSED' ? 'emerald' : 'copper'}
                    ltrValue
                  />
                  <KpiCard
                    label={messages.admin.fxboQueueLabel}
                    value={status.webhookCounts.DLQ ?? 0}
                    hint={`PENDING: ${status.webhookCounts.PENDING ?? 0} • FAILED: ${status.webhookCounts.FAILED ?? 0} • PROCESSED: ${status.webhookCounts.PROCESSED ?? 0}`}
                    icon={RefreshCw}
                    accent="gold"
                    ltrValue
                  />
                </div>

                {/* Configuration Flags ONLY — Never expose secret values */}
                <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-gold-cta" />
                    <h3 className="text-sm font-bold text-portal-ink">{messages.admin.secretsStatusTitle}</h3>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                    {checklistItems.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between rounded-lg border border-portal-border bg-portal-elevated p-3"
                      >
                        <span dir="ltr" className="ltr-code font-mono text-portal-secondary">
                          {item.key}
                        </span>
                        <StatusBadge
                          status={item.configured ? 'ACTIVE' : 'PENDING'}
                          label={
                            item.configured
                              ? messages.admin.configuredLabel
                              : messages.admin.notConfiguredLabel
                          }
                        />
                      </div>
                    ))}
                  </div>
                </section>
              </>
            ) : null}

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-portal-ink">{messages.admin.webhookEventsTitle}</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={eventTypeFilter}
                    onChange={(e) => setEventTypeFilter(e.target.value)}
                    placeholder="eventType filter"
                    className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    dir="ltr"
                    className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                  >
                    <option value="">ALL</option>
                    <option value="PENDING">PENDING</option>
                    <option value="PROCESSED">PROCESSED</option>
                    <option value="FAILED">FAILED</option>
                    <option value="DLQ">DLQ</option>
                  </select>
                </div>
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
    </AdminGuard>
  );
}
