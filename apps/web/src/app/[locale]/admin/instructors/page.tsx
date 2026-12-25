'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { Loader2, Plus } from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import {
  FilterBar,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { adminDashboardApi } from '@/lib/api/dashboard-services';
import type { InstructorRecord } from '@/lib/api/dashboard-types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminInstructorsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [instructors, setInstructors] = useState<InstructorRecord[]>([]);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [userId, setUserId] = useState('');
  const [specialtyAr, setSpecialtyAr] = useState('');
  const [specialtyEn, setSpecialtyEn] = useState('');
  const [bioAr, setBioAr] = useState('');
  const [bioEn, setBioEn] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminDashboardApi.listInstructors(search || undefined);
      setInstructors(res.items ?? []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await adminDashboardApi.createInstructor({
        userId: userId.trim(),
        specialtyAr: specialtyAr.trim(),
        specialtyEn: specialtyEn.trim(),
        bioAr: bioAr.trim(),
        bioEn: bioEn.trim(),
      });
      setShowCreate(false);
      setUserId('');
      setSpecialtyAr('');
      setSpecialtyEn('');
      setBioAr('');
      setBioEn('');
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const columns: DataColumn<InstructorRecord>[] = [
    {
      key: 'name',
      header: messages.admin.userCol,
      render: (row) => (
        <div>
          <p className="font-bold text-white">{row.user.fullName}</p>
          <p dir="ltr" className="font-mono text-[10px] text-ink-muted">
            {row.user.email ?? row.userId}
          </p>
        </div>
      ),
    },
    {
      key: 'specialty',
      header: messages.admin.specialtyCol,
      render: (row) => (
        <span className="text-ink-secondary">
          {locale === 'ar' ? row.specialtyAr : row.specialtyEn}
        </span>
      ),
    },
    {
      key: 'courses',
      header: messages.admin.navCourses,
      render: (row) => (
        <span dir="ltr" className="font-mono text-gold-cta">
          {row._count?.courses ?? 0}
        </span>
      ),
    },
    {
      key: 'status',
      header: messages.dashboard.statusCol,
      render: (row) => <StatusBadge status={row.user.status ?? 'ACTIVE'} />,
    },
  ];

  return (
    <DashboardRoleGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER']} enforceAdminMfa>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">{messages.admin.navInstructors}</h2>
            <p className="text-xs text-ink-secondary">{messages.admin.instructorsSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold"
          >
            <Plus className="h-4 w-4" />
            <span>{messages.admin.addInstructorBtn}</span>
          </button>
        </div>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}

        {showCreate ? (
          <form onSubmit={handleCreate} className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-3">
            <input
              type="text"
              required
              dir="ltr"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder="User UUID"
              className="h-10 w-full rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
            />
            <div className="grid gap-3 md:grid-cols-2">
              <input
                type="text"
                required
                value={specialtyAr}
                onChange={(e) => setSpecialtyAr(e.target.value)}
                placeholder={messages.instructor.titleArPlaceholder}
                className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
              />
              <input
                type="text"
                required
                dir="ltr"
                value={specialtyEn}
                onChange={(e) => setSpecialtyEn(e.target.value)}
                placeholder={messages.instructor.titleEnPlaceholder}
                className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
              />
              <textarea
                rows={2}
                required
                value={bioAr}
                onChange={(e) => setBioAr(e.target.value)}
                placeholder={messages.instructor.descArPlaceholder}
                className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
              />
              <textarea
                rows={2}
                required
                dir="ltr"
                value={bioEn}
                onChange={(e) => setBioEn(e.target.value)}
                placeholder={messages.instructor.descEnPlaceholder}
                className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>{messages.dashboard.saveChanges}</span>
            </button>
          </form>
        ) : null}

        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder={messages.dashboard.searchPlaceholder}
        />

        {loading ? (
          <ListSkeleton rows={4} />
        ) : (
          <ResponsiveDataTable
            rows={instructors}
            columns={columns}
            emptyTitle={messages.admin.emptyInstructorsTitle}
            emptyDescription={messages.admin.emptyInstructorsDesc}
          />
        )}
      </div>
    </DashboardRoleGuard>
  );
}
