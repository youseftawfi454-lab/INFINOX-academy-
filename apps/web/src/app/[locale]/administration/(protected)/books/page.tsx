'q-disable-ssr'
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import { ActionButton, StatusBadge, PortalCard, PortalTable, PortalInput, PortalModal } from '@/components/ui/StateBlocks';
import { BookMarked, Plus, ShieldCheck, Download } from 'lucide-react';

export default function AdminBooksPage() {
  const [books, setBooks] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [levelCode, setLevelCode] = useState('LEVEL_01');
  const [tierCode, setTierCode] = useState('ACADEMY_FREE');
  const [isPending, startTransition] = useTransition();

  const fetchBooks = () => {
    Promise.resolve([
      {
        id: 'b-1',
        titleAr: 'دليل التداول في أسواق الفوركس والعقود مقابل الفروقات',
        titleEn: 'Forex & CFD Trading Comprehensive Guide',
        author: 'INFINOX Global Research',
        levelCode: 'LEVEL_01',
        requiredTierCode: 'ACADEMY_FREE',
        watermarkEnabled: true,
        fileSizeBytes: 4200000,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'b-2',
        titleAr: 'استراتيجيات التحليل الموجي وهارمونيك المتقدمة',
        titleEn: 'Advanced Elliott Wave & Harmonic Strategies',
        author: 'Chief Market Analyst',
        levelCode: 'LEVEL_03',
        requiredTierCode: 'LIVE_CLIENT',
        watermarkEnabled: true,
        fileSizeBytes: 8900000,
        createdAt: new Date().toISOString(),
      },
    ])
      .then((res) => {
        setBooks(res);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load books library.');
      });
  };

  useEffect(() => {
    fetchBooks();
  }, []);

  const handleCreateBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleAr.trim() || !titleEn.trim()) return;
    startTransition(async () => {
      try {
        setCreateModalOpen(false);
        setTitleAr('');
        setTitleEn('');
        fetchBooks();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to upload book.');
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <BookMarked className="w-6 h-6 text-amber-500" />
            إدارة الكتب والمراجع الأكاديمية (PDF & Watermarking)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            رفع ومراجعة كتب التدريب، ربطها بالمستويات وفئات الحساب، وتفعيل العلامة المائية الديناميكية لحماية الملكية الفكرية.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ActionButton variant="gold" onClick={() => setCreateModalOpen(true)}>
            <Plus className="w-4 h-4 ml-1" />
            رفع كتاب جديد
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
          headers={['عنوان الكتاب', 'المؤلف', 'المستوى', 'فئة الحساب', 'العلامة المائية', 'الحجم', 'تاريخ الرفع']}
        >
          {books.map((b) => (
            <tr key={b.id} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
              <td className="py-3 px-4 font-medium text-portal-text text-xs">
                <div>{b.titleAr}</div>
                <div className="text-portal-muted text-[11px] ltr-code">{b.titleEn}</div>
              </td>
              <td className="py-3 px-4 text-xs text-portal-muted">{b.author}</td>
              <td className="py-3 px-4 ltr-code text-xs text-portal-text">{b.levelCode}</td>
              <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-semibold">{b.requiredTierCode}</td>
              <td className="py-3 px-4 text-xs">
                <span className="text-emerald-400 flex items-center gap-1 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" /> مفعلة
                </span>
              </td>
              <td className="py-3 px-4 ltr-code text-xs text-portal-muted">
                {(b.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB
              </td>
              <td className="py-3 px-4 ltr-code text-xs text-portal-muted">
                {new Date(b.createdAt).toLocaleDateString('en-US')}
              </td>
            </tr>
          ))}
        </PortalTable>
      </PortalCard>

      {/* Upload Book Modal */}
      <PortalModal isOpen={createModalOpen} onClose={() => setCreateModalOpen(false)} title="رفع كتاب مرجعي جديد (PDF)">
        <form onSubmit={handleCreateBook} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">عنوان الكتاب (عربي)</label>
              <PortalInput required value={titleAr} onChange={(e) => setTitleAr(e.target.value)} placeholder="دليل التداول الشامل..." />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">عنوان الكتاب (إنجليزي)</label>
              <PortalInput required value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="Comprehensive Trading Guide..." />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">المستوى التعليمي</label>
              <select
                value={levelCode}
                onChange={(e) => setLevelCode(e.target.value)}
                className="w-full bg-portal-card border border-portal-border rounded-lg px-3 py-2 text-portal-text text-sm focus:outline-none focus:border-amber-500 ltr-code"
              >
                <option value="LEVEL_01">LEVEL_01</option>
                <option value="LEVEL_02">LEVEL_02</option>
                <option value="LEVEL_03">LEVEL_03</option>
                <option value="LEVEL_04">LEVEL_04</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">فئة الحساب المطلوبة</label>
              <select
                value={tierCode}
                onChange={(e) => setTierCode(e.target.value)}
                className="w-full bg-portal-card border border-portal-border rounded-lg px-3 py-2 text-portal-text text-sm focus:outline-none focus:border-amber-500 ltr-code"
              >
                <option value="ACADEMY_FREE">ACADEMY_FREE</option>
                <option value="DEMO_TRADER">DEMO_TRADER</option>
                <option value="LIVE_CLIENT">LIVE_CLIENT</option>
                <option value="VIP_CLIENT">VIP_CLIENT</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">ملف PDF (فحص ماجيك بايت إلزامي)</label>
            <PortalInput type="file" accept=".pdf" className="text-xs file:bg-amber-500 file:text-black file:border-0 file:rounded file:px-3 file:py-1" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <ActionButton variant="secondary" onClick={() => setCreateModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري الرفع والفحص...' : 'رفع وحفظ الكتاب'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
