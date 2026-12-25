'q-disable-ssr'
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import { ActionButton, StatusBadge, PortalCard, PortalTable, PortalInput, PortalModal } from '@/components/ui/StateBlocks';
import { Video, Plus, Calendar, Users, ShieldCheck, Link2 } from 'lucide-react';

export default function AdminLiveSessionsPage() {
  const [sessions, setSessions] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [maxSeats, setMaxSeats] = useState(150);
  const [startAt, setStartAt] = useState('');

  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [videoAssetId, setVideoAssetId] = useState('');
  const [isPending, startTransition] = useTransition();

  const fetchSessions = () => {
    administrationApi
      .listLiveSessions()
      .then((res) => {
        setSessions(Array.isArray(res) ? res : res.items ?? []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load live sessions.');
      });
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  const handleCreateSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleAr.trim() || !titleEn.trim() || !startAt) return;
    startTransition(async () => {
      try {
        await administrationApi.createLiveSession({
          titleAr: titleAr.trim(),
          titleEn: titleEn.trim(),
          maxSeats,
          startAt: new Date(startAt).toISOString(),
        });
        setCreateModalOpen(false);
        setTitleAr('');
        setTitleEn('');
        setStartAt('');
        fetchSessions();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to schedule live session.');
      }
    });
  };

  const handleLinkRecording = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSessionId || !videoAssetId.trim()) return;
    startTransition(async () => {
      try {
        await administrationApi.linkSessionRecording(selectedSessionId, {
          videoAssetId: videoAssetId.trim(),
        });
        setRecordModalOpen(false);
        setSelectedSessionId('');
        setVideoAssetId('');
        fetchSessions();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to link protected video asset recording.');
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <Video className="w-6 h-6 text-amber-500" />
            إدارة المحاضرات المباشرة والجلسات التفاعلية (Live Sessions)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            جدولة الجلسات، مراقبة السعة الاستيعابية وقائمة الانتظار، وتتبع الحضور وربط التسجيلات بأصول فيديو محمية (بدون روابط MP4 خام).
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ActionButton variant="gold" onClick={() => setCreateModalOpen(true)}>
            <Plus className="w-4 h-4 ml-1" />
            جدولة جلسة جديدة
          </ActionButton>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      <PortalCard className="p-6 space-y-4">
        <PortalTable
          headers={['عنوان الجلسة', 'المحاضر', 'المقاعد والحجوزات', 'قائمة الانتظار', 'التسجيل المحمي', 'الحالة', 'الإجراءات']}
        >
          {sessions.map((s) => (
            <tr key={s.id} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
              <td className="py-3 px-4 font-medium text-portal-text text-xs">
                <div>{s.titleAr}</div>
                <div className="text-portal-muted text-[11px] ltr-code">{s.titleEn}</div>
              </td>
              <td className="py-3 px-4 text-xs text-portal-text">{s.instructorName}</td>
              <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-semibold">
                {s.confirmedBookingsCount} / {s.maxSeats} مقعد
              </td>
              <td className="py-3 px-4 ltr-code text-xs text-portal-muted">{s.waitlistCount} انتظار</td>
              <td className="py-3 px-4 text-xs">
                {s.videoAssetId ? (
                  <span className="text-emerald-400 flex items-center gap-1 font-semibold"><ShieldCheck className="w-3.5 h-3.5" /> محمي بـ VideoAsset</span>
                ) : (
                  <span className="text-portal-muted">غير مربوط</span>
                )}
              </td>
              <td className="py-3 px-4">
                <StatusBadge status={s.status} />
              </td>
              <td className="py-3 px-4">
                <button
                  onClick={() => {
                    setSelectedSessionId(s.id);
                    setRecordModalOpen(true);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors flex items-center gap-1"
                >
                  <Link2 className="w-3 h-3" /> ربط أصل فيديو
                </button>
              </td>
            </tr>
          ))}
        </PortalTable>
      </PortalCard>

      {/* Schedule Live Session Modal */}
      <PortalModal isOpen={createModalOpen} onClose={() => setCreateModalOpen(false)} title="جدولة محاضرة مباشرة جديدة">
        <form onSubmit={handleCreateSession} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">عنوان الجلسة (عربي)</label>
              <PortalInput required value={titleAr} onChange={(e) => setTitleAr(e.target.value)} placeholder="جلسة التحليل الأسبوعي..." />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">عنوان الجلسة (إنجليزي)</label>
              <PortalInput required value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="Weekly Live Market Analysis..." />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">الحد الأقصى للمقاعد</label>
              <PortalInput type="number" value={maxSeats} onChange={(e) => setMaxSeats(Number(e.target.value))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">موعد البدء والتاريخ</label>
              <PortalInput type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} className="ltr-code" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <ActionButton variant="secondary" onClick={() => setCreateModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري الجدولة...' : 'تأكيد الجدولة وإرسال التنبيهات'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>

      {/* Link Recording Modal */}
      <PortalModal isOpen={recordModalOpen} onClose={() => setRecordModalOpen(false)} title="ربط تسجيل الجلسة بأصل فيديو محمي (VideoAsset)">
        <form onSubmit={handleLinkRecording} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">معرف أصل الفيديو المحمي (VideoAsset ID)</label>
            <PortalInput required value={videoAssetId} onChange={(e) => setVideoAssetId(e.target.value)} placeholder="uuid-video-asset-id..." className="ltr-code" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <ActionButton variant="secondary" onClick={() => setRecordModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري الربط...' : 'ربط وحفظ التسجيل'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
