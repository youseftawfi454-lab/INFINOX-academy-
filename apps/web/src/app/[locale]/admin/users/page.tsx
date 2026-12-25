'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { LogOut, ShieldAlert, UserCheck } from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import {
  ConfirmActionModal,
  FilterBar,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { adminDashboardApi } from '@/lib/api/dashboard-services';
import type { RoleRecord, UserProfileRecord, UserStatusCode } from '@/lib/api/dashboard-types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminUsersPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<UserStatusCode | ''>('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [confirmState, setConfirmState] = useState<{
    type: 'status' | 'logout' | 'role';
    target: UserProfileRecord;
    nextStatus?: UserStatusCode;
    nextRoleId?: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [uRes, rRes] = await Promise.all([
        adminDashboardApi.listUsers({
          page: 1,
          limit: 30,
          search: search || undefined,
          status: statusFilter,
          roleCode: roleFilter || undefined,
        }),
        adminDashboardApi.listRoles().catch(() => [] as RoleRecord[]),
      ]);
      setUsers(uRes.items ?? []);
      setRoles(Array.isArray(rRes) ? rRes : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, roleFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleConfirm = async (reason: string) => {
    if (!confirmState) return;
    setBusy(true);
    setError(null);
    try {
      if (confirmState.type === 'status' && confirmState.nextStatus) {
        await adminDashboardApi.updateUserStatus(confirmState.target.id, confirmState.nextStatus, reason);
      } else if (confirmState.type === 'logout') {
        await adminDashboardApi.forceLogoutUser(confirmState.target.id, reason);
      } else if (confirmState.type === 'role' && confirmState.nextRoleId) {
        await adminDashboardApi.assignUserRole(confirmState.target.id, confirmState.nextRoleId, reason);
      }
      setConfirmState(null);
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
        <div>
          <p className="font-bold text-white">{row.fullName}</p>
          <p dir="ltr" className="font-mono text-[11px] text-ink-muted">
            {row.email}
          </p>
        </div>
      ),
    },
    {
      key: 'role',
      header: messages.admin.roleCol,
      render: (row) =>
        currentUser?.roleCode === 'SUPER_ADMIN' && roles.length > 0 ? (
          <select
            value={row.role?.id ?? roles.find((r) => r.code === (row.role?.code ?? row.roleCode))?.id ?? ''}
            onChange={(e) => {
              if (!e.target.value) return;
              setConfirmState({ type: 'role', target: row, nextRoleId: e.target.value });
            }}
            dir="ltr"
            className="h-8 rounded border border-line-dark bg-black px-2 font-mono text-[11px] text-white"
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code}
              </option>
            ))}
          </select>
        ) : (
          <span dir="ltr" className="font-mono text-[11px] text-copper-amber">
            {row.role?.code ?? row.roleCode}
          </span>
        ),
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
          label={row.mfaEnabled ? 'ON' : 'OFF'}
        />
      ),
    },
    {
      key: 'actions',
      header: messages.dashboard.actionsCol,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          {row.status === 'ACTIVE' ? (
            <button
              type="button"
              onClick={() => setConfirmState({ type: 'status', target: row, nextStatus: 'SUSPENDED' })}
              className="inline-flex h-7 items-center gap-1 rounded border border-copper-glow/60 px-2 text-[10px] font-semibold text-copper-amber"
            >
              <ShieldAlert className="h-3 w-3" />
              <span>{messages.admin.suspendUser}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmState({ type: 'status', target: row, nextStatus: 'ACTIVE' })}
              className="inline-flex h-7 items-center gap-1 rounded border border-emerald-500/50 px-2 text-[10px] font-semibold text-emerald-300"
            >
              <UserCheck className="h-3 w-3" />
              <span>{messages.admin.activateUser}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmState({ type: 'logout', target: row })}
            className="inline-flex h-7 items-center gap-1 rounded border border-line-dark px-2 text-[10px] text-ink-secondary hover:text-white"
          >
            <LogOut className="h-3 w-3" />
            <span>{messages.admin.forceLogout}</span>
          </button>
        </div>
      ),
    },
  ];

  return (
    <DashboardRoleGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER']} enforceAdminMfa>
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.admin.navUsers}</h2>
          <p className="text-xs text-ink-secondary">{messages.admin.usersSubtitle}</p>
        </div>

        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder={messages.dashboard.searchPlaceholder}
        >
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as UserStatusCode | '')}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          >
            <option value="">{messages.admin.allStatuses}</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="LOCKED">LOCKED</option>
            <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
          </select>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            dir="ltr"
            className="h-10 rounded-cta border border-line-dark bg-black px-3 font-mono text-xs text-white"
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

        {loading ? (
          <ListSkeleton rows={6} />
        ) : (
          <ResponsiveDataTable
            rows={users}
            columns={columns}
            emptyTitle={messages.admin.emptyUsersTitle}
            emptyDescription={messages.admin.emptyUsersDesc}
          />
        )}

        <ConfirmActionModal
          open={Boolean(confirmState)}
          title={
            confirmState?.type === 'logout'
              ? messages.admin.forceLogout
              : confirmState?.type === 'role'
                ? messages.admin.assignRoleTitle
                : confirmState?.nextStatus === 'SUSPENDED'
                  ? messages.admin.suspendUser
                  : messages.admin.activateUser
          }
          description={confirmState ? confirmState.target.email : ''}
          confirmLabel={messages.dashboard.confirmAction}
          requireReason
          busy={busy}
          danger={confirmState?.nextStatus !== 'ACTIVE'}
          onCancel={() => setConfirmState(null)}
          onConfirm={(reason) => void handleConfirm(reason)}
        />
      </div>
    </DashboardRoleGuard>
  );
}
