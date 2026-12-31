'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpCircle,
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  getTableRowTransitionProps,
  getTableSortLayoutTransition,
} from '@/components/dashboard/table-motion';
import { ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { useLocale } from '@/lib/i18n/locale-context';
import { downloadCsv } from '@/lib/security/csv-export';
import { administrationApi } from '@/portals/administration/api';
import { useAdminAuth } from '@/portals/administration/auth-context';
import type {
  AccountTierCode,
  AdminUserOverviewRecord,
  UserStatusCode,
} from '@/portals/administration/types';
import { PortalCardSkeleton, StatusBadge } from '@/portals/shared/PortalLayoutPrimitives';

type ProfileTab =
  | 'overview'
  | 'subscriptions'
  | 'reports'
  | 'security'
  | 'notifications'
  | 'courses'
  | 'permissions'
  | 'audit';

export function AdminUser360View({ userId }: { userId: string }) {
  const { locale, dir, messages } = useLocale();
  const { user: currentUser } = useAdminAuth();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const sortLayoutTransition = getTableSortLayoutTransition(shouldReduceMotion);
  const t = messages.user360;

  const [data, setData] = useState<AdminUserOverviewRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<ProfileTab>('overview');
  const [busy, setBusy] = useState(false);

  // Edit Profile form
  const [fullName, setFullName] = useState('');
  const [phoneMasked, setPhoneMasked] = useState('');
  const [preferredLocale, setPreferredLocale] = useState<'ar' | 'en'>('ar');
  const [certDisplay, setCertDisplay] = useState<'FULL_NAME' | 'FIRST_NAME_INITIAL'>('FULL_NAME');
  const [bioAr, setBioAr] = useState('');
  const [bioEn, setBioEn] = useState('');
  const [specialtyAr, setSpecialtyAr] = useState('');
  const [specialtyEn, setSpecialtyEn] = useState('');

  // Tier modal
  const [tierModalOpen, setTierModalOpen] = useState(false);
  const [selectedTier, setSelectedTier] = useState<AccountTierCode>('ACADEMY_FREE');
  const [tierExpiry, setTierExpiry] = useState('');
  const [tierReason, setTierReason] = useState('');

  // Status / Force Logout modal
  const [statusModal, setStatusModal] = useState<{
    kind: 'status' | 'logout';
    nextStatus?: UserStatusCode;
  } | null>(null);
  const [statusReason, setStatusReason] = useState('');

  // Notification / Action Request modal
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [notifKind, setNotifKind] = useState<'NOTIFICATION' | 'ACTION_REQUEST'>('NOTIFICATION');
  const [notifType, setNotifType] = useState('SYSTEM');
  const [notifTitleAr, setNotifTitleAr] = useState('');
  const [notifTitleEn, setNotifTitleEn] = useState('');
  const [notifBodyAr, setNotifBodyAr] = useState('');
  const [notifBodyEn, setNotifBodyEn] = useState('');
  const [notifActionPath, setNotifActionPath] = useState('');

  const hydrateForm = useCallback((overview: AdminUserOverviewRecord) => {
    setFullName(overview.user.fullName);
    setPhoneMasked(overview.user.phoneMasked ?? '');
    setPreferredLocale(overview.user.preferredLocale);
    setCertDisplay(overview.user.certificateDisplayMode);
    setSelectedTier(overview.user.accountTier.code);
    if (overview.instructor) {
      setBioAr(overview.instructor.profile.bioAr);
      setBioEn(overview.instructor.profile.bioEn);
      setSpecialtyAr(overview.instructor.profile.specialtyAr);
      setSpecialtyEn(overview.instructor.profile.specialtyEn);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await administrationApi.getUserOverview(userId);
      setData(overview);
      hydrateForm(overview);
    } catch (err) {
      setError(err);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [hydrateForm, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-4">
        <p className="text-xs text-portal-muted">{t.loading}</p>
        <PortalCardSkeleton rows={5} />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-4">
        <Link
          href={`/${locale}/administration/users`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold-cta hover:underline"
        >
          {dir === 'rtl' ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
          <span>{t.backToUsers}</span>
        </Link>
        <ProblemAlert error={error} onRetry={load} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-portal-muted">{t.notFound}</p>
      </div>
    );
  }

  const target = data.user;
  const roleCode = target.role.code;
  const isStudent = roleCode === 'STUDENT';
  const isInstructor = Boolean(data.instructor) || roleCode === 'INSTRUCTOR';
  const isStaff = !isStudent && !isInstructor;
  const isTargetSuperAdmin = roleCode === 'SUPER_ADMIN';
  const isActorSuperAdmin = currentUser?.roleCode === 'SUPER_ADMIN';
  const isSelf = currentUser?.id === target.id;
  const canManagePrivileged = !isTargetSuperAdmin || isActorSuperAdmin;
  const canEdit =
    (currentUser?.roleCode === 'SUPER_ADMIN' || currentUser?.roleCode === 'ACADEMY_MANAGER') &&
    canManagePrivileged;
  const canSendNotification =
    (currentUser?.roleCode === 'SUPER_ADMIN' ||
      currentUser?.roleCode === 'ACADEMY_MANAGER' ||
      currentUser?.roleCode === 'CONTENT_EDITOR') &&
    canManagePrivileged;

  const initials = target.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase();

  const availableTabs: Array<{ key: ProfileTab; label: string }> = isInstructor
    ? [
        { key: 'overview', label: t.tabOverview },
        { key: 'courses', label: t.tabCourses },
        { key: 'reports', label: t.tabReports },
        { key: 'notifications', label: t.tabNotifications },
        { key: 'security', label: t.tabSecurity },
      ]
    : isStaff
      ? [
          { key: 'overview', label: t.tabOverview },
          { key: 'permissions', label: t.tabPermissions },
          { key: 'audit', label: t.tabAudit },
          { key: 'security', label: t.tabSecurity },
        ]
      : [
          { key: 'overview', label: t.tabOverview },
          { key: 'subscriptions', label: t.tabSubscriptions },
          { key: 'reports', label: t.tabReports },
          { key: 'security', label: t.tabSecurity },
          { key: 'notifications', label: t.tabNotifications },
        ];

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.updateUserProfile(target.id, {
        fullName: fullName.trim(),
        phoneMasked: phoneMasked.trim() || null,
        preferredLocale,
        certificateDisplayMode: certDisplay,
        ...(data.instructor
          ? {
              bioAr: bioAr.trim(),
              bioEn: bioEn.trim(),
              specialtyAr: specialtyAr.trim(),
              specialtyEn: specialtyEn.trim(),
            }
          : {}),
      });
      setNotice(t.profileSaved);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmTier = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || tierReason.trim().length < 5) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.updateUserTier(target.id, {
        tierCode: selectedTier,
        reason: tierReason.trim(),
        expiresAt: tierExpiry ? new Date(tierExpiry).toISOString() : null,
      });
      setTierModalOpen(false);
      setTierReason('');
      setTierExpiry('');
      setNotice(t.tierUpdated);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmStatusOrLogout = async (e: FormEvent) => {
    e.preventDefault();
    if (!statusModal || statusReason.trim().length < 5) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (statusModal.kind === 'logout') {
        await administrationApi.forceLogoutUser(target.id, statusReason.trim());
        setNotice(t.sessionsRevoked);
      } else if (statusModal.nextStatus) {
        await administrationApi.updateUserStatus(
          target.id,
          statusModal.nextStatus,
          statusReason.trim(),
        );
        setNotice(t.statusUpdated);
      }
      setStatusModal(null);
      setStatusReason('');
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeSession = async (familyId: string) => {
    if (!canEdit) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.revokeUserSession(target.id, familyId);
      setNotice(t.sessionRevoked);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleSendNotification = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSendNotification) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await administrationApi.sendDirectNotification({
        userId: target.id,
        kind: notifKind,
        type: notifType,
        titleAr: notifTitleAr.trim(),
        titleEn: notifTitleEn.trim(),
        bodyAr: notifBodyAr.trim(),
        bodyEn: notifBodyEn.trim(),
        actionPath: notifKind === 'ACTION_REQUEST' ? notifActionPath.trim() || null : null,
      });
      setNotifModalOpen(false);
      setNotifTitleAr('');
      setNotifTitleEn('');
      setNotifBodyAr('');
      setNotifBodyEn('');
      setNotifActionPath('');
      setNotice(t.notificationSent);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    if (isInstructor && data.instructor) {
      downloadCsv(
        `instructor-report-${target.academyId}.csv`,
        ['Course', 'Status', 'Required Tier', 'Students'],
        data.instructor.courses.map((c) => [
          locale === 'ar' ? c.titleAr : c.titleEn,
          c.publishStatus,
          c.requiredTier,
          c.studentsCount,
        ]),
      );
      return;
    }

    if (isStaff) {
      downloadCsv(
        `staff-audit-${target.academyId}.csv`,
        ['Timestamp', 'Action', 'Entity', 'Severity', 'Reason'],
        data.auditActivity.map((a) => [
          a.createdAt,
          a.action,
          `${a.entityType}:${a.entityId ?? ''}`,
          a.severity,
          a.reason ?? '',
        ]),
      );
      return;
    }

    downloadCsv(
      `student-report-${target.academyId}.csv`,
      ['Type', 'Item', 'Status', 'Metric', 'Date'],
      [
        ...data.enrollments.map((e) => [
          'COURSE',
          locale === 'ar' ? e.course.titleAr : e.course.titleEn,
          e.completedAt ? 'COMPLETED' : 'IN_PROGRESS',
          `${Math.round(e.progressPercent)}%`,
          e.enrolledAt,
        ]),
        ...data.quizAttempts.map((q) => [
          'QUIZ',
          locale === 'ar' ? q.quiz.titleAr : q.quiz.titleEn,
          q.status,
          q.scorePercent !== null ? `${Math.round(q.scorePercent)}%` : '—',
          q.submittedAt ?? q.startedAt,
        ]),
        ...data.certificates.map((c) => [
          'CERTIFICATE',
          locale === 'ar' ? c.course.titleAr : c.course.titleEn,
          c.revokedAt ? 'REVOKED' : 'VALID',
          c.serialCode,
          c.issuedAt,
        ]),
      ],
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/${locale}/administration/users`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gold-cta hover:underline"
        >
          {dir === 'rtl' ? <ArrowRight className="h-3.5 w-3.5" /> : <ArrowLeft className="h-3.5 w-3.5" />}
          <span>{t.backToUsers}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border bg-portal-card px-3 text-xs font-semibold text-portal-ink hover:border-gold-cta"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{t.printReport}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border bg-portal-card px-3 text-xs font-semibold text-portal-ink hover:border-gold-cta"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.exportCsv}</span>
          </button>
        </div>
      </div>

      {error ? <ProblemAlert error={error} /> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Header Profile Card */}
      <section className="rounded-card border border-portal-border bg-portal-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-gold-cta/40 bg-gold-cta/10 text-xl font-black text-gold-cta">
              {initials || 'U'}
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-black text-portal-ink">{target.fullName}</h1>
                <StatusBadge status={target.status} />
                <TierBadge tier={target.accountTier.code} />
                <span dir="ltr" className="rounded border border-portal-border bg-portal-elevated px-2 py-0.5 font-mono text-[10px] font-bold text-portal-accentInk">
                  {roleCode}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-portal-secondary">
                <span dir="ltr" className="font-mono">{target.email}</span>
                <span dir="ltr" className="font-mono text-portal-accentInk">{target.academyId}</span>
                {target.phoneMasked ? (
                  <span dir="ltr" className="font-mono">{target.phoneMasked}</span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold ${target.emailVerifiedAt ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'}`}>
                  {target.emailVerifiedAt ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                  {target.emailVerifiedAt ? t.verified : t.unverified}
                </span>
                <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold ${target.mfaEnabled ? 'bg-emerald-500/15 text-emerald-500' : 'bg-portal-elevated text-portal-muted'}`}>
                  <ShieldCheck className="h-3 w-3" />
                  {target.mfaEnabled ? t.mfaOn : t.mfaOff}
                </span>
                <span className="text-portal-muted">
                  {t.lastLogin}:{' '}
                  <span dir="ltr" className="font-mono">
                    {target.lastLoginAt
                      ? new Date(target.lastLoginAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US')
                      : t.never}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {!canManagePrivileged ? (
            <span className="inline-flex items-center gap-1.5 rounded-cta border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-400">
              <Lock className="h-3.5 w-3.5" />
              <span>{t.protectedSuperAdmin}</span>
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setTab('overview')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border bg-portal-elevated px-3 text-xs font-semibold text-portal-ink hover:border-gold-cta"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{t.editProfile}</span>
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTier(target.accountTier.code);
                    setTierReason('');
                    setTierExpiry('');
                    setTierModalOpen(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-3 text-xs font-bold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
                >
                  <ArrowUpCircle className="h-3.5 w-3.5" />
                  <span>{t.changeTier}</span>
                </button>
              )}
              {canSendNotification && (
                <button
                  type="button"
                  onClick={() => setNotifModalOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-3.5 text-xs font-black text-ink-onGold hover:bg-gold-hover"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>{t.sendNotification}</span>
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusReason('');
                    setStatusModal({ kind: 'logout' });
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border px-3 text-xs font-semibold text-portal-secondary hover:border-gold-cta hover:text-portal-ink"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t.forceLogout}</span>
                </button>
              )}
              {canEdit && !isSelf && (
                <>
                  {target.status === 'ACTIVE' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setStatusReason('');
                          setStatusModal({ kind: 'status', nextStatus: 'SUSPENDED' });
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-copper-glow/60 px-3 text-xs font-semibold text-portal-accentInk hover:bg-portal-accentSurface"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        <span>{t.suspend}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStatusReason('');
                          setStatusModal({ kind: 'status', nextStatus: 'LOCKED' });
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-red-500/40 bg-red-500/10 px-3 text-xs font-semibold text-red-400 hover:bg-red-500/20"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>{t.cancelAccount}</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setStatusReason('');
                        setStatusModal({ kind: 'status', nextStatus: 'ACTIVE' });
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-emerald-500/50 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/20"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>{t.activate}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="grid gap-3 border-t border-portal-border pt-4 sm:grid-cols-2 lg:grid-cols-4">
          {isInstructor && data.instructor ? (
            <>
              <MiniStat label={t.tabCourses} value={`${data.instructor.courses.length}`} />
              <MiniStat
                label={t.studentsCount}
                value={`${data.instructor.courses.reduce((s, c) => s + c.studentsCount, 0)}`}
              />
              <MiniStat label={t.pendingEssays} value={`${data.instructor.pendingEssayAttemptsCount}`} />
              <MiniStat
                label={t.avgRating}
                value={data.instructor.ratingAvg !== null ? `${data.instructor.ratingAvg} / 5` : '—'}
              />
            </>
          ) : isStaff ? (
            <>
              <MiniStat label={t.tabPermissions} value={`${target.role.permissions.length}`} />
              <MiniStat label={t.tabAudit} value={`${data.auditActivity.length}`} />
              <MiniStat label={t.activeSessions} value={`${data.metrics.activeSessionsCount}`} />
              <MiniStat label={t.kycStatus} value={data.kycRecord?.status ?? '—'} />
            </>
          ) : (
            <>
              <MiniStat label={t.enrolledCourses} value={`${data.metrics.enrolledCoursesCount} (${data.metrics.averageCourseCompletion}%)`} />
              <MiniStat label={t.monthlyQuota} value={`${data.metrics.monthlyBookedSessionsCount} / ${target.accountTier.entitlement?.monthlyLiveSessionsLimit ?? '∞'}`} />
              <MiniStat label={t.certificates} value={`${data.metrics.certificatesCount}`} />
              <MiniStat label={t.loyalty} value={`${data.metrics.loyaltyBalance}`} />
            </>
          )}
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-portal-border pb-3 print:hidden">
        {availableTabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`inline-flex h-9 items-center rounded-cta border px-3.5 text-xs font-bold transition ${
              tab === item.key
                ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                : 'border-portal-border bg-portal-card text-portal-secondary hover:text-portal-ink'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW & EDIT */}
      {tab === 'overview' && (
        <section className="rounded-card border border-portal-border bg-portal-card p-6 space-y-5">
          <h2 className="text-base font-bold text-portal-ink">{t.tabOverview}</h2>
          <form onSubmit={(e) => void handleSaveProfile(e)} className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-xs font-semibold text-portal-secondary">
              <span>{t.fullName}</span>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-sm text-portal-ink disabled:opacity-60"
              />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-portal-secondary">
              <span>{t.phoneMasked}</span>
              <input
                type="text"
                dir="ltr"
                disabled={!canEdit}
                value={phoneMasked}
                onChange={(e) => setPhoneMasked(e.target.value)}
                placeholder="+971 ** *** 1234"
                className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-sm text-portal-ink disabled:opacity-60"
              />
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-portal-secondary">
              <span>{t.locale}</span>
              <select
                disabled={!canEdit}
                value={preferredLocale}
                onChange={(e) => setPreferredLocale(e.target.value as 'ar' | 'en')}
                className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-sm text-portal-ink disabled:opacity-60"
              >
                <option value="ar">العربية (RTL)</option>
                <option value="en">English (LTR)</option>
              </select>
            </label>
            <label className="grid gap-1.5 text-xs font-semibold text-portal-secondary">
              <span>{t.certificateDisplay}</span>
              <select
                disabled={!canEdit}
                value={certDisplay}
                onChange={(e) =>
                  setCertDisplay(e.target.value as 'FULL_NAME' | 'FIRST_NAME_INITIAL')
                }
                dir="ltr"
                className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink disabled:opacity-60"
              >
                <option value="FULL_NAME">FULL_NAME</option>
                <option value="FIRST_NAME_INITIAL">FIRST_NAME_INITIAL</option>
              </select>
            </label>

            {data.instructor && (
              <>
                <label className="grid gap-1.5 text-xs font-semibold text-portal-secondary">
                  <span>{t.specialtyAr}</span>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={specialtyAr}
                    onChange={(e) => setSpecialtyAr(e.target.value)}
                    className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-sm text-portal-ink disabled:opacity-60"
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-portal-secondary">
                  <span>{t.specialtyEn}</span>
                  <input
                    type="text"
                    dir="ltr"
                    disabled={!canEdit}
                    value={specialtyEn}
                    onChange={(e) => setSpecialtyEn(e.target.value)}
                    className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 text-sm text-portal-ink disabled:opacity-60"
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-portal-secondary">
                  <span>{t.bioAr}</span>
                  <textarea
                    rows={3}
                    disabled={!canEdit}
                    value={bioAr}
                    onChange={(e) => setBioAr(e.target.value)}
                    className="rounded-cta border border-portal-border bg-portal-input p-3 text-sm text-portal-ink disabled:opacity-60"
                  />
                </label>
                <label className="grid gap-1.5 text-xs font-semibold text-portal-secondary">
                  <span>{t.bioEn}</span>
                  <textarea
                    rows={3}
                    dir="ltr"
                    disabled={!canEdit}
                    value={bioEn}
                    onChange={(e) => setBioEn(e.target.value)}
                    className="rounded-cta border border-portal-border bg-portal-input p-3 text-sm text-portal-ink disabled:opacity-60"
                  />
                </label>
              </>
            )}

            {canEdit && (
              <div className="sm:col-span-2 flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex h-10 items-center rounded-cta bg-gold-cta px-6 text-xs font-black text-ink-onGold hover:bg-gold-hover disabled:opacity-60"
                >
                  {busy ? t.saving : t.saveChanges}
                </button>
              </div>
            )}
          </form>
        </section>
      )}

      {/* TAB: SUBSCRIPTIONS & QUOTAS (Student) */}
      {tab === 'subscriptions' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-portal-ink">{t.entitlements}</h3>
            <div className="flex flex-wrap items-center gap-2">
              <TierBadge tier={target.accountTier.code} />
              <span dir="ltr" className="font-mono text-[11px] text-portal-muted">
                {target.tierSource}
              </span>
            </div>
            {target.accountTier.entitlement && (
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded border border-portal-border p-2.5">
                  <dt className="text-portal-muted">{t.monthlyQuota}</dt>
                  <dd dir="ltr" className="mt-1 font-mono font-bold text-portal-ink">
                    {data.metrics.monthlyBookedSessionsCount} /{' '}
                    {target.accountTier.entitlement.monthlyLiveSessionsLimit ?? '∞'}
                  </dd>
                </div>
                <div className="rounded border border-portal-border p-2.5">
                  <dt className="text-portal-muted">{t.maxDevices}</dt>
                  <dd dir="ltr" className="mt-1 font-mono font-bold text-portal-ink">
                    {target.accountTier.entitlement.maxConcurrentVideoDevices}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-portal-ink">{t.fxboStatus}</h3>
            {data.fxboLink ? (
              <dl className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <dt className="text-portal-muted">FXBO ID</dt>
                  <dd dir="ltr" className="font-mono font-bold text-portal-ink">
                    {data.fxboLink.fxboClientId ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-portal-muted">Type / Status</dt>
                  <dd dir="ltr" className="font-mono font-semibold text-portal-accentInk">
                    {data.fxboLink.tradingAccountType} / {data.fxboLink.accountStatus}
                  </dd>
                </div>
                <div>
                  <dt className="text-portal-muted">{t.kycStatus}</dt>
                  <dd dir="ltr" className="font-mono font-semibold text-portal-ink">
                    {data.kycRecord?.status ?? data.fxboLink.kycSyncStatus ?? 'NOT_STARTED'}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-xs text-portal-muted">{t.notLinked}</p>
            )}
          </section>

          <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3 lg:col-span-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-portal-ink">
              <BookOpen className="h-4 w-4 text-gold-cta" />
              <span>{t.enrolledCourses}</span>
            </h3>
            {data.enrollments.length === 0 ? (
              <p className="text-xs text-portal-muted">{t.noRecords}</p>
            ) : (
              <LayoutGroup id="user360-enrollments">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-portal-border text-portal-muted">
                      <th className="py-2 text-start">Course</th>
                      <th className="py-2 text-start">Tier</th>
                      <th className="py-2 text-start">Progress</th>
                      <th className="py-2 text-start">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence initial={true}>
                      {data.enrollments.map((e, idx) => {
                        const rowMotion = getTableRowTransitionProps(idx, 'filter', shouldReduceMotion);
                        return (
                          <motion.tr
                            key={e.id}
                            layout="position"
                            initial={rowMotion.initial}
                            animate={rowMotion.animate}
                            exit={rowMotion.exit}
                            transition={{ ...rowMotion.transition, layout: sortLayoutTransition }}
                            className="border-b border-portal-border/50 will-change-transform transition-colors hover:bg-portal-elevated/40"
                          >
                            <td className="py-2.5 font-semibold text-portal-ink">
                              {locale === 'ar' ? e.course.titleAr : e.course.titleEn}
                            </td>
                            <td dir="ltr" className="py-2.5 font-mono text-portal-secondary">
                              {e.course.requiredTier}
                            </td>
                            <td dir="ltr" className="py-2.5 font-mono font-bold text-gold-cta">
                              {Math.round(e.progressPercent)}%
                            </td>
                            <td className="py-2.5">
                              <StatusBadge status={e.completedAt ? 'ACTIVE' : 'PENDING'} />
                            </td>
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
              </LayoutGroup>
            )}
          </section>

          <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3 lg:col-span-2">
            <h3 className="text-sm font-bold text-portal-ink">{t.liveBookings}</h3>
            {data.sessionBookings.length === 0 ? (
              <p className="text-xs text-portal-muted">{t.noRecords}</p>
            ) : (
              <LayoutGroup id="user360-bookings">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-portal-border text-portal-muted">
                      <th className="py-2 text-start">Session</th>
                      <th className="py-2 text-start">Start</th>
                      <th className="py-2 text-start">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence initial={true}>
                      {data.sessionBookings.map((b, idx) => {
                        const rowMotion = getTableRowTransitionProps(idx, 'filter', shouldReduceMotion);
                        return (
                          <motion.tr
                            key={b.id}
                            layout="position"
                            initial={rowMotion.initial}
                            animate={rowMotion.animate}
                            exit={rowMotion.exit}
                            transition={{ ...rowMotion.transition, layout: sortLayoutTransition }}
                            className="border-b border-portal-border/50 will-change-transform transition-colors hover:bg-portal-elevated/40"
                          >
                            <td className="py-2.5 font-semibold text-portal-ink">
                              {locale === 'ar' ? b.liveSession.titleAr : b.liveSession.titleEn}
                            </td>
                            <td dir="ltr" className="py-2.5 font-mono text-portal-muted">
                              {new Date(b.liveSession.startAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US')}
                            </td>
                            <td className="py-2.5">
                              <StatusBadge status={b.status} />
                            </td>
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
              </LayoutGroup>
            )}
          </section>
        </div>
      )}

      {/* TAB: COURSES (Instructor) */}
      {tab === 'courses' && data.instructor && (
        <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-4">
          <h3 className="text-sm font-bold text-portal-ink">{t.tabCourses}</h3>
          {data.instructor.courses.length === 0 ? (
            <p className="text-xs text-portal-muted">{t.noRecords}</p>
          ) : (
            <LayoutGroup id="user360-courses">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-portal-border text-portal-muted">
                    <th className="py-2 text-start">Course</th>
                    <th className="py-2 text-start">Status</th>
                    <th className="py-2 text-start">Tier</th>
                    <th className="py-2 text-start">{t.studentsCount}</th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={true}>
                    {data.instructor.courses.map((c, idx) => {
                      const rowMotion = getTableRowTransitionProps(idx, 'filter', shouldReduceMotion);
                      return (
                        <motion.tr
                          key={c.id}
                          layout="position"
                          initial={rowMotion.initial}
                          animate={rowMotion.animate}
                          exit={rowMotion.exit}
                          transition={{ ...rowMotion.transition, layout: sortLayoutTransition }}
                          className="border-b border-portal-border/50 will-change-transform transition-colors hover:bg-portal-elevated/40"
                        >
                          <td className="py-2.5 font-semibold text-portal-ink">
                            {locale === 'ar' ? c.titleAr : c.titleEn}
                          </td>
                          <td className="py-2.5">
                            <StatusBadge status={c.publishStatus} />
                          </td>
                          <td dir="ltr" className="py-2.5 font-mono text-portal-secondary">
                            {c.requiredTier}
                          </td>
                          <td dir="ltr" className="py-2.5 font-mono font-bold text-gold-cta">
                            {c.studentsCount}
                          </td>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
            </LayoutGroup>
          )}
        </section>
      )}

      {/* TAB: REPORTS */}
      {tab === 'reports' && (
        <div className="space-y-6">
          {isInstructor && data.instructor ? (
            <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-portal-ink">
                <ClipboardCheck className="h-4 w-4 text-gold-cta" />
                <span>{t.pendingEssays}</span>
              </h3>
              {data.instructor.pendingEssayAttempts.length === 0 ? (
                <p className="text-xs text-portal-muted">{t.noRecords}</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {data.instructor.pendingEssayAttempts.map((a) => (
                    <li
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-portal-border bg-portal-elevated p-3"
                    >
                      <div>
                        <Link
                          href={`/${locale}/administration/users/${a.studentId}`}
                          className="font-bold text-gold-cta hover:underline"
                        >
                          {a.studentName}
                        </Link>
                        <p className="text-portal-secondary">
                          {locale === 'ar' ? a.quizTitleAr : a.quizTitleEn}
                        </p>
                      </div>
                      <Link
                        href={`/${locale}/administration/quizzes`}
                        className="rounded border border-gold-cta/50 px-2.5 py-1 font-semibold text-gold-cta"
                      >
                        Open
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <>
              <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-portal-ink">
                  <FileText className="h-4 w-4 text-gold-cta" />
                  <span>{t.quizAttempts}</span>
                </h3>
                {data.quizAttempts.length === 0 ? (
                  <p className="text-xs text-portal-muted">{t.noRecords}</p>
                ) : (
                  <LayoutGroup id="user360-quizzes">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-portal-border text-portal-muted">
                          <th className="py-2 text-start">Quiz</th>
                          <th className="py-2 text-start">Status</th>
                          <th className="py-2 text-start">Score</th>
                          <th className="py-2 text-start">Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        <AnimatePresence initial={true}>
                          {data.quizAttempts.map((q, idx) => {
                            const rowMotion = getTableRowTransitionProps(idx, 'filter', shouldReduceMotion);
                            return (
                              <motion.tr
                                key={q.id}
                                layout="position"
                                initial={rowMotion.initial}
                                animate={rowMotion.animate}
                                exit={rowMotion.exit}
                                transition={{ ...rowMotion.transition, layout: sortLayoutTransition }}
                                className="border-b border-portal-border/50 will-change-transform transition-colors hover:bg-portal-elevated/40"
                              >
                                <td className="py-2.5 font-semibold text-portal-ink">
                                  {locale === 'ar' ? q.quiz.titleAr : q.quiz.titleEn}
                                </td>
                                <td className="py-2.5">
                                  <StatusBadge status={q.status} />
                                </td>
                                <td dir="ltr" className="py-2.5 font-mono font-bold text-gold-cta">
                                  {q.scorePercent !== null ? `${Math.round(q.scorePercent)}%` : '—'}
                                </td>
                                <td dir="ltr" className="py-2.5 font-mono text-portal-muted">
                                  {new Date(q.submittedAt ?? q.startedAt).toLocaleDateString('en-US')}
                                </td>
                              </motion.tr>
                            );
                          })}
                        </AnimatePresence>
                      </tbody>
                    </table>
                  </div>
                  </LayoutGroup>
                )}
              </section>

              <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-portal-ink">
                  <Award className="h-4 w-4 text-gold-cta" />
                  <span>{t.certificates}</span>
                </h3>
                {data.certificates.length === 0 ? (
                  <p className="text-xs text-portal-muted">{t.noRecords}</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {data.certificates.map((c) => (
                      <li
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-portal-border bg-portal-elevated p-3"
                      >
                        <div>
                          <p className="font-bold text-portal-ink">
                            {locale === 'ar' ? c.course.titleAr : c.course.titleEn}
                          </p>
                          <p dir="ltr" className="font-mono text-[11px] text-portal-accentInk">
                            {c.serialCode}
                          </p>
                        </div>
                        <StatusBadge status={c.revokedAt ? 'REVOKED' : 'VALID'} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-portal-ink">
                  {t.loyalty}: <span dir="ltr" className="font-mono text-gold-cta">{data.loyalty.balance}</span>
                </h3>
                {data.loyalty.ledger.length === 0 ? (
                  <p className="text-xs text-portal-muted">{t.noRecords}</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {data.loyalty.ledger.map((l) => (
                      <li key={l.id} className="flex items-center justify-between border-b border-portal-border/40 py-2">
                        <span className="text-portal-secondary">{l.eventType} {l.note ? `— ${l.note}` : ''}</span>
                        <span dir="ltr" className="font-mono font-bold text-gold-cta">
                          {l.pointsDelta >= 0 ? `+${l.pointsDelta}` : l.pointsDelta}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB: SECURITY & SESSIONS */}
      {tab === 'security' && (
        <div className="space-y-6">
          <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-portal-ink">
              <KeyRound className="h-4 w-4 text-gold-cta" />
              <span>{t.activeSessions}</span>
            </h3>
            {data.security.activeRefreshSessions.length === 0 ? (
              <p className="text-xs text-portal-muted">{t.noRecords}</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {data.security.activeRefreshSessions.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-portal-border bg-portal-elevated p-3"
                  >
                    <div>
                      <p dir="ltr" className="font-mono font-bold text-portal-ink">
                        {s.portalType} • {s.deviceLabel || 'Web / Device'}
                      </p>
                      <p dir="ltr" className="font-mono text-[10px] text-portal-muted">
                        Expires: {new Date(s.expiresAt).toLocaleString('en-US')}
                      </p>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRevokeSession(s.familyId)}
                        className="inline-flex h-7 items-center gap-1 rounded border border-red-500/40 bg-red-500/10 px-2.5 text-[10px] font-semibold text-red-400 hover:bg-red-500/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{t.revokeSession}</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-portal-ink">{t.videoIncidents}</h3>
            {data.security.videoIncidents.length === 0 ? (
              <p className="text-xs text-portal-muted">{t.noRecords}</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {data.security.videoIncidents.map((inc) => (
                  <li
                    key={inc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-portal-border bg-portal-elevated p-3"
                  >
                    <div>
                      <p dir="ltr" className="font-mono font-bold text-portal-ink">{inc.incidentType}</p>
                      <p className="text-[11px] text-portal-muted">{inc.videoAsset?.title ?? '—'}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={inc.severity} />
                      <StatusBadge status={inc.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* TAB: NOTIFICATIONS */}
      {tab === 'notifications' && (
        <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-portal-ink">{t.tabNotifications}</h3>
            {canSendNotification && (
              <button
                type="button"
                onClick={() => setNotifModalOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-cta bg-gold-cta px-3 text-xs font-black text-ink-onGold"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>{t.sendNotification}</span>
              </button>
            )}
          </div>
          {data.notifications.length === 0 ? (
            <p className="text-xs text-portal-muted">{t.noRecords}</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {data.notifications.map((n) => (
                <li key={n.id} className="rounded border border-portal-border bg-portal-elevated p-3.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                          n.kind === 'ACTION_REQUEST'
                            ? 'bg-gold-cta text-ink-onGold'
                            : 'border border-portal-border text-portal-secondary'
                        }`}
                      >
                        {n.kind === 'ACTION_REQUEST' ? t.notifKindAction : t.notifKindNotification}
                      </span>
                      <span className="font-bold text-portal-ink">
                        {locale === 'ar' ? n.titleAr : n.titleEn}
                      </span>
                    </div>
                    <span dir="ltr" className="font-mono text-[10px] text-portal-muted">
                      {new Date(n.createdAt).toLocaleString('en-US')}
                    </span>
                  </div>
                  <p className="text-portal-secondary">{locale === 'ar' ? n.bodyAr : n.bodyEn}</p>
                  {n.actionPath && (
                    <p dir="ltr" className="font-mono text-[10px] text-portal-accentInk">
                      {n.actionPath}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* TAB: ROLE & PERMISSIONS (Staff) */}
      {tab === 'permissions' && (
        <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-portal-ink">{t.tabPermissions}</h3>
          <p dir="ltr" className="font-mono text-xs font-bold text-gold-cta">{roleCode}</p>
          <div className="flex flex-wrap gap-1.5">
            {target.role.permissions.length === 0 ? (
              <p className="text-xs text-portal-muted">{t.noRecords}</p>
            ) : (
              target.role.permissions.map((perm) => (
                <span
                  key={perm}
                  dir="ltr"
                  className="rounded border border-portal-border bg-portal-elevated px-2.5 py-1 font-mono text-[11px] text-portal-ink"
                >
                  {perm}
                </span>
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB: AUDIT ACTIVITY (Staff) */}
      {tab === 'audit' && (
        <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-portal-ink">{t.tabAudit}</h3>
          {data.auditActivity.length === 0 ? (
            <p className="text-xs text-portal-muted">{t.noRecords}</p>
          ) : (
            <LayoutGroup id="user360-audit">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-portal-border text-portal-muted">
                    <th className="py-2 text-start">Time</th>
                    <th className="py-2 text-start">Action</th>
                    <th className="py-2 text-start">Severity</th>
                    <th className="py-2 text-start">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={true}>
                    {data.auditActivity.map((a, idx) => {
                      const rowMotion = getTableRowTransitionProps(idx, 'filter', shouldReduceMotion);
                      return (
                        <motion.tr
                          key={a.id}
                          layout="position"
                          initial={rowMotion.initial}
                          animate={rowMotion.animate}
                          exit={rowMotion.exit}
                          transition={{ ...rowMotion.transition, layout: sortLayoutTransition }}
                          className="border-b border-portal-border/50 will-change-transform transition-colors hover:bg-portal-elevated/40"
                        >
                          <td dir="ltr" className="py-2.5 font-mono text-[11px] text-portal-muted">
                            {new Date(a.createdAt).toLocaleString('en-US')}
                          </td>
                          <td dir="ltr" className="py-2.5 font-mono font-bold text-portal-ink">
                            {a.action}
                          </td>
                          <td className="py-2.5">
                            <StatusBadge status={a.severity} />
                          </td>
                          <td className="py-2.5 text-portal-secondary">{a.reason ?? '—'}</td>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
            </LayoutGroup>
          )}
        </section>
      )}

      {/* TIER MODAL */}
      {tierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <form onSubmit={(e) => void handleConfirmTier(e)} className="w-full max-w-md space-y-4 rounded-card border border-portal-border bg-portal-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-portal-ink">{t.confirmTitleTier}</h3>
              <button type="button" onClick={() => setTierModalOpen(false)} className="text-portal-muted hover:text-portal-ink">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded border border-gold-cta/30 bg-gold-cta/10 p-3 text-xs">
              <span className="font-bold text-portal-ink">{t.currentTier}: </span>
              <span dir="ltr" className="font-mono text-gold-cta">{target.accountTier.code}</span>
              <span className="mx-2 text-portal-muted">→</span>
              <span className="font-bold text-portal-ink">{t.newTier}: </span>
              <span dir="ltr" className="font-mono font-black text-gold-cta">{selectedTier}</span>
            </div>
            <label className="grid gap-1 text-xs font-semibold text-portal-secondary">
              <span>{t.newTier}</span>
              <select
                dir="ltr"
                value={selectedTier}
                onChange={(e) => setSelectedTier(e.target.value as AccountTierCode)}
                className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink"
              >
                {data.availableTiers.map((tier) => (
                  <option key={tier.id} value={tier.code}>
                    {tier.code} — {locale === 'ar' ? tier.nameAr : tier.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-portal-secondary">
              <span>{t.overrideExpiry}</span>
              <input
                type="datetime-local"
                dir="ltr"
                value={tierExpiry}
                onChange={(e) => setTierExpiry(e.target.value)}
                className="h-10 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-portal-secondary">
              <span>{t.reasonLabel}</span>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={500}
                value={tierReason}
                onChange={(e) => setTierReason(e.target.value)}
                className="rounded-cta border border-portal-border bg-portal-input p-3 text-xs text-portal-ink"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTierModalOpen(false)} className="h-9 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-secondary">
                {t.cancel}
              </button>
              <button type="submit" disabled={busy || tierReason.trim().length < 5} className="h-9 rounded-cta bg-gold-cta px-5 text-xs font-black text-ink-onGold disabled:opacity-50">
                {t.confirm}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* STATUS / FORCE LOGOUT MODAL */}
      {statusModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <form onSubmit={(e) => void handleConfirmStatusOrLogout(e)} className="w-full max-w-md space-y-4 rounded-card border border-portal-border bg-portal-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-portal-ink">
                {statusModal.kind === 'logout' ? t.confirmTitleLogout : t.confirmTitleStatus}
              </h3>
              <button type="button" onClick={() => setStatusModal(null)} className="text-portal-muted hover:text-portal-ink">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-portal-secondary">
              <span dir="ltr" className="font-mono font-bold text-portal-ink">{target.email}</span>
              {statusModal.nextStatus ? ` → ${statusModal.nextStatus}` : ''}
            </p>
            {statusModal.nextStatus === 'LOCKED' && (
              <p className="rounded border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-400">
                {t.cancelNotice}
              </p>
            )}
            <label className="grid gap-1 text-xs font-semibold text-portal-secondary">
              <span>{t.reasonLabel}</span>
              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={500}
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                className="rounded-cta border border-portal-border bg-portal-input p-3 text-xs text-portal-ink"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setStatusModal(null)} className="h-9 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-secondary">
                {t.cancel}
              </button>
              <button type="submit" disabled={busy || statusReason.trim().length < 5} className="h-9 rounded-cta bg-gold-cta px-5 text-xs font-black text-ink-onGold disabled:opacity-50">
                {t.confirm}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SEND NOTIFICATION / ACTION REQUEST MODAL */}
      {notifModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <form onSubmit={(e) => void handleSendNotification(e)} className="w-full max-w-lg space-y-3 rounded-card border border-portal-border bg-portal-card p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-portal-ink">{t.sendNotification}</h3>
              <button type="button" onClick={() => setNotifModalOpen(false)} className="text-portal-muted hover:text-portal-ink">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold text-portal-secondary">
                <span>{t.notifKind}</span>
                <select
                  value={notifKind}
                  onChange={(e) => setNotifKind(e.target.value as 'NOTIFICATION' | 'ACTION_REQUEST')}
                  className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink"
                >
                  <option value="NOTIFICATION">{t.notifKindNotification}</option>
                  <option value="ACTION_REQUEST">{t.notifKindAction}</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-portal-secondary">
                <span>{t.notifType}</span>
                <select
                  dir="ltr"
                  value={notifType}
                  onChange={(e) => setNotifType(e.target.value)}
                  className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink"
                >
                  <option value="SYSTEM">SYSTEM</option>
                  <option value="COURSE">COURSE</option>
                  <option value="LIVE_SESSION">LIVE_SESSION</option>
                  <option value="KYC_UPDATE">KYC_UPDATE</option>
                  <option value="SUPPORT_TICKET">SUPPORT_TICKET</option>
                  <option value="SECURITY_ALERT">SECURITY_ALERT</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold text-portal-secondary">
                <span>{t.titleAr}</span>
                <input required minLength={2} maxLength={200} value={notifTitleAr} onChange={(e) => setNotifTitleAr(e.target.value)} className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-portal-secondary">
                <span>{t.titleEn}</span>
                <input required minLength={2} maxLength={200} dir="ltr" value={notifTitleEn} onChange={(e) => setNotifTitleEn(e.target.value)} className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-portal-secondary sm:col-span-2">
                <span>{t.bodyAr}</span>
                <textarea required minLength={3} maxLength={2000} rows={2} value={notifBodyAr} onChange={(e) => setNotifBodyAr(e.target.value)} className="rounded-cta border border-portal-border bg-portal-input p-2.5 text-xs text-portal-ink" />
              </label>
              <label className="grid gap-1 text-xs font-semibold text-portal-secondary sm:col-span-2">
                <span>{t.bodyEn}</span>
                <textarea required minLength={3} maxLength={2000} rows={2} dir="ltr" value={notifBodyEn} onChange={(e) => setNotifBodyEn(e.target.value)} className="rounded-cta border border-portal-border bg-portal-input p-2.5 text-xs text-portal-ink" />
              </label>
              {notifKind === 'ACTION_REQUEST' && (
                <label className="grid gap-1 text-xs font-semibold text-portal-secondary sm:col-span-2">
                  <span>{t.actionPath}</span>
                  <input
                    dir="ltr"
                    value={notifActionPath}
                    onChange={(e) => setNotifActionPath(e.target.value)}
                    placeholder={isInstructor ? '/instructors/security' : '/clients/settings'}
                    className="h-9 rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink"
                  />
                </label>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setNotifModalOpen(false)} className="h-9 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-secondary">
                {t.cancel}
              </button>
              <button type="submit" disabled={busy} className="h-9 rounded-cta bg-gold-cta px-5 text-xs font-black text-ink-onGold disabled:opacity-50">
                {t.send}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-cta border border-portal-border bg-portal-elevated p-3">
      <p className="text-[11px] font-medium text-portal-muted">{label}</p>
      <p dir="ltr" className="mt-1 font-mono text-sm font-black text-portal-ink">
        {value}
      </p>
    </div>
  );
}
