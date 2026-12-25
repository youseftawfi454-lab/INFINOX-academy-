'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';
import { administrationApi } from '@/portals/administration/api';
import type { AccountTierRecord } from '@/portals/administration/types';
import {
  ConfirmActionModal,
  PortalCardSkeleton,
  StatusBadge,
} from '@/portals/shared/PortalLayoutPrimitives';

type TierEntitlementDraft = {
  maxCourseLevelOrder?: number;
  allowExclusiveCourses?: boolean;
  allowAllBooks?: boolean;
  monthlyLiveSessionsLimit?: number | null;
  allowPrivateVipSessions?: boolean;
  quizMaxAttempts?: number | null;
  quizCooldownHours?: number;
  maxConcurrentVideoDevices?: number;
  maxRegisteredDevices?: number;
  certificateEligible?: boolean;
  exclusiveCertificatesEligible?: boolean;
  fxboAutoSyncEnabled?: boolean;
};

export default function AdministrationAccountTiersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [tiers, setTiers] = useState<AccountTierRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<string, TierEntitlementDraft>>({});
  const [pendingTier, setPendingTier] = useState<AccountTierRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const fetchTiers = useCallback(async () => {
    const data = await administrationApi.listAccountTiers();
    return Array.isArray(data) ? data : [];
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTiers(await fetchTiers());
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [fetchTiers]);

  useEffect(() => {
    let active = true;
    fetchTiers()
      .then((list) => {
        if (!active) return;
        setTiers(list);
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
  }, [fetchTiers]);

  const setField = <K extends keyof TierEntitlementDraft>(
    tierId: string,
    key: K,
    value: TierEntitlementDraft[K],
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [tierId]: { ...(prev[tierId] ?? {}), [key]: value },
    }));
  };

  const handleConfirmSave = async (reason: string) => {
    if (!pendingTier) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const e = pendingTier.entitlement;
      const d = drafts[pendingTier.id] ?? {};
      const nextConcurrent = d.maxConcurrentVideoDevices ?? e?.maxConcurrentVideoDevices ?? 1;
      const nextRegistered = Math.max(
        nextConcurrent,
        d.maxRegisteredDevices ?? e?.maxRegisteredDevices ?? 2,
      );

      await administrationApi.updateAccountTier(pendingTier.id, {
        maxCourseLevelOrder: d.maxCourseLevelOrder ?? e?.maxCourseLevelOrder ?? 1,
        maxConcurrentVideoDevices: nextConcurrent,
        maxRegisteredDevices: nextRegistered,
        monthlyLiveSessionsLimit:
          d.monthlyLiveSessionsLimit !== undefined
            ? d.monthlyLiveSessionsLimit
            : (e?.monthlyLiveSessionsLimit ?? null),
        allowPrivateVipSessions:
          d.allowPrivateVipSessions ?? e?.allowPrivateVipSessions ?? false,
        quizMaxAttempts:
          d.quizMaxAttempts !== undefined ? d.quizMaxAttempts : (e?.quizMaxAttempts ?? null),
        quizCooldownHours: d.quizCooldownHours ?? e?.quizCooldownHours ?? 24,
        allowExclusiveCourses: d.allowExclusiveCourses ?? e?.allowExclusiveCourses ?? false,
        allowAllBooks: d.allowAllBooks ?? e?.allowAllBooks ?? false,
        certificateEligible: d.certificateEligible ?? e?.certificateEligible ?? false,
        exclusiveCertificatesEligible:
          d.exclusiveCertificatesEligible ?? e?.exclusiveCertificatesEligible ?? false,
        fxboAutoSyncEnabled: d.fxboAutoSyncEnabled ?? pendingTier.fxboAutoSyncEnabled,
        reason,
      });

      setPendingTier(null);
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER']}>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-portal-ink">{messages.admin.navTiers}</h2>
          <p className="text-xs text-portal-secondary">{messages.admin.tiersSubtitle}</p>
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
          <div className="grid gap-5 lg:grid-cols-2">
            {tiers.map((tier) => {
              const e = tier.entitlement;
              const d = drafts[tier.id] ?? {};
              const concurrent = d.maxConcurrentVideoDevices ?? e?.maxConcurrentVideoDevices ?? 1;
              const registered = Math.max(
                concurrent,
                d.maxRegisteredDevices ?? e?.maxRegisteredDevices ?? 2,
              );

              return (
                <section
                  key={tier.id}
                  className="rounded-card border border-portal-border bg-portal-card p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-portal-border pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-portal-ink">
                          {locale === 'ar' ? tier.nameAr : tier.nameEn}
                        </h3>
                        <StatusBadge status={tier.code === 'GUEST' ? 'PENDING' : 'ACTIVE'} label={tier.code} />
                      </div>
                      <p dir="ltr" className="ltr-code mt-0.5 font-mono text-[11px] text-portal-muted">
                        Rank #{tier.rank}
                      </p>
                    </div>
                    <SlidersHorizontal className="h-4 w-4 text-gold-cta" />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3 text-xs">
                    <div className="space-y-1">
                      <label className="block text-portal-secondary">{messages.admin.tierMaxLevelCol}</label>
                      <input
                        type="number"
                        min={1}
                        max={4}
                        dir="ltr"
                        value={d.maxCourseLevelOrder ?? e?.maxCourseLevelOrder ?? 1}
                        onChange={(ev) => setField(tier.id, 'maxCourseLevelOrder', Number(ev.target.value))}
                        className="h-9 w-full rounded border border-portal-border bg-portal-input px-2.5 font-mono text-portal-ink focus:border-gold-cta focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-portal-secondary">{messages.admin.tierDevicesCol}</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        dir="ltr"
                        value={concurrent}
                        onChange={(ev) =>
                          setField(tier.id, 'maxConcurrentVideoDevices', Number(ev.target.value))
                        }
                        className="h-9 w-full rounded border border-portal-border bg-portal-input px-2.5 font-mono text-portal-ink focus:border-gold-cta focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-portal-secondary">{messages.admin.tierLiveLimitCol}</label>
                      <input
                        type="number"
                        min={0}
                        dir="ltr"
                        value={
                          (d.monthlyLiveSessionsLimit !== undefined
                            ? d.monthlyLiveSessionsLimit
                            : e?.monthlyLiveSessionsLimit) ?? 0
                        }
                        onChange={(ev) =>
                          setField(tier.id, 'monthlyLiveSessionsLimit', Number(ev.target.value))
                        }
                        className="h-9 w-full rounded border border-portal-border bg-portal-input px-2.5 font-mono text-portal-ink focus:border-gold-cta focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-portal-secondary">Max Registered Devices</label>
                      <input
                        type="number"
                        min={concurrent}
                        max={20}
                        dir="ltr"
                        value={registered}
                        onChange={(ev) => setField(tier.id, 'maxRegisteredDevices', Number(ev.target.value))}
                        className="h-9 w-full rounded border border-portal-border bg-portal-input px-2.5 font-mono text-portal-ink focus:border-gold-cta focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-portal-secondary">{messages.quiz.ruleAttemptsLabel}</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        dir="ltr"
                        value={
                          (d.quizMaxAttempts !== undefined ? d.quizMaxAttempts : e?.quizMaxAttempts) ?? 0
                        }
                        onChange={(ev) => {
                          const v = Number(ev.target.value);
                          setField(tier.id, 'quizMaxAttempts', v > 0 ? v : null);
                        }}
                        className="h-9 w-full rounded border border-portal-border bg-portal-input px-2.5 font-mono text-portal-ink focus:border-gold-cta focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-portal-secondary">Cooldown (h)</label>
                      <input
                        type="number"
                        min={0}
                        max={168}
                        dir="ltr"
                        value={d.quizCooldownHours ?? e?.quizCooldownHours ?? 24}
                        onChange={(ev) => setField(tier.id, 'quizCooldownHours', Number(ev.target.value))}
                        className="h-9 w-full rounded border border-portal-border bg-portal-input px-2.5 font-mono text-portal-ink focus:border-gold-cta focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-portal-ink">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d.allowExclusiveCourses ?? e?.allowExclusiveCourses ?? false}
                        onChange={(ev) => setField(tier.id, 'allowExclusiveCourses', ev.target.checked)}
                        className="accent-gold-cta"
                      />
                      <span>{messages.admin.exclusiveCoursesLabel}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d.allowAllBooks ?? e?.allowAllBooks ?? false}
                        onChange={(ev) => setField(tier.id, 'allowAllBooks', ev.target.checked)}
                        className="accent-gold-cta"
                      />
                      <span>{messages.admin.allBooksLabel}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d.allowPrivateVipSessions ?? e?.allowPrivateVipSessions ?? false}
                        onChange={(ev) => setField(tier.id, 'allowPrivateVipSessions', ev.target.checked)}
                        className="accent-gold-cta"
                      />
                      <span>VIP Private Sessions</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d.certificateEligible ?? e?.certificateEligible ?? false}
                        onChange={(ev) => setField(tier.id, 'certificateEligible', ev.target.checked)}
                        className="accent-gold-cta"
                      />
                      <span>{messages.admin.tierCertCol}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d.fxboAutoSyncEnabled ?? tier.fxboAutoSyncEnabled}
                        onChange={(ev) => setField(tier.id, 'fxboAutoSyncEnabled', ev.target.checked)}
                        className="accent-gold-cta"
                      />
                      <span>FXBO Auto-Sync</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPendingTier(tier)}
                    className="inline-flex h-9 items-center rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
                  >
                    {messages.dashboard.saveChanges}
                  </button>
                </section>
              );
            })}
          </div>
        )}

        <ConfirmActionModal
          open={Boolean(pendingTier)}
          title={messages.admin.saveTierConfirmTitle}
          description={pendingTier ? `${pendingTier.code} (${pendingTier.nameEn})` : ''}
          confirmLabel={messages.dashboard.saveChanges}
          requireReason
          busy={saving}
          danger={false}
          onCancel={() => setPendingTier(null)}
          onConfirm={(reason) => void handleConfirmSave(reason)}
        />
      </div>
    </AdminGuard>
  );
}
