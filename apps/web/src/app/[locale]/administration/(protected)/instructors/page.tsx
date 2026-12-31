'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ClipboardCheck,
  FileSignature,
  Plus,
  Star,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { AdminGuard } from '@/portals/administration/AdminGuard';
import { administrationApi } from '@/portals/administration/api';
import type {
  AdminInstructorRecord,
  AdminReviewsBundle,
  InstructorAttendanceRecord,
  InstructorComplianceCode,
  InstructorContractRecord,
  ReviewStatusCode,
} from '@/portals/administration/types';
import {
  ConfirmActionModal,
  FilterBar,
  KpiCard,
  PortalCardSkeleton,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/portals/shared/PortalLayoutPrimitives';

type InstructorsTab = 'directory' | 'contracts' | 'attendance' | 'reviews';

export default function AdministrationInstructorsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [tab, setTab] = useState<InstructorsTab>('directory');
  const [search, setSearch] = useState('');
  const [instructors, setInstructors] = useState<AdminInstructorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  // Create instructor form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newUserId, setNewUserId] = useState('');
  const [specialtyAr, setSpecialtyAr] = useState('');
  const [specialtyEn, setSpecialtyEn] = useState('');
  const [bioAr, setBioAr] = useState('');
  const [bioEn, setBioEn] = useState('');
  const [verifyOnCreate, setVerifyOnCreate] = useState(true);

  // Contracts state
  const [selectedInstructorId, setSelectedInstructorId] = useState('');
  const [contracts, setContracts] = useState<InstructorContractRecord[]>([]);
  const [contractTitle, setContractTitle] = useState('');
  const [revenueSharePct, setRevenueSharePct] = useState(25);
  const [fixedRetainerUsd, setFixedRetainerUsd] = useState(0);
  const [effectiveFrom, setEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [effectiveTo, setEffectiveTo] = useState('');
  const [termsNotes, setTermsNotes] = useState('');

  // Attendance state
  const [attendanceItems, setAttendanceItems] = useState<InstructorAttendanceRecord[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState<
    Array<{ complianceStatus: InstructorComplianceCode; count: number }>
  >([]);
  const [attendanceFilter, setAttendanceFilter] = useState<InstructorComplianceCode | ''>('');

  // Reviews state
  const [reviewsBundle, setReviewsBundle] = useState<AdminReviewsBundle>({
    courseReviews: [],
    instructorRatings: [],
  });
  const [reviewFilter, setReviewFilter] = useState<ReviewStatusCode | ''>('PENDING');
  const [moderateModal, setModerateModal] = useState<{
    kind: 'course' | 'instructor';
    id: string;
    nextStatus: ReviewStatusCode;
    label: string;
  } | null>(null);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await administrationApi.listInstructors(search || undefined);
      const list = res.items ?? [];
      setInstructors(list);
      if (list.length > 0 && !selectedInstructorId) {
        setSelectedInstructorId(list[0].id);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search, selectedInstructorId]);

  const loadContracts = useCallback(async () => {
    if (!selectedInstructorId) {
      setContracts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await administrationApi.listInstructorContracts(selectedInstructorId);
      setContracts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [selectedInstructorId]);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await administrationApi.getInstructorAttendanceReport({
        complianceStatus: attendanceFilter,
      });
      setAttendanceItems(res.items ?? []);
      setAttendanceSummary(res.summary ?? []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [attendanceFilter]);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await administrationApi.listReviewsForModeration({ status: reviewFilter });
      setReviewsBundle({
        courseReviews: res.courseReviews ?? [],
        instructorRatings: res.instructorRatings ?? [],
      });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [reviewFilter]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (tab === 'directory') {
        const res = await administrationApi.listInstructors(search || undefined);
        if (!active) return;
        const list = res.items ?? [];
        setInstructors(list);
        if (list.length > 0 && !selectedInstructorId) {
          setSelectedInstructorId(list[0].id);
        }
      } else if (tab === 'contracts') {
        const res = await administrationApi.listInstructors(search || undefined);
        if (!active) return;
        const list = res.items ?? [];
        setInstructors(list);
        const targetId = selectedInstructorId || list[0]?.id || '';
        if (targetId) {
          if (!selectedInstructorId) setSelectedInstructorId(targetId);
          const data = await administrationApi.listInstructorContracts(targetId);
          if (active) setContracts(Array.isArray(data) ? data : []);
        } else if (active) {
          setContracts([]);
        }
      } else if (tab === 'attendance') {
        const res = await administrationApi.getInstructorAttendanceReport({
          complianceStatus: attendanceFilter,
        });
        if (!active) return;
        setAttendanceItems(res.items ?? []);
        setAttendanceSummary(res.summary ?? []);
      } else {
        const res = await administrationApi.listReviewsForModeration({ status: reviewFilter });
        if (!active) return;
        setReviewsBundle({
          courseReviews: res.courseReviews ?? [],
          instructorRatings: res.instructorRatings ?? [],
        });
      }
      if (active) setError(null);
    };

    run()
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attendanceFilter, reviewFilter, search, selectedInstructorId, tab]);

  const handleCreateInstructor = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.createInstructor({
        userId: newUserId.trim(),
        specialtyAr: specialtyAr.trim(),
        specialtyEn: specialtyEn.trim(),
        bioAr: bioAr.trim(),
        bioEn: bioEn.trim(),
        isVerified: verifyOnCreate,
      });
      setShowCreateForm(false);
      setNewUserId('');
      setSpecialtyAr('');
      setSpecialtyEn('');
      setBioAr('');
      setBioEn('');
      setNotice(messages.dashboard.savedSuccess);
      await loadDirectory();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleInstructor = async (
    instructor: AdminInstructorRecord,
    patch: { isVerified?: boolean; isActive?: boolean },
  ) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.updateInstructor(instructor.id, patch);
      setNotice(messages.dashboard.savedSuccess);
      await loadDirectory();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInstructorId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.createInstructorContract(selectedInstructorId, {
        contractTitle: contractTitle.trim(),
        revenueSharePct: Number(revenueSharePct),
        fixedRetainerUsd: Number(fixedRetainerUsd),
        termsNotes: termsNotes.trim() || undefined,
        effectiveFrom: new Date(effectiveFrom).toISOString(),
        effectiveTo: effectiveTo ? new Date(effectiveTo).toISOString() : undefined,
        isActive: true,
      });
      setContractTitle('');
      setTermsNotes('');
      setEffectiveTo('');
      setNotice(messages.dashboard.savedSuccess);
      await loadContracts();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleContractActive = async (contract: InstructorContractRecord) => {
    setBusy(true);
    setError(null);
    try {
      await administrationApi.updateInstructorContract(contract.id, {
        isActive: !contract.isActive,
      });
      setNotice(messages.dashboard.savedSuccess);
      await loadContracts();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmModerateReview = async (reason: string) => {
    if (!moderateModal) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (moderateModal.kind === 'course') {
        await administrationApi.moderateCourseReview(
          moderateModal.id,
          moderateModal.nextStatus,
          reason,
        );
      } else {
        await administrationApi.moderateInstructorRating(
          moderateModal.id,
          moderateModal.nextStatus,
          reason,
        );
      }
      setModerateModal(null);
      setNotice(messages.dashboard.savedSuccess);
      await loadReviews();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const instructorColumns: DataColumn<AdminInstructorRecord>[] = [
    {
      key: 'name',
      header: messages.admin.userCol,
      sortable: true,
      sortValue: (row) => row.user.fullName,
      render: (row) => (
        <div>
          <Link
            href={`/${locale}/administration/users/${row.user.id}`}
            className="font-bold text-portal-ink hover:text-gold-cta hover:underline"
          >
            {row.user.fullName}
          </Link>
          {row.user.academyId ? (
            <p dir="ltr" className="ltr-code font-mono text-[10px] text-portal-muted">
              {row.user.academyId}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'specialty',
      header: messages.admin.specialtyCol,
      sortable: true,
      sortValue: (row) => (locale === 'ar' ? row.specialtyAr : row.specialtyEn),
      render: (row) => (
        <span className="text-xs text-portal-secondary">
          {locale === 'ar' ? row.specialtyAr : row.specialtyEn}
        </span>
      ),
    },
    {
      key: 'counts',
      header: locale === 'ar' ? 'الأداء والشهادات' : 'Performance & Certs',
      sortable: true,
      sortValue: (row) => row.metrics?.certificatesIssuedCount ?? row._count?.courses ?? 0,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="rounded border border-portal-border bg-portal-elevated px-2 py-0.5 font-semibold text-portal-ink">
            {row._count?.courses ?? 0} {locale === 'ar' ? 'كورس' : 'courses'}
          </span>
          <span className="rounded border border-portal-border bg-portal-elevated px-2 py-0.5 text-portal-secondary">
            {row.metrics?.studentsCount ?? 0} {locale === 'ar' ? 'طالب' : 'students'}
          </span>
          <span className="rounded border border-gold-cta/40 bg-gold-cta/10 px-2 py-0.5 font-semibold text-gold-cta">
            {row.metrics?.certificatesIssuedCount ?? 0}{' '}
            {locale === 'ar'
              ? `شهادة (لـ ${row.metrics?.certifiedStudentsCount ?? 0} طالب)`
              : `certs (${row.metrics?.certifiedStudentsCount ?? 0})`}
          </span>
          <span dir="ltr" className="font-mono text-gold-cta">
            {row.metrics?.averageCourseRating !== null &&
            row.metrics?.averageCourseRating !== undefined
              ? `★ ${row.metrics.averageCourseRating} (${row.metrics.courseReviewsCount})`
              : '—'}
          </span>
        </div>
      ),
    },
    {
      key: 'verified',
      header: messages.dashboard.statusCol,
      render: (row) => (
        <div className="flex flex-wrap gap-1.5">
          <StatusBadge
            status={row.isVerified ? 'VERIFIED' : 'PENDING'}
            label={row.isVerified ? 'VERIFIED' : 'PENDING'}
          />
          <StatusBadge status={row.isActive === false ? 'SUSPENDED' : 'ACTIVE'} />
        </div>
      ),
    },
    {
      key: 'actions',
      header: messages.dashboard.actionsCol,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={`/${locale}/administration/users/${row.user.id}`}
            className="inline-flex h-7 items-center gap-1 rounded border border-gold-cta/60 bg-gold-cta/10 px-2.5 text-[10px] font-bold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
          >
            <span>{locale === 'ar' ? 'ملف 360°' : '360° Profile'}</span>
          </Link>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleToggleInstructor(row, { isVerified: !row.isVerified })}
            className="inline-flex h-7 items-center gap-1 rounded border border-gold-cta/60 px-2.5 text-[10px] font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold disabled:opacity-40"
          >
            <UserCheck className="h-3 w-3" />
            <span>{row.isVerified ? 'Unverify' : 'Verify'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleToggleInstructor(row, { isActive: row.isActive === false })}
            className="inline-flex h-7 items-center gap-1 rounded border border-portal-border px-2.5 text-[10px] font-semibold text-portal-secondary hover:border-copper-glow hover:text-portal-ink"
          >
            <span>{row.isActive === false ? messages.admin.activateUser : messages.admin.suspendUser}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedInstructorId(row.id);
              setTab('contracts');
            }}
            className="inline-flex h-7 items-center gap-1 rounded border border-portal-border px-2.5 text-[10px] font-semibold text-portal-ink hover:border-gold-cta"
          >
            <FileSignature className="h-3 w-3" />
            <span>{messages.admin.tabContracts}</span>
          </button>
        </div>
      ),
    },
  ];

  const attendanceColumns: DataColumn<InstructorAttendanceRecord>[] = [
    {
      key: 'instructor',
      header: messages.admin.navInstructors,
      render: (row) => (
        <div>
          {row.instructor?.user.id ? (
            <Link
              href={`/${locale}/administration/users/${row.instructor.user.id}`}
              className="font-bold text-portal-ink hover:text-gold-cta hover:underline"
            >
              {row.instructor.user.fullName}
            </Link>
          ) : (
            <p className="font-bold text-portal-ink">{row.instructor?.user.fullName ?? row.instructorId}</p>
          )}
          {row.instructor?.user.academyId ? (
            <p dir="ltr" className="ltr-code font-mono text-[10px] text-portal-muted">
              {row.instructor.user.academyId}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'session',
      header: messages.instructor.sessionTitleCol,
      render: (row) => (
        <span className="text-xs text-portal-secondary">
          {row.liveSession
            ? locale === 'ar'
              ? row.liveSession.titleAr
              : row.liveSession.titleEn
            : row.liveSessionId}
        </span>
      ),
    },
    {
      key: 'duration',
      header: messages.instructor.durationLabel,
      render: (row) => (
        <span dir="ltr" className="font-mono text-xs text-portal-ink">
          {row.durationMinutes ?? 0} min
        </span>
      ),
    },
    {
      key: 'compliance',
      header: messages.dashboard.statusCol,
      render: (row) => (
        <StatusBadge
          status={
            row.complianceStatus === 'ON_TIME' || row.complianceStatus === 'EXCUSED'
              ? 'ACTIVE'
              : row.complianceStatus === 'LATE'
                ? 'PENDING'
                : 'FAILED'
          }
          label={row.complianceStatus}
        />
      ),
    },
  ];

  const tabItems: Array<{ key: InstructorsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'directory', label: messages.admin.tabInstructors, icon: UserCheck },
    { key: 'contracts', label: messages.admin.tabContracts, icon: FileSignature },
    { key: 'attendance', label: messages.admin.tabAttendance, icon: ClipboardCheck },
    { key: 'reviews', label: messages.admin.tabReviews, icon: Star },
  ];

  const sumCount = (code: InstructorComplianceCode) =>
    attendanceSummary.find((s) => s.complianceStatus === code)?.count ?? 0;

  return (
    <AdminGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER']}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-portal-ink">{messages.admin.navInstructors}</h2>
            <p className="text-xs text-portal-secondary">{messages.admin.instructorsSubtitle}</p>
          </div>
          {tab === 'directory' ? (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
            >
              <Plus className="h-4 w-4" />
              <span>{messages.admin.addInstructorBtn}</span>
            </button>
          ) : null}
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-portal-border pb-3">
          {tabItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex h-9 items-center gap-2 rounded-cta border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-gold-cta bg-portal-accentSurface text-gold-cta'
                    : 'border-portal-border bg-portal-card text-portal-secondary hover:text-portal-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {error ? <ProblemAlert error={error} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
            {notice}
          </div>
        ) : null}

        {/* TAB 1: DIRECTORY */}
        {tab === 'directory' ? (
          <div className="space-y-4">
            {showCreateForm ? (
              <form
                onSubmit={(e) => void handleCreateInstructor(e)}
                className="rounded-card border border-copper-core/50 bg-portal-card p-5 space-y-4"
              >
                <h3 className="text-sm font-bold text-portal-ink">{messages.admin.addInstructorBtn}</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={newUserId}
                    onChange={(e) => setNewUserId(e.target.value)}
                    placeholder="Target User UUID (v4)"
                    className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none sm:col-span-2"
                  />
                  <input
                    type="text"
                    required
                    value={specialtyAr}
                    onChange={(e) => setSpecialtyAr(e.target.value)}
                    placeholder="التخصص بالعربية"
                    className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={specialtyEn}
                    onChange={(e) => setSpecialtyEn(e.target.value)}
                    placeholder="Specialty in English"
                    className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    required
                    value={bioAr}
                    onChange={(e) => setBioAr(e.target.value)}
                    placeholder="السيرة المختصرة بالعربية"
                    className="rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                  <textarea
                    rows={2}
                    required
                    dir="ltr"
                    value={bioEn}
                    onChange={(e) => setBioEn(e.target.value)}
                    placeholder="Instructor bio in English"
                    className="rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-portal-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={verifyOnCreate}
                    onChange={(e) => setVerifyOnCreate(e.target.checked)}
                    className="accent-gold-cta"
                  />
                  <span>Approve & Verify Immediately</span>
                </label>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(false)}
                    className="h-9 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-secondary"
                  >
                    {messages.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-9 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
                  >
                    {messages.common.save}
                  </button>
                </div>
              </form>
            ) : null}

            <FilterBar
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder={messages.dashboard.searchPlaceholder}
            />

            {loading && instructors.length === 0 ? (
              <PortalCardSkeleton rows={4} />
            ) : (
              <ResponsiveDataTable
                rows={instructors}
                columns={instructorColumns}
                isUpdating={loading}
                emptyTitle={messages.admin.emptyInstructorsTitle}
                emptyDescription={messages.admin.emptyInstructorsDesc}
              />
            )}
          </div>
        ) : null}

        {/* TAB 2: CONTRACTS */}
        {tab === 'contracts' ? (
          <div className="space-y-5">
            <div className="rounded-card border border-portal-border bg-portal-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-portal-ink">{messages.portalFeatures.contractsTitle}</h3>
                <select
                  value={selectedInstructorId}
                  onChange={(e) => setSelectedInstructorId(e.target.value)}
                  className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                >
                  {instructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.user.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <form onSubmit={(e) => void handleCreateContract(e)} className="grid gap-3 border-t border-portal-border pt-4 sm:grid-cols-2 lg:grid-cols-5">
                <input
                  type="text"
                  required
                  value={contractTitle}
                  onChange={(e) => setContractTitle(e.target.value)}
                  placeholder={messages.portalFeatures.contractsCreateBtn}
                  className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink sm:col-span-2"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  dir="ltr"
                  value={revenueSharePct}
                  onChange={(e) => setRevenueSharePct(Number(e.target.value))}
                  placeholder="Share %"
                  className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink"
                />
                <input
                  type="number"
                  min={0}
                  dir="ltr"
                  value={fixedRetainerUsd}
                  onChange={(e) => setFixedRetainerUsd(Number(e.target.value))}
                  placeholder="Retainer USD"
                  className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink"
                />
                <input
                  type="date"
                  required
                  dir="ltr"
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                  className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink"
                />
                <input
                  type="date"
                  dir="ltr"
                  value={effectiveTo}
                  onChange={(e) => setEffectiveTo(e.target.value)}
                  className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink"
                />
                <input
                  type="text"
                  value={termsNotes}
                  onChange={(e) => setTermsNotes(e.target.value)}
                  placeholder="Terms notes (optional)"
                  className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink sm:col-span-3"
                />
                <button
                  type="submit"
                  disabled={busy || !selectedInstructorId}
                  className="inline-flex h-9 items-center justify-center rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                >
                  {messages.portalFeatures.contractsCreateBtn}
                </button>
              </form>
            </div>

            {loading ? (
              <PortalCardSkeleton rows={3} />
            ) : (
              <div className="space-y-3">
                {contracts.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-portal-border bg-portal-card p-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-portal-ink">{c.contractTitle}</p>
                        <StatusBadge status={c.isActive ? 'ACTIVE' : 'ARCHIVED'} />
                      </div>
                      <p dir="ltr" className="font-mono text-[11px] text-portal-secondary">
                        Share: {c.revenueSharePct}% • Retainer: ${c.fixedRetainerUsd} • Effective:{' '}
                        {c.effectiveFrom.slice(0, 10)}
                        {c.effectiveTo ? ` → ${c.effectiveTo.slice(0, 10)}` : ''}
                      </p>
                      {c.termsNotes ? <p className="text-portal-muted">{c.termsNotes}</p> : null}
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleContractActive(c)}
                      className="h-8 rounded-cta border border-portal-border px-3 font-semibold text-portal-ink hover:border-gold-cta"
                    >
                      {c.isActive ? messages.admin.suspendUser : messages.admin.activateUser}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {/* TAB 3: LIVE ATTENDANCE COMPLIANCE */}
        {tab === 'attendance' ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-4">
              <KpiCard label="ON_TIME" value={sumCount('ON_TIME')} icon={CheckCircle2} accent="emerald" ltrValue />
              <KpiCard label="LATE" value={sumCount('LATE')} icon={ClipboardCheck} accent="gold" ltrValue />
              <KpiCard label="ABSENT" value={sumCount('ABSENT')} icon={XCircle} accent="copper" ltrValue />
              <KpiCard label="EXCUSED" value={sumCount('EXCUSED')} icon={UserCheck} accent="neutral" ltrValue />
            </div>

            <div className="flex justify-end">
              <select
                value={attendanceFilter}
                onChange={(e) => setAttendanceFilter(e.target.value as InstructorComplianceCode | '')}
                dir="ltr"
                className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink"
              >
                <option value="">ALL COMPLIANCE</option>
                <option value="ON_TIME">ON_TIME</option>
                <option value="LATE">LATE</option>
                <option value="ABSENT">ABSENT</option>
                <option value="EXCUSED">EXCUSED</option>
              </select>
            </div>

            {loading && attendanceItems.length === 0 ? (
              <PortalCardSkeleton rows={4} />
            ) : (
              <ResponsiveDataTable
                rows={attendanceItems}
                columns={attendanceColumns}
                isUpdating={loading}
                emptyTitle={messages.portalFeatures.attendanceTitle}
                emptyDescription={messages.portalFeatures.attendanceSubtitle}
              />
            )}
          </div>
        ) : null}

        {/* TAB 4: REVIEWS MODERATION */}
        {tab === 'reviews' ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-portal-secondary">{messages.portalFeatures.reviewsSubtitle}</p>
              <select
                value={reviewFilter}
                onChange={(e) => setReviewFilter(e.target.value as ReviewStatusCode | '')}
                dir="ltr"
                className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink"
              >
                <option value="">ALL REVIEWS</option>
                <option value="PENDING">PENDING</option>
                <option value="APPROVED">APPROVED</option>
                <option value="HIDDEN">HIDDEN</option>
              </select>
            </div>

            {loading ? (
              <PortalCardSkeleton rows={4} />
            ) : (
              <div className="grid gap-6 lg:grid-cols-2">
                {/* Course Reviews */}
                <section className="space-y-3">
                  <h3 className="text-sm font-bold text-portal-ink">{messages.instructor.navCourses}</h3>
                  {reviewsBundle.courseReviews.length === 0 ? (
                    <div className="rounded-card border border-portal-border bg-portal-card p-6 text-center text-xs text-portal-muted">
                      {messages.admin.allStatuses}
                    </div>
                  ) : (
                    reviewsBundle.courseReviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-card border border-portal-border bg-portal-card p-4 space-y-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-portal-ink">
                              {rev.course
                                ? locale === 'ar'
                                  ? rev.course.titleAr
                                  : rev.course.titleEn
                                : rev.courseId}
                            </p>
                            <p className="text-[11px] text-portal-muted">
                              {(rev.student ?? rev.user)?.id ? (
                                <Link
                                  href={`/${locale}/administration/users/${(rev.student ?? rev.user)!.id}`}
                                  className="hover:text-gold-cta hover:underline"
                                >
                                  {(rev.student ?? rev.user)?.fullName ?? 'Student'}
                                </Link>
                              ) : (
                                (rev.student ?? rev.user)?.fullName ?? 'Student'
                              )}{' '}
                              •{' '}
                              <span dir="ltr" className="font-mono text-gold-cta">
                                ★ {rev.rating}/5
                              </span>
                            </p>
                          </div>
                          <StatusBadge
                            status={
                              rev.status === 'APPROVED'
                                ? 'APPROVED'
                                : rev.status === 'HIDDEN'
                                  ? 'ARCHIVED'
                                  : 'PENDING'
                            }
                            label={rev.status}
                          />
                        </div>
                        {rev.comment ? <p className="text-portal-secondary">{rev.comment}</p> : null}
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setModerateModal({
                                kind: 'course',
                                id: rev.id,
                                nextStatus: 'APPROVED',
                                label: messages.portalFeatures.reviewsApproveBtn,
                              })
                            }
                            className="h-7 rounded border border-emerald-500/50 px-2.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                          >
                            {messages.portalFeatures.reviewsApproveBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setModerateModal({
                                kind: 'course',
                                id: rev.id,
                                nextStatus: 'HIDDEN',
                                label: messages.portalFeatures.reviewsHideBtn,
                              })
                            }
                            className="h-7 rounded border border-copper-glow/60 px-2.5 text-[10px] font-semibold text-portal-accentInk"
                          >
                            {messages.portalFeatures.reviewsHideBtn}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </section>

                {/* Instructor Ratings */}
                <section className="space-y-3">
                  <h3 className="text-sm font-bold text-portal-ink">{messages.admin.navInstructors}</h3>
                  {reviewsBundle.instructorRatings.length === 0 ? (
                    <div className="rounded-card border border-portal-border bg-portal-card p-6 text-center text-xs text-portal-muted">
                      {messages.admin.allStatuses}
                    </div>
                  ) : (
                    reviewsBundle.instructorRatings.map((rat) => (
                      <div
                        key={rat.id}
                        className="rounded-card border border-portal-border bg-portal-card p-4 space-y-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-portal-ink">
                              {rat.instructor?.user.id ? (
                                <Link
                                  href={`/${locale}/administration/users/${rat.instructor.user.id}`}
                                  className="hover:text-gold-cta hover:underline"
                                >
                                  {rat.instructor.user.fullName}
                                </Link>
                              ) : (
                                rat.instructor?.user.fullName ?? rat.instructorId
                              )}
                            </p>
                            <p className="text-[11px] text-portal-muted">
                              {(rat.student ?? rat.user)?.id ? (
                                <Link
                                  href={`/${locale}/administration/users/${(rat.student ?? rat.user)!.id}`}
                                  className="hover:text-gold-cta hover:underline"
                                >
                                  {(rat.student ?? rat.user)?.fullName ?? 'Student'}
                                </Link>
                              ) : (
                                (rat.student ?? rat.user)?.fullName ?? 'Student'
                              )}{' '}
                              •{' '}
                              <span dir="ltr" className="font-mono text-gold-cta">
                                ★ {rat.rating}/5
                              </span>
                            </p>
                          </div>
                          <StatusBadge
                            status={
                              rat.status === 'APPROVED'
                                ? 'APPROVED'
                                : rat.status === 'HIDDEN'
                                  ? 'ARCHIVED'
                                  : 'PENDING'
                            }
                            label={rat.status}
                          />
                        </div>
                        {rat.comment ? <p className="text-portal-secondary">{rat.comment}</p> : null}
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setModerateModal({
                                kind: 'instructor',
                                id: rat.id,
                                nextStatus: 'APPROVED',
                                label: messages.portalFeatures.reviewsApproveBtn,
                              })
                            }
                            className="h-7 rounded border border-emerald-500/50 px-2.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                          >
                            {messages.portalFeatures.reviewsApproveBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setModerateModal({
                                kind: 'instructor',
                                id: rat.id,
                                nextStatus: 'HIDDEN',
                                label: messages.portalFeatures.reviewsHideBtn,
                              })
                            }
                            className="h-7 rounded border border-copper-glow/60 px-2.5 text-[10px] font-semibold text-portal-accentInk"
                          >
                            {messages.portalFeatures.reviewsHideBtn}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </section>
              </div>
            )}
          </div>
        ) : null}

        <ConfirmActionModal
          open={Boolean(moderateModal)}
          title={moderateModal?.label ?? ''}
          description={moderateModal ? `Status → ${moderateModal.nextStatus}` : ''}
          confirmLabel={messages.dashboard.confirmAction}
          requireReason
          busy={busy}
          danger={moderateModal?.nextStatus === 'HIDDEN'}
          onCancel={() => setModerateModal(null)}
          onConfirm={(reason) => void handleConfirmModerateReview(reason)}
        />
      </div>
    </AdminGuard>
  );
}
