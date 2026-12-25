'use client';

import { use, useCallback, useEffect, useMemo, useState } from 'react';
import { CheckSquare, KeyRound, ShieldCheck, Users } from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';
import { administrationApi } from '@/portals/administration/api';
import type { PermissionRecord, RoleRecord } from '@/portals/administration/types';
import {
  ConfirmActionModal,
  PortalCardSkeleton,
  StatusBadge,
} from '@/portals/shared/PortalLayoutPrimitives';

export default function AdministrationRolesPage({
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

  const syncRoleEditor = useCallback((role: RoleRecord | undefined) => {
    if (!role) return;
    setSelectedRoleId(role.id);
    setDraftCodes(new Set((role.permissions ?? []).map((p) => p.code)));
    setRequireMfa(Boolean(role.requireMfa));
    setRecommendMfa(Boolean(role.recommendMfa));
  }, []);

  const fetchRolesData = useCallback(async () => {
    const [rolesRes, permsRes] = await Promise.all([
      administrationApi.listRoles(),
      administrationApi.listPermissions(),
    ]);
    return {
      safeRoles: Array.isArray(rolesRes) ? rolesRes : [],
      safePerms: Array.isArray(permsRes) ? permsRes : [],
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { safeRoles, safePerms } = await fetchRolesData();
      setRoles(safeRoles);
      setPermissions(safePerms);
      if (safeRoles.length > 0) {
        const current = safeRoles.find((r) => r.id === selectedRoleId) ?? safeRoles[0];
        syncRoleEditor(current);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [fetchRolesData, selectedRoleId, syncRoleEditor]);

  useEffect(() => {
    let active = true;
    fetchRolesData()
      .then(({ safeRoles, safePerms }) => {
        if (!active) return;
        setRoles(safeRoles);
        setPermissions(safePerms);
        if (safeRoles.length > 0) {
          syncRoleEditor(safeRoles[0]);
        }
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
  }, [fetchRolesData, syncRoleEditor]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? null,
    [roles, selectedRoleId],
  );

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, PermissionRecord[]>();
    for (const perm of permissions) {
      const groupName = perm.group?.trim() || 'GENERAL';
      const bucket = groups.get(groupName) ?? [];
      bucket.push(perm);
      groups.set(groupName, bucket);
    }
    return Array.from(groups.entries());
  }, [permissions]);

  const togglePermission = (code: string) => {
    setDraftCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) {
        next.delete(code);
      } else {
        next.add(code);
      }
      return next;
    });
  };

  const handleConfirmSave = async (reason: string) => {
    if (!selectedRole) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.updateRolePermissions(selectedRole.id, {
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

  return (
    <AdminGuard locale={locale} allowedRoles={['SUPER_ADMIN']}>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-portal-ink">{messages.admin.navRoles}</h2>
          <p className="text-xs text-portal-secondary">{messages.admin.rolesSubtitle}</p>
        </div>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        ) : null}

        {loading ? (
          <PortalCardSkeleton rows={4} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Roles Selector List */}
            <div className="space-y-2.5 lg:col-span-4">
              {roles.map((role) => {
                const active = role.id === selectedRole?.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => syncRoleEditor(role)}
                    className={`w-full rounded-card border p-4 text-start transition-colors space-y-2 ${
                      active
                        ? 'border-gold-cta bg-portal-accentSurface'
                        : 'border-portal-border bg-portal-card hover:border-copper-core/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span dir="ltr" className="ltr-code font-mono text-xs font-bold text-gold-cta">
                        {role.code}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] text-portal-muted">
                        <Users className="h-3 w-3" />
                        <span dir="ltr" className="font-mono">
                          {role._count?.users ?? 0}
                        </span>
                      </span>
                    </div>
                    <p className="text-sm font-bold text-portal-ink">
                      {locale === 'ar' ? role.nameAr : role.nameEn}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {role.requireMfa ? <StatusBadge status="ACTIVE" label="2FA REQUIRED" /> : null}
                      {!role.requireMfa && role.recommendMfa ? (
                        <StatusBadge status="PENDING" label="2FA RECOMMENDED" />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Role Editor */}
            {selectedRole ? (
              <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-6 lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-portal-border pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-gold-cta" />
                      <h3 className="text-base font-bold text-portal-ink">
                        {locale === 'ar' ? selectedRole.nameAr : selectedRole.nameEn}
                      </h3>
                    </div>
                    <p dir="ltr" className="ltr-code mt-0.5 font-mono text-xs text-portal-accentInk">
                      {selectedRole.code}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{messages.dashboard.saveChanges}</span>
                  </button>
                </div>

                {/* MFA Policy Switches */}
                <div className="rounded-lg border border-portal-border bg-portal-elevated p-4 space-y-3">
                  <p className="text-xs font-bold text-portal-ink">{messages.admin.mfaPolicyLabel}</p>
                  <div className="flex flex-wrap gap-6 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-portal-ink">
                      <input
                        type="checkbox"
                        checked={requireMfa}
                        onChange={(e) => setRequireMfa(e.target.checked)}
                        className="accent-gold-cta"
                      />
                      <span>{messages.admin.requireMfaLabel}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-portal-ink">
                      <input
                        type="checkbox"
                        checked={recommendMfa}
                        onChange={(e) => setRecommendMfa(e.target.checked)}
                        className="accent-gold-cta"
                      />
                      <span>{messages.admin.recommendMfaLabel}</span>
                    </label>
                  </div>
                </div>

                {/* Grouped RBAC Permissions Matrix */}
                <div className="space-y-4">
                  {groupedPermissions.map(([groupName, groupPerms]) => (
                    <div key={groupName} className="rounded-lg border border-portal-border p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span dir="ltr" className="ltr-code font-mono text-xs font-bold text-portal-accentInk">
                          {groupName}
                        </span>
                        <span dir="ltr" className="font-mono text-[11px] text-portal-muted">
                          {groupPerms.filter((p) => draftCodes.has(p.code)).length}/{groupPerms.length}
                        </span>
                      </div>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {groupPerms.map((perm) => (
                          <label
                            key={perm.id}
                            className={`flex items-start gap-2.5 rounded border p-2.5 text-xs cursor-pointer transition-colors ${
                              draftCodes.has(perm.code)
                                ? 'border-copper-core/60 bg-portal-accentSurface'
                                : 'border-portal-border bg-portal-elevated hover:border-portal-muted'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={draftCodes.has(perm.code)}
                              onChange={() => togglePermission(perm.code)}
                              className="mt-0.5 accent-gold-cta"
                            />
                            <div className="min-w-0">
                              <p dir="ltr" className="ltr-code font-mono font-semibold text-portal-ink">
                                {perm.code}
                              </p>
                              {perm.description ? (
                                <p className="mt-0.5 text-[11px] text-portal-secondary">
                                  {perm.description}
                                </p>
                              ) : null}
                            </div>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center gap-2 text-[11px] text-portal-muted">
                    <CheckSquare className="h-3.5 w-3.5 text-gold-cta" />
                    <span dir="ltr" className="font-mono">
                      {draftCodes.size} / {permissions.length}
                    </span>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}

        <ConfirmActionModal
          open={confirmOpen}
          title={messages.admin.saveRoleConfirmTitle}
          description={selectedRole ? `${selectedRole.code} (${draftCodes.size} permissions)` : ''}
          confirmLabel={messages.dashboard.confirmAction}
          requireReason
          busy={saving}
          danger={false}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={(reason) => void handleConfirmSave(reason)}
        />
      </div>
    </AdminGuard>
  );
}
