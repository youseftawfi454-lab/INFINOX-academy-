'q-disable-ssr';
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { instructorsApi } from '@/portals/instructors/api';
import type { InstructorLiveSessionRecord } from '@/portals/instructors/types';
import {
  ActionButton,
  StatusBadge,
  PortalCard,
  PortalTable,
  PortalInput,
  PortalModal,
} from '@/components/ui/StateBlocks';
import {
  Radio,
  Plus,
  Users,
  ShieldCheck,
  Calendar,
  Link as LinkIcon,
} from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';

export default function InstructorLiveSessionsPage() {
  const { locale } = useLocale();
  const [sessions, setSessions] = useState<InstructorLiveSessionRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Scheduling Modal
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [startAt, setStartAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [maxSeats, setMaxSeats] = useState(100);
  const [requiredTierCode, setRequiredTierCode] = useState('LIVE_CLIENT');
  const [isPendingSchedule, startScheduleTransition] = useTransition();

  // Attendance Modal
  const [attendanceModalOpen, setAttendanceModalOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<InstructorLiveSessionRecord | null>(null);
  const [isPendingAttendance, startAttendanceTransition] = useTransition();

  // Link Recording Modal
  const [recordingModalOpen, setRecordingModalOpen] = useState(false);
  const [recordingVideoAssetId, setRecordingVideoAssetId] = useState('');
  const [isPendingRecording, startRecordingTransition] = useTransition();

  const fetchSessions = () => {
    instructorsApi
      .listMyLiveSessions()
      .then((res) => {
        setSessions(res || []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'فشل تحميل جلسات البث المباشر.');
      });
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  const handleCreateSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleAr.trim() || !titleEn.trim() || !startAt) return;

    startScheduleTransition(async () => {
      try {
        await instructorsApi.createLiveSession({
          titleAr: titleAr.trim(),
          titleEn: titleEn.trim(),
          descriptionAr: descriptionAr.trim() || undefined,
          descriptionEn: descriptionEn.trim() || undefined,
          startAt: new Date(startAt).toISOString(),
          durationMinutes,
          maxSeats,
          requiredTierCode,
        });
        setScheduleModalOpen(false);
        setTitleAr('');
        setTitleEn('');
        setDescriptionAr('');
        setDescriptionEn('');
        setStartAt('');
        setSuccessMessage('تمت جدولة الجلسة التفاعلية الحية بنجاح.');
        fetchSessions();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل جدولة الجلسة المباشرة.');
      }
    });
  };

  const handleRecordAttendance = (
    studentId: string,
    status: 'PRESENT' | 'ABSENT' | 'LATE',
  ) => {
    if (!selectedSession) return;
    startAttendanceTransition(async () => {
      try {
        await instructorsApi.recordAttendance(selectedSession.id, {
          studentId,
          attendanceStatus: status,
        });

        // Update local session bookings attendance
        setSelectedSession((prev) => {
          if (!prev || !prev.bookings) return prev;
          return {
            ...prev,
            bookings: prev.bookings.map((b) =>
              b.student?.id === studentId || b.userId === studentId
                ? { ...b, attendanceStatus: status }
                : b,
            ),
          };
        });
        setSuccessMessage('تم تحديث حالة حضور الطالب بنجاح.');
        fetchSessions();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل تسجيل حضور الطالب.');
      }
    });
  };

  const handleLinkRecording = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession || !recordingVideoAssetId.trim()) return;

    startRecordingTransition(async () => {
      try {
        await instructorsApi.linkLiveRecording(selectedSession.id, {
          videoAssetId: recordingVideoAssetId.trim(),
        });
        setRecordingModalOpen(false);
        setRecordingVideoAssetId('');
        setSuccessMessage('تم ربط تسجيل الجلسة المحمي بتقنية HLS المشفرة بنجاح.');
        fetchSessions();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل ربط أصل الفيديو المحمي.');
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <Radio className="w-6 h-6 text-amber-500" />
            الجلسات المباشرة وغرف التداول الحي (Live Sessions & Attendance)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            جدولة ورش العمل والتحليلات اليومية الحية، إدارة قائمة الانتظار، رصد الحضور التفاعلي، وربط التسجيلات المشفرة.
          </p>
        </div>
        <ActionButton variant="gold" onClick={() => setScheduleModalOpen(true)}>
          <Plus className="w-4 h-4 ml-1" />
          جدولة جلسة حية جديدة
        </ActionButton>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-xs font-bold text-red-400">
            إغلاق
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm flex items-center justify-between">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="text-xs font-bold text-emerald-400">
            إغلاق
          </button>
        </div>
      )}

      {/* Sessions Table Card */}
      <PortalCard className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
            <Calendar className="w-5 h-5 text-amber-500" />
            جدول المحاضرات والجلسات التفاعلية الخاصة بك
          </h2>
          <span className="text-xs text-portal-muted">
            إجمالي الجلسات: <strong className="text-portal-text ltr-code">{sessions.length}</strong>
          </span>
        </div>

        {sessions.length === 0 ? (
          <div className="py-12 text-center text-portal-muted">
            <Radio className="w-8 h-8 text-amber-500 mx-auto mb-2 opacity-50" />
            <p className="text-sm font-semibold text-portal-text">لا توجد أي جلسات حية مجدولة حالياً.</p>
            <p className="text-xs mt-1">قم بجدولة جلسة تداول مباشر أو ورشة عمل لفتح التسجيل للطلاب المؤهلين.</p>
            <div className="mt-4">
              <ActionButton variant="gold" onClick={() => setScheduleModalOpen(true)}>
                <Plus className="w-4 h-4 ml-1" /> جدولة أول جلسة
              </ActionButton>
            </div>
          </div>
        ) : (
          <PortalTable
            headers={[
              'عنوان الجلسة',
              'الموعد والمدة',
              'المقاعد والانتظار',
              'المستوى المطلوب',
              'الحالة',
              'التسجيل المحمي',
              'الإجراءات',
            ]}
          >
            {sessions.map((sess) => (
              <tr
                key={sess.id}
                className="border-b border-portal-border hover:bg-portal-card-hover transition-colors"
              >
                <td className="py-3 px-4 font-medium text-portal-text text-xs">
                  <div className="font-bold">{sess.titleAr}</div>
                  <div className="text-[11px] text-portal-muted ltr-code">{sess.titleEn}</div>
                </td>
                <td className="py-3 px-4 text-xs ltr-code">
                  <div className="text-portal-text font-bold">
                    {new Date(sess.startAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                  <div className="text-portal-muted text-[11px]">{sess.durationMinutes} دقيقة</div>
                </td>
                <td className="py-3 px-4 text-xs ltr-code">
                  <div className="text-portal-text">
                    {sess.confirmedBookingsCount || 0} / {sess.maxSeats} مقعد
                  </div>
                  {sess.waitlistCount > 0 && (
                    <div className="text-amber-400 text-[10px]">
                      {sess.waitlistCount} في قائمة الانتظار
                    </div>
                  )}
                </td>
                <td className="py-3 px-4 text-xs">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-portal-elevated text-portal-muted ltr-code">
                    {sess.requiredTierCode}
                  </span>
                </td>
                <td className="py-3 px-4">
                  <StatusBadge status={sess.status} />
                </td>
                <td className="py-3 px-4 text-xs">
                  {sess.videoAssetId ? (
                    <span className="text-emerald-400 font-bold flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      مرتبط بـ DRM
                    </span>
                  ) : (
                    <span className="text-portal-muted italic">غير مسجل</span>
                  )}
                </td>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setSelectedSession(sess);
                        setAttendanceModalOpen(true);
                      }}
                      className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors flex items-center gap-1"
                    >
                      <Users className="w-3.5 h-3.5" /> كشف الحضور
                    </button>
                    <button
                      onClick={() => {
                        setSelectedSession(sess);
                        setRecordingVideoAssetId(sess.videoAssetId || '');
                        setRecordingModalOpen(true);
                      }}
                      className="px-2.5 py-1 text-xs font-semibold rounded bg-portal-elevated text-portal-text hover:bg-portal-hover transition-colors flex items-center gap-1"
                    >
                      <LinkIcon className="w-3.5 h-3.5" /> ربط التسجيل
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </PortalTable>
        )}
      </PortalCard>

      {/* Schedule Modal */}
      <PortalModal
        isOpen={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        title="جدولة جلسة تفاعلية حية جديدة"
      >
        <form onSubmit={handleCreateSession} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                عنوان الجلسة (عربي)
              </label>
              <PortalInput
                required
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                placeholder="مثال: تحليل الافتتاح الأمريكي واستراتيجيات الذهب"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                عنوان الجلسة (إنجليزي)
              </label>
              <PortalInput
                required
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="US Open Live Scalping & Gold Analysis"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                تاريخ ووقت البداية
              </label>
              <PortalInput
                type="datetime-local"
                required
                value={startAt}
                onChange={(e) => setStartAt(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                المدة التقديرية (بالدقائق)
              </label>
              <PortalInput
                type="number"
                min={15}
                max={240}
                required
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                الحد الأقصى للمقاعد
              </label>
              <PortalInput
                type="number"
                min={5}
                max={500}
                required
                value={maxSeats}
                onChange={(e) => setMaxSeats(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                فئة الحساب المطلوبة للدخول
              </label>
              <select
                value={requiredTierCode}
                onChange={(e) => setRequiredTierCode(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="ACADEMY_FREE">مجاني للجميع (ACADEMY_FREE)</option>
                <option value="DEMO_TRADER">متداول تجريبي وما فوق (DEMO_TRADER)</option>
                <option value="LIVE_CLIENT">عميل حقيقي ممول (LIVE_CLIENT)</option>
                <option value="VIP_CLIENT">عملاء كبار الشخصيات فقط (VIP_CLIENT)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              وصف محاور الجلسة (عربي)
            </label>
            <textarea
              rows={2}
              value={descriptionAr}
              onChange={(e) => setDescriptionAr(e.target.value)}
              placeholder="محاور الورشة والتطبيقات العملية المباشرة على منصات التداول..."
              className="w-full resize-none rounded-lg border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <ActionButton variant="secondary" onClick={() => setScheduleModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPendingSchedule}>
              {isPendingSchedule ? 'جاري الجدولة...' : 'تأكيد الجدولة'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>

      {/* Attendance Tracking Modal */}
      <PortalModal
        isOpen={attendanceModalOpen}
        onClose={() => setAttendanceModalOpen(false)}
        title={`كشف حضور الطلاب — ${selectedSession?.titleAr || 'الجلسة الحية'}`}
      >
        <div className="space-y-4">
          <div className="p-3 rounded-lg bg-portal-card border border-portal-border text-xs text-portal-muted flex items-center justify-between">
            <span>
              الحجوزات المؤكدة: <strong className="text-portal-text ltr-code">{selectedSession?.confirmedBookingsCount || 0}</strong>
            </span>
            <span>
              قائمة الانتظار: <strong className="text-amber-400 ltr-code">{selectedSession?.waitlistCount || 0}</strong>
            </span>
          </div>

          {(!selectedSession?.bookings || selectedSession.bookings.length === 0) ? (
            <div className="py-8 text-center text-portal-muted text-xs">
              لا توجد حجوزات مسجلة لهذه الجلسة حتى الآن.
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {selectedSession.bookings.map((booking) => (
                <div
                  key={booking.id}
                  className="p-3 rounded-lg bg-portal-card border border-portal-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-bold text-portal-text">{booking.student?.fullName}</div>
                    <div className="text-[11px] text-portal-muted ltr-code">
                      {booking.student?.academyId} • {booking.status}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-center">
                    <button
                      type="button"
                      disabled={isPendingAttendance}
                      onClick={() => handleRecordAttendance(booking.student?.id || booking.userId, 'PRESENT')}
                      className={`px-2.5 py-1 rounded text-xs font-bold transition-colors ${
                        booking.attendanceStatus === 'PRESENT'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                      }`}
                    >
                      حاضر
                    </button>
                    <button
                      type="button"
                      disabled={isPendingAttendance}
                      onClick={() => handleRecordAttendance(booking.student?.id || booking.userId, 'LATE')}
                      className={`px-2.5 py-1 rounded text-xs font-bold transition-colors ${
                        booking.attendanceStatus === 'LATE'
                          ? 'bg-amber-500 text-black'
                          : 'bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
                      }`}
                    >
                      متأخر
                    </button>
                    <button
                      type="button"
                      disabled={isPendingAttendance}
                      onClick={() => handleRecordAttendance(booking.student?.id || booking.userId, 'ABSENT')}
                      className={`px-2.5 py-1 rounded text-xs font-bold transition-colors ${
                        booking.attendanceStatus === 'ABSENT'
                          ? 'bg-red-500 text-white'
                          : 'bg-red-500/10 text-red-400 hover:bg-red-500/20'
                      }`}
                    >
                      غائب
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <ActionButton variant="secondary" onClick={() => setAttendanceModalOpen(false)}>
              إغلاق
            </ActionButton>
          </div>
        </div>
      </PortalModal>

      {/* Link Recording Modal */}
      <PortalModal
        isOpen={recordingModalOpen}
        onClose={() => setRecordingModalOpen(false)}
        title="ربط تسجيل الجلسة المحمي بتقنية HLS"
      >
        <form onSubmit={handleLinkRecording} className="space-y-4">
          <div className="p-3 rounded-lg bg-portal-card border border-amber-500/30 text-xs text-amber-300 space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              سياسة حماية المحتوى والعلامة المائية
            </div>
            <p className="leading-relaxed">
              ممنوع إدخال أي روابط فيديو خام أو ملفات MP4 قابلة للتنزيل. يُسمح فقط بإدخال معرف أصل فيديو محمي (VideoAsset ID) مشفر بروابط HLS مؤقتة ومحمية ببصمة الجهاز وعلامة مائية ديناميكية.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              معرف أصل الفيديو المحمي (VideoAsset ID)
            </label>
            <PortalInput
              required
              value={recordingVideoAssetId}
              onChange={(e) => setRecordingVideoAssetId(e.target.value)}
              placeholder="v_live_session_encrypted_uuid..."
              className="ltr-code"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <ActionButton variant="secondary" onClick={() => setRecordingModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPendingRecording}>
              {isPendingRecording ? 'جاري الربط...' : 'تأكيد وربط التسجيل المشفر'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
