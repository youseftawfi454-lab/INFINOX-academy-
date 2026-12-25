'q-disable-ssr'
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import { ActionButton, StatusBadge, PortalCard, PortalTable, PortalInput, PortalModal } from '@/components/ui/StateBlocks';
import { Megaphone, Plus, Pin, Calendar } from 'lucide-react';

export default function AdminAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [bodyAr, setBodyAr] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [targetPortal, setTargetPortal] = useState<'CLIENTS' | 'INSTRUCTORS' | 'ADMINISTRATION'>('CLIENTS');
  const [isPending, startTransition] = useTransition();

  const fetchAnnouncements = () => {
    administrationApi.listAnnouncements()
      .then((res) => {
        setAnnouncements(Array.isArray(res) ? res : []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load announcements.');
      });
  };

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  const handleCreateAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleAr.trim() || !titleEn.trim()) return;
    startTransition(async () => {
      try {
        await administrationApi.createAnnouncement({
          titleAr,
          titleEn,
          bodyAr,
          bodyEn,
          targetPortal,
          isPinned: false,
          isActive: true,
        });
        setCreateModalOpen(false);
        setTitleAr('');
        setTitleEn('');
        setBodyAr('');
        setBodyEn('');
        fetchAnnouncements();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create announcement.');
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <Megaphone className="w-6 h-6 text-amber-500" />
            إدارة الإعلانات الجماعية والتنبيهات الموجهة (Announcements)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            إنشاء وبث الإعلانات الأكاديمية حسب البوابة المستهدفة (العملاء / المحاضرين / الإدارة) أو فئات الحساب.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ActionButton variant="gold" onClick={() => setCreateModalOpen(true)}>
            <Plus className="w-4 h-4 ml-1" />
            إنشاء إعلان جديد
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
          headers={['العنوان (عربي / إنجليزي)', 'البوابة المستهدفة', 'مثبت', 'الحالة', 'تاريخ النشر']}
        >
          {announcements.map((ann) => (
            <tr key={ann.id} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
              <td className="py-3 px-4 font-medium text-portal-text text-xs">
                <div>{ann.titleAr}</div>
                <div className="text-portal-muted text-[11px] ltr-code">{ann.titleEn}</div>
              </td>
              <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-semibold">{ann.targetPortal || 'ALL_PORTALS'}</td>
              <td className="py-3 px-4 text-xs">
                {ann.isPinned ? <span className="text-amber-400 flex items-center gap-1"><Pin className="w-3 h-3" /> مثبت</span> : 'لا'}
              </td>
              <td className="py-3 px-4">
                <StatusBadge status={ann.isActive ? 'ACTIVE' : 'INACTIVE'} />
              </td>
              <td className="py-3 px-4 ltr-code text-xs text-portal-muted">
                {new Date(ann.publishedAt).toLocaleDateString('en-US')}
              </td>
            </tr>
          ))}
        </PortalTable>
      </PortalCard>

      {/* Create Announcement Modal */}
      <PortalModal isOpen={createModalOpen} onClose={() => setCreateModalOpen(false)} title="إنشاء إعلان وتنبيه أكاديمي جديد">
        <form onSubmit={handleCreateAnnouncement} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">عنوان الإعلان (عربي)</label>
              <PortalInput required value={titleAr} onChange={(e) => setTitleAr(e.target.value)} placeholder="تحديث هام بشأن جلسات التداول..." />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">عنوان الإعلان (إنجليزي)</label>
              <PortalInput required value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="Important Live Session Update..." />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">البوابة المستهدفة</label>
            <select
              value={targetPortal}
              onChange={(e) => setTargetPortal(e.target.value as any)}
              className="w-full bg-portal-card border border-portal-border rounded-lg px-3 py-2 text-portal-text text-sm focus:outline-none focus:border-amber-500 ltr-code"
            >
              <option value="CLIENTS">CLIENTS (الطلاب والمتداولين)</option>
              <option value="INSTRUCTORS">INSTRUCTORS (المحاضرين)</option>
              <option value="ADMINISTRATION">ADMINISTRATION (الإدارة)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">محتوى الإعلان (عربي)</label>
            <textarea
              rows={3}
              value={bodyAr}
              onChange={(e) => setBodyAr(e.target.value)}
              className="w-full bg-portal-card border border-portal-border rounded-lg p-3 text-portal-text text-sm focus:outline-none focus:border-amber-500"
              placeholder="نص الإعلان التفصيلي..."
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <ActionButton variant="secondary" onClick={() => setCreateModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري النشر...' : 'نشر وبث الإعلان فوراً'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
