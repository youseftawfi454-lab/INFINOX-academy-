'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import { ConfirmActionModal } from '@/components/dashboard/DashboardKit';
import { CardGridSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { adminDashboardApi } from '@/lib/api/dashboard-services';
import type { AccountTierRecord } from '@/lib/api/dashboard-types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminAccountTiersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [tiers, setTiers] = useState<AccountTierRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Partial<NonNullable<AccountTierRecord['entitlement']>>>>({});
  const [pendingTier, setPendingTier] = useState<AccountTierRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminDashboardApi.listAccountTiers();
      setTiers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setField = (
    tierId: string,
    key: keyof NonNullable<AccountTierRecord['entitlement']>,
    value: number | boolean | null,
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
      const patch = drafts[pendingTier.id] ?? {};
      await adminDashboardApi.updateAccountTier(pendingTier.id, {
        maxCourseLevelOrder:
          patch.maxCourseLevelOrder ?? pendingTier.entitlement?.maxCourseLevelOrder ?? 1,
        maxConcurrentVideoDevices:
          patch.maxConcurrentVideoDevices ?? pendingTier.entitlement?.maxConcurrentVideoDevices ?? 1,
        monthlyLiveSessionsLimit:
          patch.monthlyLiveSessionsLimit !== undefined
            ? patch.monthlyLiveSessionsLimit
            : (pendingTier.entitlement?.monthlyLiveSessionsLimit ?? null),
        allowExclusiveCourses:
          patch.allowExclusiveCourses ?? pendingTier.entitlement?.allowExclusiveCourses ?? false,
        allowAllBooks: patch.allowAllBooks ?? pendingTier.entitlement?.allowAllBooks ?? false,
        certificateEligible:
          patch.certificateEligible ?? pendingTier.entitlement?.certificateEligible ?? false,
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
    <DashboardRoleGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER']} enforceAdminMfa>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.admin.navTiers}</h2>
          <p className="text-xs text-ink-secondary">{messages.admin.tiersSubtitle}</p>
        </div>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
            {notice}
          </div>
        ) : null}

        {loading ? (
          <CardGridSkeleton count={4} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {tiers.map((tier) => {
              const e = tier.entitlement;
              const d = drafts[tier.id] ?? {};
              return (
                <section
                  key={tier.id}
                  className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-line-dark pb-3">
                    <div>
                      <h3 className="text-base font-bold text-white">
                        {locale === 'ar' ? tier.nameAr : tier.nameEn}
                      </h3>
                      <p dir="ltr" className="font-mono text-[11px] text-copper-amber">
                        {tier.code}
                      </p>
                    </div>
                    <SlidersHorizontal className="h-4 w-4 text-gold-cta" />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3 text-xs">
                    <div className="space-y-1">
                      <label className="text-ink-muted">{messages.admin.tierMaxLevelCol}</label>
                      <input
                        type="number"
                        min={1}
                        max={4}
                        value={d.maxCourseLevelOrder ?? e?.maxCourseLevelOrder ?? 1}
                        onChange={(ev) => setField(tier.id, 'maxCourseLevelOrder', Number(ev.target.value))}
                        className="h-9 w-full rounded border border-line-dark bg-black px-2.5 text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-ink-muted">{messages.admin.tierDevicesCol}</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={d.maxConcurrentVideoDevices ?? e?.maxConcurrentVideoDevices ?? 1}
                        onChange={(ev) => setField(tier.id, 'maxConcurrentVideoDevices', Number(ev.target.value))}
                        className="h-9 w-full rounded border border-line-dark bg-black px-2.5 text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-ink-muted">{messages.admin.tierLiveLimitCol}</label>
                      <input
                        type="number"
                        min={0}
                        value={(d.monthlyLiveSessionsLimit !== undefined ? d.monthlyLiveSessionsLimit : e?.monthlyLiveSessionsLimit) ?? 0}
                        onChange={(ev) => setField(tier.id, 'monthlyLiveSessionsLimit', Number(ev.target.value))}
                        className="h-9 w-full rounded border border-line-dark bg-black px-2.5 text-white"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-xs text-white/90">
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={d.allowExclusiveCourses ?? e?.allowExclusiveCourses ?? false}
                        onChange={(ev) => setField(tier.id, 'allowExclusiveCourses', ev.target.checked)}
                        className="accent-gold-cta"
                      />
                      <span>{messages.admin.exclusiveCoursesLabel}</span>
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={d.allowAllBooks ?? e?.allowAllBooks ?? false}
                        onChange={(ev) => setField(tier.id, 'allowAllBooks', ev.target.checked)}
                        className="accent-gold-cta"
                      />
                      <span>{messages.admin.allBooksLabel}</span>
                    </label>
                    <label className="inline-flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={d.certificateEligible ?? e?.certificateEligible ?? false}
                        onChange={(ev) => setField(tier.id, 'certificateEligible', ev.target.checked)}
                        className="accent-gold-cta"
                      />
                      <span>{messages.admin.tierCertCol}</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPendingTier(tier)}
                    className="inline-flex h-9 items-center rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold"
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
          description={pendingTier ? pendingTier.code : ''}
          confirmLabel={messages.dashboard.saveChanges}
          requireReason
          busy={saving}
          danger={false}
          onCancel={() => setPendingTier(null)}
          onConfirm={(reason) => void handleConfirmSave(reason)}
        />
      </div>
    </DashboardRoleGuard>
  );
}
