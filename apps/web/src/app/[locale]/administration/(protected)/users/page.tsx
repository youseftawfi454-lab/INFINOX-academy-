'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, LogOut, ShieldAlert, UserCheck } from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';
import { administrationApi } from '@/portals/administration/api';
import { useAdminAuth } from '@/portals/administration/auth-context';
import type { RoleRecord, UserProfileRecord, UserStatusCode } from '@/portals/administration/types';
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

  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<UserStatusCode | ''>('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const [confirmState, setConfirmState] = useState<{
    type: 'status' | 'logout' | 'role';
    target: UserProfileRecord;
    nextStatus?: UserStatusCode;
    nextRoleId?: string;
    nextRoleCode?: string;
  } | null>(null);

  const fetchUsersData = useCallback(async () => {
    const [uRes, rRes] = await Promise.all([
      administrationApi.listUsers({
        page,
        limit: 20,
        search: search || undefined,
        status: statusFilter,
        roleCode: roleFilter || undefined,
      }),
      administrationApi.listRoles().catch(() => [] as RoleRecord[]),
    ]);
    return {
      items: uRes.items ?? [],
      totalPages: Math.max(1, uRes.meta?.totalPages ?? 1),
      roles: Array.isArray(rRes) ? rRes : [],
    };
  }, [page, roleFilter, search, statusFilter]);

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

  const columns: DataColumn<UserProfileRecord>[] = [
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
      key: 'status',
      header: messages.dashboard.statusCol,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'mfa',
      header: '2FA',
      render: (row) => (
        <StatusBadge
          status={row.mfaEnabled ? 'ACTIVE' : 'PENDING'}
          label={row.mfaEnabled ? '2FA ON' : '2FA OFF'}
        />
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
                  <span>LOCK</span>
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
            dir="ltr"
            className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="">ALL ROLES</option>
            {roles.map((r) => (
              <option key={r.id} value={r.code}>
                {r.code}
              </option>
            ))}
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
              ? confirmState.type === 'role'
                ? `${confirmState.target.email}: ${confirmState.target.role?.code ?? confirmState.target.roleCode} → ${confirmState.nextRoleCode ?? ''}`
                : confirmState.nextStatus
                  ? `${confirmState.target.email}: ${confirmState.target.status} → ${confirmState.nextStatus}`
                  : confirmState.target.email
              : ''
          }
          confirmLabel={messages.dashboard.confirmAction}
          requireReason
          busy={busy}
          danger={confirmState?.nextStatus !== 'ACTIVE'}
          onCancel={() => setConfirmState(null)}
          onConfirm={(reason) => void handleConfirm(reason)}
        />
      </div>
    </AdminGuard>
  );
}
