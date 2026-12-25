'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { KeyRound, Shield } from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import { ConfirmActionModal } from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { adminDashboardApi } from '@/lib/api/dashboard-services';
import type { PermissionRecord, RoleRecord } from '@/lib/api/dashboard-types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminRolesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [permissions, setPermissions] = useState<PermissionRecord[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [draftCodes, setDraftCodes] = useState<Set<string>>(new Set());
  const [requireMfa, setRequireMfa] = useState(false);
  const [recommendMfa, setRecommendMfa] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rList, pList] = await Promise.all([
        adminDashboardApi.listRoles(),
        adminDashboardApi.listPermissions(),
      ]);
      const validRoles = Array.isArray(rList) ? rList : [];
      setRoles(validRoles);
      setPermissions(Array.isArray(pList) ? pList : []);
      if (validRoles.length > 0) {
        const pick = validRoles.find((r) => r.id === selectedRoleId) ?? validRoles[0];
        setSelectedRoleId(pick.id);
        setDraftCodes(new Set(pick.permissions.map((p) => p.code)));
        setRequireMfa(pick.requireMfa);
        setRecommendMfa(pick.recommendMfa);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [selectedRoleId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSelectRole = (role: RoleRecord) => {
    setSelectedRoleId(role.id);
    setDraftCodes(new Set(role.permissions.map((p) => p.code)));
    setRequireMfa(role.requireMfa);
    setRecommendMfa(role.recommendMfa);
    setNotice(null);
  };

  const togglePermission = (code: string) => {
    setDraftCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const handleSave = async (reason: string) => {
    if (!selectedRoleId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await adminDashboardApi.updateRolePermissions(selectedRoleId, {
        permissionCodes: Array.from(draftCodes),
        requireMfa,
        recommendMfa,
        reason,
      });
      setConfirmOpen(false);
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const selectedRole = roles.find((r) => r.id === selectedRoleId);

  return (
    <DashboardRoleGuard locale={locale} allowedRoles={['SUPER_ADMIN']} enforceAdminMfa>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.admin.navRoles}</h2>
          <p className="text-xs text-ink-secondary">{messages.admin.rolesSubtitle}</p>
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
          <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
            <aside className="space-y-2">
              {roles.map((role) => {
                const active = role.id === selectedRoleId;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => handleSelectRole(role)}
                    className={`w-full rounded-card border p-4 text-start transition-colors ${
                      active
                        ? 'border-gold-cta bg-copper-deep/30'
                        : 'border-line-dark bg-[#121212] hover:border-copper-core/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span dir="ltr" className="font-mono text-xs font-bold text-gold-cta">
                        {role.code}
                      </span>
                      <KeyRound className="h-3.5 w-3.5 text-ink-muted" />
                    </div>
                    <p className="mt-1 text-xs font-semibold text-white">
                      {locale === 'ar' ? role.nameAr : role.nameEn}
                    </p>
                  </button>
                );
              })}
            </aside>

            {selectedRole ? (
              <section className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-dark pb-4">
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {locale === 'ar' ? selectedRole.nameAr : selectedRole.nameEn}
                    </h3>
                    <p dir="ltr" className="font-mono text-xs text-copper-amber">
                      {selectedRole.code}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    className="inline-flex h-9 items-center rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold"
                  >
                    {messages.dashboard.saveChanges}
                  </button>
                </div>

                {/* MFA Policy Toggles */}
                <div className="flex flex-wrap gap-6 rounded-lg border border-copper-core/40 bg-[#0d0d0d] p-4 text-xs">
                  <div className="flex items-center gap-2 text-gold-cta font-semibold">
                    <Shield className="h-4 w-4" />
                    <span>{messages.admin.mfaPolicyLabel}</span>
                  </div>
                  <label className="inline-flex items-center gap-2 text-white">
                    <input
                      type="checkbox"
                      checked={requireMfa}
                      onChange={(e) => setRequireMfa(e.target.checked)}
                      className="accent-gold-cta"
                    />
                    <span>{messages.admin.requireMfaLabel}</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-white">
                    <input
                      type="checkbox"
                      checked={recommendMfa}
                      onChange={(e) => setRecommendMfa(e.target.checked)}
                      className="accent-gold-cta"
                    />
                    <span>{messages.admin.recommendMfaLabel}</span>
                  </label>
                </div>

                {/* Permissions Matrix */}
                <div className="grid gap-2 sm:grid-cols-2">
                  {permissions.map((perm) => (
                    <label
                      key={perm.id}
                      className="flex items-start gap-2.5 rounded-lg border border-line-dark bg-[#0d0d0d] p-3 text-xs hover:border-copper-core/50"
                    >
                      <input
                        type="checkbox"
                        checked={draftCodes.has(perm.code)}
                        onChange={() => togglePermission(perm.code)}
                        className="mt-0.5 accent-gold-cta"
                      />
                      <div className="min-w-0">
                        <p dir="ltr" className="font-mono font-semibold text-white truncate">
                          {perm.code}
                        </p>
                        {perm.description ? (
                          <p className="mt-0.5 text-[11px] text-ink-muted">{perm.description}</p>
                        ) : null}
                      </div>
                    </label>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}

        <ConfirmActionModal
          open={confirmOpen}
          title={messages.admin.saveRoleConfirmTitle}
          description={selectedRole ? selectedRole.code : ''}
          confirmLabel={messages.dashboard.saveChanges}
          requireReason
          busy={saving}
          danger={false}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={(reason) => void handleSave(reason)}
        />
      </div>
    </DashboardRoleGuard>
  );
}
