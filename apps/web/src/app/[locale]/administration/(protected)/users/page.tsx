'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Eye, Lock, LogOut, ShieldAlert, UserCheck } from 'lucide-react';
import { SendQuickNotificationModal } from '@/components/admin/SendQuickNotificationModal';
import { ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';
import { administrationApi } from '@/portals/administration/api';
import { useAdminAuth } from '@/portals/administration/auth-context';
import type {
  AccountTierCode,
  AdminUserExtendedRecord,
  RoleRecord,
  UserStatusCode,
} from '@/portals/administration/types';
import {
  ConfirmActionModal,
  FilterBar,
  PortalCardSkeleton,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/portals/shared/PortalLayoutPrimitives';

export default function AdministrationUsersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();
  const { user: currentUser } = useAdminAuth();

  const [users, setUsers] = useState<AdminUserExtendedRecord[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<UserStatusCode | ''>('');
  const [roleFilter, setRoleFilter] = useState('');
  const [tierFilter, setTierFilter] = useState<'GUEST' | AccountTierCode | ''>('');
  const [activityFilter, setActivityFilter] = useState<
    'active_7d' | 'inactive_30d' | 'never_logged_in' | ''
  >('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notifyTarget, setNotifyTarget] = useState<AdminUserExtendedRecord | null>(null);

  const [confirmState, setConfirmState] = useState<{
    type: 'status' | 'logout' | 'role';
    target: AdminUserExtendedRecord;
    nextStatus?: UserStatusCode;
    nextRoleId?: string;
    nextRoleCode?: string;
  } | null>(null);

  const formatTierSource = (source?: string): string => {
    if (source === 'FXBO_SYNC') return messages.admin.tierSourceFxbo;
    if (source === 'MANUAL_OVERRIDE') return messages.admin.tierSourceManual;
    return messages.admin.tierSourceSystem;
  };

  const fetchUsersData = useCallback(async () => {
    const [uRes, rRes] = await Promise.all([
      administrationApi.listUsers({
        page,
        limit: 20,
        search: search || undefined,
        status: statusFilter,
        roleCode: roleFilter || undefined,
        accountTierCode: tierFilter,
        activity: activityFilter,
      }),
      administrationApi.listRoles().catch(() => [] as RoleRecord[]),
    ]);
    return {
      items: uRes.items ?? [],
      totalPages: Math.max(1, uRes.meta?.totalPages ?? 1),
      roles: Array.isArray(rRes) ? rRes : [],
    };
  }, [activityFilter, page, roleFilter, search, statusFilter, tierFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchUsersData();
      setUsers(res.items);
      setTotalPages(res.totalPages);
      setRoles(res.roles);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [fetchUsersData]);

  useEffect(() => {
    let active = true;
    fetchUsersData()
      .then((res) => {
        if (!active) return;
        setUsers(res.items);
        setTotalPages(res.totalPages);
        setRoles(res.roles);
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
  }, [fetchUsersData]);

  const handleConfirm = async (reason: string) => {
    if (!confirmState) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (confirmState.type === 'status' && confirmState.nextStatus) {
        await administrationApi.updateUserStatus(confirmState.target.id, confirmState.nextStatus, reason);
      } else if (confirmState.type === 'logout') {
        await administrationApi.forceLogoutUser(confirmState.target.id, reason);
      } else if (confirmState.type === 'role' && confirmState.nextRoleId) {
        await administrationApi.assignUserRole(confirmState.target.id, confirmState.nextRoleId, reason);
      }
      setConfirmState(null);
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const columns: DataColumn<AdminUserExtendedRecord>[] = [
    {
      key: 'user',
      header: messages.admin.userCol,
      render: (row) => (
        <div className="space-y-0.5">
          <Link
            href={`/${locale}/administration/users/${row.id}`}
            className="font-bold text-portal-ink hover:text-gold-cta hover:underline"
          >
            {row.fullName}
          </Link>
          <p dir="ltr" className="ltr-code font-mono text-[11px] text-portal-muted">
            {row.email}
          </p>
          <p dir="ltr" className="ltr-code font-mono text-[10px] text-portal-accentInk">
            {row.academyId}
          </p>
        </div>
      ),
    },
    {
      key: 'role',
      header: messages.admin.roleCol,
      render: (row) => {
        const currentRoleId =
          row.role?.id ?? roles.find((r) => r.code === (row.role?.code ?? row.roleCode))?.id ?? '';
        const isSelf = row.id === currentUser?.id;
        return currentUser?.roleCode === 'SUPER_ADMIN' && roles.length > 0 && !isSelf ? (
          <select
            value={currentRoleId}
            onChange={(e) => {
              const roleObj = roles.find((r) => r.id === e.target.value);
              if (!roleObj || e.target.value === currentRoleId) return;
              setConfirmState({
                type: 'role',
                target: row,
                nextRoleId: roleObj.id,
                nextRoleCode: roleObj.code,
              });
            }}
            dir="ltr"
            aria-label={messages.admin.assignRoleTitle}
            className="h-8 rounded border border-portal-border bg-portal-input px-2 font-mono text-[11px] text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code}
              </option>
            ))}
          </select>
        ) : (
          <span dir="ltr" className="ltr-code font-mono text-[11px] font-semibold text-portal-accentInk">
            {row.role?.code ?? row.roleCode}
          </span>
        );
      },
    },
    {
      key: 'tier',
      header: messages.admin.tierCol,
      render: (row) => (
        <div className="space-y-1">
          {String(row.accountTier?.code) === 'GUEST' ? (
            <StatusBadge status="PENDING" label={messages.tiers.GUEST} />
          ) : row.accountTier?.code ? (
            <TierBadge tier={row.accountTier.code} />
          ) : (
            <span className="text-[11px] text-portal-muted">—</span>
          )}
          {row.tierSource ? (
            <p className="text-[10px] text-portal-muted">{formatTierSource(row.tierSource)}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'progress',
      header: messages.admin.progressCol,
      render: (row) => {
        const s = row.academicSummary;
        const roleCode = row.role?.code ?? row.roleCode;
        if (roleCode === 'INSTRUCTOR' && s) {
          return (
            <div className="text-[11px] text-portal-secondary space-y-0.5">
              <p className="font-semibold text-portal-ink">
                <span dir="ltr" className="font-mono">
                  {s.instructorCoursesCount ?? 0}
                </span>{' '}
                {messages.admin.coursesShort}
              </p>
              <p className="text-[10px] text-portal-muted">
                <span dir="ltr" className="font-mono">
                  {s.instructorStudentsCount ?? 0}
                </span>{' '}
                {locale === 'ar' ? 'طالب' : 'students'}
              </p>
            </div>
          );
        }
        if (!s) return <span className="text-[11px] text-portal-muted">—</span>;
        return (
          <div className="space-y-0.5 text-[11px] text-portal-secondary">
            <p className="font-semibold text-portal-ink">
              <span dir="ltr" className="font-mono">
                {s.enrolledCoursesCount}
              </span>{' '}
              {messages.admin.coursesShort} •{' '}
              <span dir="ltr" className="font-mono">
                {s.certificatesCount}
              </span>{' '}
              {messages.admin.certsShort}
            </p>
            <p className="text-[10px] text-portal-muted">
              <span dir="ltr" className="font-mono">
                {s.completedLessonsCount}
                {s.totalEnrolledLessonsCount > 0 ? `/${s.totalEnrolledLessonsCount}` : ''}
              </span>{' '}
              {messages.admin.lessonsWatchedShort} (
              <span dir="ltr" className="font-mono">
                {s.overallProgressPercent}%
              </span>
              )
            </p>
          </div>
        );
      },
    },
    {
      key: 'lastLogin',
      header: messages.admin.lastLoginCol,
      render: (row) => (
        <div className="space-y-1">
          <StatusBadge status={row.status} />
          <p className="text-[10px] text-portal-muted">
            {row.lastLoginAt ? (
              <span dir="ltr" className="font-mono">
                {new Date(row.lastLoginAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
              </span>
            ) : (
              messages.admin.neverLoggedIn
            )}
          </p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: messages.dashboard.actionsCol,
      render: (row) => {
        const isSelf = row.id === currentUser?.id;
        const isProtectedSuperAdmin =
          (row.role?.code ?? row.roleCode) === 'SUPER_ADMIN' &&
          currentUser?.roleCode !== 'SUPER_ADMIN';
        const actionDisabled = isSelf || isProtectedSuperAdmin;
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={`/${locale}/administration/users/${row.id}`}
              className="inline-flex h-7 items-center gap-1 rounded border border-gold-cta/50 bg-gold-cta/10 px-2 text-[10px] font-bold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
            >
              <Eye className="h-3 w-3" />
              <span>{messages.admin.viewFull360}</span>
            </Link>
            {!isProtectedSuperAdmin ? (
              <button
                type="button"
                onClick={() => setNotifyTarget(row)}
                className="inline-flex h-7 items-center gap-1 rounded border border-copper-glow/50 px-2 text-[10px] font-semibold text-portal-accentInk hover:bg-portal-accentSurface"
              >
                <Bell className="h-3 w-3" />
                <span>{messages.admin.sendNotificationBtn}</span>
              </button>
            ) : null}
            {row.status === 'ACTIVE' ? (
              <>
                <button
                  type="button"
                  disabled={actionDisabled}
                  title={isProtectedSuperAdmin ? 'SUPER_ADMIN protected' : undefined}
                  onClick={() => setConfirmState({ type: 'status', target: row, nextStatus: 'SUSPENDED' })}
                  className="inline-flex h-7 items-center gap-1 rounded border border-copper-glow/60 px-2 text-[10px] font-semibold text-portal-accentInk hover:bg-portal-accentSurface disabled:opacity-40"
                >
                  <ShieldAlert className="h-3 w-3" />
                  <span>{messages.admin.suspendUser}</span>
                </button>
                <button
                  type="button"
                  disabled={actionDisabled}
                  title={isProtectedSuperAdmin ? 'SUPER_ADMIN protected' : undefined}
                  onClick={() => setConfirmState({ type: 'status', target: row, nextStatus: 'LOCKED' })}
                  className="inline-flex h-7 items-center gap-1 rounded border border-portal-border px-2 text-[10px] font-semibold text-portal-secondary hover:border-copper-glow hover:text-portal-ink disabled:opacity-40"
                >
                  <Lock className="h-3 w-3" />
                  <span>{locale === 'ar' ? 'إغلاق' : 'LOCK'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={actionDisabled}
                title={isProtectedSuperAdmin ? 'SUPER_ADMIN protected' : undefined}
                onClick={() => setConfirmState({ type: 'status', target: row, nextStatus: 'ACTIVE' })}
                className="inline-flex h-7 items-center gap-1 rounded border border-emerald-500/50 px-2 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 disabled:opacity-40"
              >
                <UserCheck className="h-3 w-3" />
                <span>{messages.admin.activateUser}</span>
              </button>
            )}
            <button
              type="button"
              disabled={isProtectedSuperAdmin}
              title={isProtectedSuperAdmin ? 'SUPER_ADMIN protected' : undefined}
              onClick={() => setConfirmState({ type: 'logout', target: row })}
              className="inline-flex h-7 items-center gap-1 rounded border border-portal-border px-2 text-[10px] text-portal-secondary hover:border-gold-cta hover:text-portal-ink disabled:opacity-40"
            >
              <LogOut className="h-3 w-3" />
              <span>{messages.admin.forceLogout}</span>
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <AdminGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER']}>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-portal-ink">{messages.admin.navUsers}</h2>
          <p className="text-xs text-portal-secondary">{messages.admin.usersSubtitle}</p>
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
              setStatusFilter(e.target.value as UserStatusCode | '');
            }}
            className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="">{messages.admin.allStatuses}</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="LOCKED">LOCKED</option>
            <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
          </select>
          <select
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value);
            }}
            className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="">{messages.admin.allRoles}</option>
            {roles.map((r) => (
              <option key={r.id} value={r.code}>
                {locale === 'ar' ? r.nameAr || r.code : r.nameEn || r.code}
              </option>
            ))}
          </select>
          <select
            value={tierFilter}
            onChange={(e) => {
              setPage(1);
              setTierFilter(e.target.value as 'GUEST' | AccountTierCode | '');
            }}
            className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="">{messages.admin.allTiers}</option>
            <option value="GUEST">{messages.tiers.GUEST}</option>
            <option value="ACADEMY_FREE">{messages.tiers.ACADEMY_FREE}</option>
            <option value="DEMO_TRADER">{messages.tiers.DEMO_TRADER}</option>
            <option value="LIVE_CLIENT">{messages.tiers.LIVE_CLIENT}</option>
            <option value="VIP_CLIENT">{messages.tiers.VIP_CLIENT}</option>
          </select>
          <select
            value={activityFilter}
            onChange={(e) => {
              setPage(1);
              setActivityFilter(
                e.target.value as 'active_7d' | 'inactive_30d' | 'never_logged_in' | '',
              );
            }}
            className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="">{messages.admin.allActivity}</option>
            <option value="active_7d">{messages.admin.activityActive7d}</option>
            <option value="inactive_30d">{messages.admin.activityInactive30d}</option>
            <option value="never_logged_in">{messages.admin.activityNeverLoggedIn}</option>
          </select>
        </FilterBar>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        ) : null}

        {loading && users.length === 0 ? (
          <PortalCardSkeleton rows={4} />
        ) : (
          <>
            <ResponsiveDataTable
              rows={users}
              columns={columns}
              isUpdating={loading}
              emptyTitle={messages.admin.emptyUsersTitle}
              emptyDescription={messages.admin.emptyUsersDesc}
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
          open={Boolean(confirmState)}
          title={
            confirmState?.type === 'logout'
              ? messages.admin.forceLogout
              : confirmState?.type === 'role'
                ? messages.admin.assignRoleTitle
                : confirmState?.nextStatus === 'ACTIVE'
                  ? messages.admin.activateUser
                  : messages.admin.suspendUser
          }
          description={
            confirmState
              ? `${confirmState.target.academyId} — ${confirmState.target.fullName}${
                  confirmState.nextRoleCode ? ` → ${confirmState.nextRoleCode}` : ''
                }${confirmState.nextStatus ? ` → ${confirmState.nextStatus}` : ''}`
              : ''
          }
          confirmLabel={messages.dashboard.confirmAction}
          busy={busy}
          onCancel={() => setConfirmState(null)}
          onConfirm={(reason) => void handleConfirm(reason)}
        />

        <SendQuickNotificationModal
          recipient={
            notifyTarget
              ? {
                  id: notifyTarget.id,
                  fullName: notifyTarget.fullName,
                  academyId: notifyTarget.academyId,
                  roleCode: notifyTarget.role?.code ?? notifyTarget.roleCode,
                }
              : null
          }
          onClose={() => setNotifyTarget(null)}
          onSent={() => setNotice(messages.user360.notificationSent)}
        />
      </div>
    </AdminGuard>
  );
}
