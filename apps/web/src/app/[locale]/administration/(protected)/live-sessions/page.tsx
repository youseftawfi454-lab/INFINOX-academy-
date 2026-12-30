'use client';

import React, { useCallback, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { administrationApi } from '@/portals/administration/api';
import { useLocale } from '@/lib/i18n/locale-context';
import type {
  AccountTierCode,
  AdminInstructorRecord,
  VideoAssetRecord,
} from '@/portals/administration/types';
import {
  ActionButton,
  PortalCard,
  PortalInput,
  PortalModal,
  PortalTable,
  ProblemAlert,
  StatusBadge,
} from '@/components/ui/StateBlocks';
import { formatSafeDate } from '@/lib/i18n/friendly-error';
import {
  Calendar,
  CheckCircle2,
  Edit3,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Video,
} from 'lucide-react';

type LiveSessionStatus = 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';

interface LiveSessionRow {
  id: string;
  titleAr: string;
  titleEn: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  capacity?: number;
  bookedCount?: number;
  waitlistCount?: number;
  startAt?: string | null;
  endAt?: string | null;
  requiredTier?: AccountTierCode;
  status?: LiveSessionStatus;
  instructorId?: string;
  instructor?: {
    id?: string;
    user?: { id?: string; fullName?: string; email?: string };
  } | null;
  recordingVideoAssetId?: string | null;
  recordingVideoAsset?: { id: string; title: string; status?: string } | null;
  _count?: { bookings?: number };
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatSessionTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return d.toISOString().slice(11, 16);
  }
}

function formatSessionStatusAr(status?: string): string {
  switch ((status || '').toUpperCase()) {
    case 'SCHEDULED':
      return 'مجدولة';
    case 'LIVE':
      return 'مباشرة الآن';
    case 'ENDED':
      return 'منتهية';
    case 'CANCELLED':
      return 'ملغاة';
    default:
      return 'غير محدد';
  }
}

export default function AdminLiveSessionsPage() {
  const { locale } = useLocale();
  const [sessions, setSessions] = useState<LiveSessionRow[]>([]);
  const [instructors, setInstructors] = useState<AdminInstructorRecord[]>([]);
  const [readyAssets, setReadyAssets] = useState<VideoAssetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<LiveSessionRow | null>(null);
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [instructorId, setInstructorId] = useState('');
  const [capacity, setCapacity] = useState(100);
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [requiredTier, setRequiredTier] = useState<AccountTierCode>('ACADEMY_FREE');
  const [status, setStatus] = useState<LiveSessionStatus>('SCHEDULED');
  const [formError, setFormError] = useState<string | null>(null);

  // Link Recording Modal
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [recordingSession, setRecordingSession] = useState<LiveSessionRow | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState('');

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<LiveSessionRow | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sessRes, instRes, assetsRes] = await Promise.all([
        administrationApi.listLiveSessions(),
        administrationApi.listInstructors().catch(() => ({ items: [] as AdminInstructorRecord[] })),
        administrationApi.listVideoAssets().catch(() => []),
      ]);
      const rows = Array.isArray(sessRes) ? sessRes : (sessRes.items ?? []);
      setSessions(rows as unknown as LiveSessionRow[]);
      setInstructors(Array.isArray(instRes?.items) ? instRes.items : []);
      const allAssets = Array.isArray(assetsRes) ? assetsRes : [];
      setReadyAssets(allAssets.filter((a) => a.status === 'ENCRYPTED'));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const openCreateModal = () => {
    setEditingSession(null);
    setTitleAr('');
    setTitleEn('');
    setDescriptionAr('');
    setDescriptionEn('');
    setInstructorId(instructors[0]?.id ?? '');
    setCapacity(100);
    setStartAt('');
    setEndAt('');
    setRequiredTier('ACADEMY_FREE');
    setStatus('SCHEDULED');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (s: LiveSessionRow) => {
    setEditingSession(s);
    setTitleAr(s.titleAr || '');
    setTitleEn(s.titleEn || '');
    setDescriptionAr(s.descriptionAr || '');
    setDescriptionEn(s.descriptionEn || '');
    setInstructorId(s.instructorId ?? s.instructor?.id ?? '');
    setCapacity(Number(s.capacity ?? 100));
    setStartAt(toDatetimeLocalValue(s.startAt));
    setEndAt(toDatetimeLocalValue(s.endAt));
    setRequiredTier(s.requiredTier ?? 'ACADEMY_FREE');
    setStatus(s.status ?? 'SCHEDULED');
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveSession = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setError(null);
    setNotice(null);

    if (!titleAr.trim() || !titleEn.trim() || !startAt) {
      setFormError('يرجى إدخال عنوان الجلسة بالعربية والإنجليزية وموعد البدء.');
      return;
    }

    const startDate = new Date(startAt);
    const endDate = endAt ? new Date(endAt) : new Date(startDate.getTime() + 60 * 60 * 1000);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setFormError('صيغة التاريخ أو الوقت غير صالحة.');
      return;
    }
    if (endDate <= startDate) {
      setFormError('يجب أن يكون وقت الانتهاء بعد وقت البدء.');
      return;
    }

    const safeCapacity = Math.max(1, Number(capacity) || 1);

    startTransition(async () => {
      try {
        if (editingSession) {
          await administrationApi.updateLiveSession(editingSession.id, {
            titleAr: titleAr.trim(),
            titleEn: titleEn.trim(),
            descriptionAr: descriptionAr.trim(),
            descriptionEn: descriptionEn.trim(),
            capacity: safeCapacity,
            startAt: startDate.toISOString(),
            endAt: endDate.toISOString(),
            requiredTier,
            status,
          });
          setNotice('تم تحديث بيانات المحاضرة بنجاح.');
        } else {
          await administrationApi.createLiveSession({
            ...(instructorId ? { instructorId } : {}),
            titleAr: titleAr.trim(),
            titleEn: titleEn.trim(),
            descriptionAr: descriptionAr.trim() || titleAr.trim(),
            descriptionEn: descriptionEn.trim() || titleEn.trim(),
            capacity: safeCapacity,
            startAt: startDate.toISOString(),
            endAt: endDate.toISOString(),
            requiredTier,
          });
          setNotice('تمت جدولة المحاضرة المباشرة بنجاح.');
        }
        setFormOpen(false);
        await fetchAll();
      } catch (err) {
        setError(err);
      }
    });
  };

  const openRecordModal = (s: LiveSessionRow) => {
    setRecordingSession(s);
    setSelectedAssetId(s.recordingVideoAssetId ?? s.recordingVideoAsset?.id ?? '');
    setRecordModalOpen(true);
  };

  const handleLinkRecording = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordingSession || !selectedAssetId) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await administrationApi.linkSessionRecording(recordingSession.id, {
          recordingVideoAssetId: selectedAssetId,
        });
        setRecordModalOpen(false);
        setRecordingSession(null);
        setSelectedAssetId('');
        setNotice('تم ربط تسجيل المحاضرة بنجاح.');
        await fetchAll();
      } catch (err) {
        setError(err);
      }
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await administrationApi.deleteLiveSession(deleteTarget.id);
        setDeleteTarget(null);
        setNotice('تم حذف الجلسة بنجاح.');
        await fetchAll();
      } catch (err) {
        setError(err);
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl sm:text-2xl font-bold text-portal-ink">
            <Video className="h-6 w-6 shrink-0 text-gold-cta" />
            <span>إدارة المحاضرات المباشرة</span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-portal-secondary">
            جدولة وتعديل المحاضرات التفاعلية، متابعة المقاعد، وربط التسجيلات المحمية للجلسات المنتهية.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ActionButton variant="secondary" onClick={() => void fetchAll()} disabled={loading || isPending}>
            <RefreshCw className={`h-3.5 w-3.5 ml-1.5 ${loading ? 'animate-spin' : ''}`} />
            تحديث
          </ActionButton>
          <ActionButton variant="gold" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5 ml-1.5" />
            جدولة جلسة جديدة
          </ActionButton>
        </div>
      </div>

      {error ? <ProblemAlert error={error} onRetry={() => void fetchAll()} /> : null}
      {notice ? (
        <div className="flex items-center gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      <PortalCard className="p-4 sm:p-6 space-y-4">
        {loading ? (
          <div className="py-10 text-center text-xs text-portal-muted">جاري تحميل المحاضرات...</div>
        ) : sessions.length === 0 ? (
          <div className="py-10 text-center text-xs text-portal-muted">
            لا توجد محاضرات مجدولة حاليًا. اضغط &quot;جدولة جلسة جديدة&quot; للبدء.
          </div>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {sessions.map((s) => {
                const booked = s.bookedCount ?? s._count?.bookings ?? 0;
                const maxCap = s.capacity ?? 0;
                const hasRecording = Boolean(s.recordingVideoAssetId || s.recordingVideoAsset?.id);
                const badgeTone =
                  s.status === 'LIVE' || s.status === 'SCHEDULED'
                    ? 'ACTIVE'
                    : s.status === 'CANCELLED'
                      ? 'SUSPENDED'
                      : 'DRAFT';
                return (
                  <div
                    key={s.id}
                    className="rounded-card border border-portal-border bg-portal-elevated/40 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-portal-ink">{s.titleAr}</div>
                        <div dir="ltr" className="text-[11px] text-portal-muted text-start mt-0.5">
                          {s.titleEn}
                        </div>
                      </div>
                      <StatusBadge status={badgeTone} label={formatSessionStatusAr(s.status)} />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-portal-secondary">
                      <div>
                        المحاضر:{' '}
                        {s.instructor?.user?.id ? (
                          <Link
                            href={`/${locale}/administration/users/${s.instructor.user.id}`}
                            className="font-semibold text-portal-ink hover:text-gold-cta hover:underline"
                          >
                            {s.instructor.user.fullName || 'غير محدد'}
                          </Link>
                        ) : (
                          s.instructor?.user?.fullName || 'غير محدد'
                        )}
                      </div>
                      <div>
                        المقاعد:{' '}
                        <span dir="ltr" className="font-mono font-semibold text-gold-cta">
                          {booked} / {maxCap}
                        </span>
                      </div>
                      <div className="col-span-2 flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-gold-cta shrink-0" />
                        <span>
                          {formatSafeDate(s.startAt, 'ar', '—')} • {formatSessionTime(s.startAt)} —{' '}
                          {formatSessionTime(s.endAt)}
                        </span>
                      </div>
                      <div className="col-span-2">
                        {hasRecording ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{s.recordingVideoAsset?.title || 'مرتبط ومحمّي'}</span>
                          </span>
                        ) : (
                          <span className="text-portal-muted">التسجيل: غير مربوط</span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-portal-border/60">
                      <button
                        type="button"
                        onClick={() => openEditModal(s)}
                        className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-2.5 text-[11px] font-semibold text-gold-cta"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>تعديل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openRecordModal(s)}
                        className="inline-flex h-8 items-center gap-1 rounded-cta border border-portal-border px-2.5 text-[11px] font-semibold text-portal-ink"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        <span>ربط تسجيل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(s)}
                        aria-label="حذف الجلسة"
                        className="inline-flex h-8 items-center gap-1 rounded-cta border border-red-500/40 bg-red-500/10 px-2.5 text-[11px] font-semibold text-red-500 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block">
              <PortalTable
                headers={[
                  'عنوان الجلسة',
                  'المحاضر',
                  'الموعد',
                  'المقاعد',
                  'التسجيل',
                  'الحالة',
                  'الإجراءات',
                ]}
              >
                {sessions.map((s) => {
                  const booked = s.bookedCount ?? s._count?.bookings ?? 0;
                  const maxCap = s.capacity ?? 0;
                  const hasRecording = Boolean(s.recordingVideoAssetId || s.recordingVideoAsset?.id);
                  const badgeTone =
                    s.status === 'LIVE' || s.status === 'SCHEDULED'
                      ? 'ACTIVE'
                      : s.status === 'CANCELLED'
                        ? 'SUSPENDED'
                        : 'DRAFT';
                  return (
                    <tr key={s.id} className="hover:bg-portal-elevated/50 transition-colors">
                      <td className="px-4 py-3 text-xs text-portal-ink min-w-[200px]">
                        <div className="font-semibold">{s.titleAr}</div>
                        <div dir="ltr" className="text-[11px] text-portal-muted text-start mt-0.5">
                          {s.titleEn}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-portal-secondary whitespace-nowrap">
                        {s.instructor?.user?.id ? (
                          <Link
                            href={`/${locale}/administration/users/${s.instructor.user.id}`}
                            className="font-semibold text-portal-ink hover:text-gold-cta hover:underline"
                          >
                            {s.instructor.user.fullName || 'غير محدد'}
                          </Link>
                        ) : (
                          s.instructor?.user?.fullName || 'غير محدد'
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-portal-secondary whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-gold-cta shrink-0" />
                          <span>{formatSafeDate(s.startAt, 'ar', '—')}</span>
                        </div>
                        <div className="text-[11px] text-portal-muted mt-0.5">
                          {formatSessionTime(s.startAt)} — {formatSessionTime(s.endAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <span dir="ltr" className="font-mono font-semibold text-gold-cta">
                          {booked} / {maxCap}
                        </span>
                        {typeof s.waitlistCount === 'number' && s.waitlistCount > 0 ? (
                          <div className="text-[10px] text-portal-muted">
                            انتظار: {s.waitlistCount}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        {hasRecording ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>{s.recordingVideoAsset?.title || 'مرتبط ومحمّي'}</span>
                          </span>
                        ) : (
                          <span className="text-portal-muted">غير مربوط</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={badgeTone} label={formatSessionStatusAr(s.status)} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-2.5 text-[11px] font-semibold text-gold-cta hover:bg-gold-cta/20 transition-colors"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openRecordModal(s)}
                            className="inline-flex h-8 items-center gap-1 rounded-cta border border-portal-border px-2.5 text-[11px] font-semibold text-portal-ink hover:border-gold-cta hover:text-gold-cta transition-colors"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            <span>ربط تسجيل</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(s)}
                            aria-label="حذف الجلسة"
                            className="inline-flex h-8 items-center gap-1 rounded-cta border border-red-500/40 bg-red-500/10 px-2.5 text-[11px] font-semibold text-red-500 dark:text-red-400 hover:bg-red-500/20 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>حذف</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </PortalTable>
            </div>
          </>
        )}
      </PortalCard>

      {/* Create / Edit Live Session Modal */}
      <PortalModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingSession ? 'تعديل المحاضرة المباشرة' : 'جدولة محاضرة مباشرة جديدة'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveSession} className="space-y-4">
          {formError ? (
            <div className="rounded-card border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-500 dark:text-red-300">
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                العنوان (عربي)
              </label>
              <PortalInput
                required
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                placeholder="جلسة التحليل الأسبوعي"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                العنوان (إنجليزي)
              </label>
              <PortalInput
                required
                dir="ltr"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="Weekly Live Market Analysis"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                الوصف (عربي)
              </label>
              <textarea
                rows={3}
                value={descriptionAr}
                onChange={(e) => setDescriptionAr(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                placeholder="نبذة قصيرة عن محاور المحاضرة"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                الوصف (إنجليزي)
              </label>
              <textarea
                dir="ltr"
                rows={3}
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                placeholder="Brief summary of session topics"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {!editingSession ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-portal-secondary">
                  المحاضر
                </label>
                <select
                  value={instructorId}
                  onChange={(e) => setInstructorId(e.target.value)}
                  className="h-[34px] w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                >
                  <option value="">تعيين تلقائي</option>
                  {instructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.user?.fullName || inst.id}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-portal-secondary">
                  حالة الجلسة
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as LiveSessionStatus)}
                  className="h-[34px] w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                >
                  <option value="SCHEDULED">مجدولة</option>
                  <option value="LIVE">مباشرة الآن</option>
                  <option value="ENDED">منتهية</option>
                  <option value="CANCELLED">ملغاة</option>
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                فئة الحساب المطلوبة
              </label>
              <select
                value={requiredTier}
                onChange={(e) => setRequiredTier(e.target.value as AccountTierCode)}
                className="h-[34px] w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="ACADEMY_FREE">مجاني (Academy Free)</option>
                <option value="DEMO_TRADER">تجريبي (Demo Trader)</option>
                <option value="LIVE_CLIENT">عميل حقيقي (Live Client)</option>
                <option value="VIP_CLIENT">VIP</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                وقت البدء
              </label>
              <PortalInput
                required
                type="datetime-local"
                dir="ltr"
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                وقت الانتهاء
              </label>
              <PortalInput
                type="datetime-local"
                dir="ltr"
                value={endAt}
                onChange={(e) => setEndAt(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                الحد الأقصى للمقاعد
              </label>
              <PortalInput
                type="number"
                min={1}
                max={5000}
                dir="ltr"
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setFormOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري الحفظ...' : editingSession ? 'حفظ التعديلات' : 'تأكيد الجدولة'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>

      {/* Link Protected Recording Modal */}
      <PortalModal
        isOpen={recordModalOpen}
        onClose={() => setRecordModalOpen(false)}
        title="ربط تسجيل المحاضرة"
      >
        <form onSubmit={handleLinkRecording} className="space-y-4">
          <p className="text-xs text-portal-secondary">
            اختر أحد الفيديوهات الجاهزة والمحمية لربطه بالجلسة{' '}
            <span className="font-semibold text-portal-ink">{recordingSession?.titleAr}</span>.
          </p>
          {readyAssets.length === 0 ? (
            <div className="rounded-card border border-gold-cta/30 bg-gold-cta/10 p-3 text-xs text-portal-ink">
              لا توجد فيديوهات جاهزة حاليًا. يمكنك رفع فيديو جديد من صفحة الكورسات أو حماية الفيديو أولًا.
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                اختر التسجيل الجاهز
              </label>
              <select
                required
                value={selectedAssetId}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="">-- اختر فيديو --</option>
                {readyAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({Math.max(1, Math.round((a.durationSeconds || 0) / 60))} دقيقة)
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setRecordModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton
              variant="gold"
              type="submit"
              disabled={isPending || !selectedAssetId || readyAssets.length === 0}
            >
              {isPending ? 'جاري الربط...' : 'حفظ الربط'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>

      {/* Delete Confirmation Modal */}
      <PortalModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="تأكيد حذف المحاضرة"
      >
        <div className="space-y-4">
          <p className="text-xs text-portal-secondary leading-relaxed">
            هل أنت متأكد من حذف المحاضرة{' '}
            <span className="font-bold text-portal-ink">&quot;{deleteTarget?.titleAr}&quot;</span>؟
            لا يمكن التراجع عن هذا الإجراء.
          </p>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setDeleteTarget(null)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="danger" onClick={handleConfirmDelete} disabled={isPending}>
              {isPending ? 'جاري الحذف...' : 'تأكيد الحذف'}
            </ActionButton>
          </div>
        </div>
      </PortalModal>
    </div>
  );
}
