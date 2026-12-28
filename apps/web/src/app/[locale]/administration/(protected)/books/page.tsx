'use client';

import React, { useCallback, useEffect, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import type { AccountTierCode } from '@/portals/administration/types';
import {
  ActionButton,
  PortalCard,
  PortalInput,
  PortalModal,
  PortalTable,
  ProblemAlert,
} from '@/components/ui/StateBlocks';
import { formatPublishStatusLabel, formatSafeDate } from '@/lib/i18n/friendly-error';
import { BookMarked, CheckCircle2, Edit3, Loader2, Plus, ShieldCheck, Trash2 } from 'lucide-react';

interface AdminBookItem {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  authorName: string;
  category: string;
  levelId?: string | null;
  level?: { id: string; code: string; titleAr: string } | null;
  sizeBytes?: string | number;
  pageCount?: number | null;
  watermarkEnabled: boolean;
  requiredTier: AccountTierCode;
  isPreview: boolean;
  publishStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  createdAt?: string | null;
}

interface LevelOption {
  id: string;
  code: string;
  titleAr: string;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('تعذّر قراءة ملف PDF.'));
    reader.readAsDataURL(file);
  });
}

function slugifyBook(value: string): string {
  const cleaned = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || `book-${Date.now().toString(36)}`;
}

function formatSizeMb(sizeBytes: string | number | undefined): string {
  const num = Number(sizeBytes ?? 0);
  if (!Number.isFinite(num) || num <= 0) return '—';
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AdminBooksPage() {
  const [books, setBooks] = useState<AdminBookItem[]>([]);
  const [levels, setLevels] = useState<LevelOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<AdminBookItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminBookItem | null>(null);

  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [authorName, setAuthorName] = useState('INFINOX Global Research');
  const [category, setCategory] = useState('introductory');
  const [levelId, setLevelId] = useState('');
  const [requiredTier, setRequiredTier] = useState<AccountTierCode>('ACADEMY_FREE');
  const [pageCount, setPageCount] = useState<string>('');
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [publishStatus, setPublishStatus] = useState<'DRAFT' | 'PUBLISHED' | 'ARCHIVED'>('PUBLISHED');
  const [pdfFile, setPdfFile] = useState<File | null>(null);

  const showSuccess = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 4000);
  };

  const fetchBooks = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, lRes] = await Promise.all([
        administrationApi.listAdminBooks({ limit: 50 }),
        administrationApi.listCourseLevels().catch(() => [] as LevelOption[]),
      ]);
      setBooks((bRes?.items ?? []) as unknown as AdminBookItem[]);
      setLevels(Array.isArray(lRes) ? lRes : []);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchBooks();
  }, [fetchBooks]);

  const openCreateModal = () => {
    setEditingBook(null);
    setTitleAr('');
    setTitleEn('');
    setDescriptionAr('');
    setDescriptionEn('');
    setAuthorName('INFINOX Global Research');
    setCategory('introductory');
    setLevelId(levels[0]?.id ?? '');
    setRequiredTier('ACADEMY_FREE');
    setPageCount('');
    setWatermarkEnabled(true);
    setPublishStatus('PUBLISHED');
    setPdfFile(null);
    setModalOpen(true);
  };

  const openEditModal = (book: AdminBookItem) => {
    setEditingBook(book);
    setTitleAr(book.titleAr);
    setTitleEn(book.titleEn);
    setDescriptionAr(book.descriptionAr);
    setDescriptionEn(book.descriptionEn);
    setAuthorName(book.authorName);
    setCategory(book.category);
    setLevelId(book.levelId ?? book.level?.id ?? '');
    setRequiredTier(book.requiredTier);
    setPageCount(book.pageCount ? String(book.pageCount) : '');
    setWatermarkEnabled(book.watermarkEnabled);
    setPublishStatus(book.publishStatus);
    setPdfFile(null);
    setModalOpen(true);
  };

  const handleSaveBook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleAr.trim() || !titleEn.trim()) return;
    if (!editingBook && !pdfFile) {
      setError(new Error('يرجى اختيار ملف PDF للكتاب.'));
      return;
    }

    startTransition(async () => {
      try {
        let pdfPayload:
          | { originalFileName: string; mimeType: 'application/pdf'; contentBase64: string }
          | undefined;

        if (pdfFile) {
          if (!pdfFile.name.toLowerCase().endsWith('.pdf')) {
            throw new Error('يُسمح فقط بملفات PDF.');
          }
          const headBytes = new Uint8Array(await pdfFile.slice(0, 5).arrayBuffer());
          const signature = String.fromCharCode(...headBytes);
          if (signature !== '%PDF-') {
            throw new Error('الملف المحدد ليس ملف PDF صالحًا.');
          }
          const contentBase64 = await fileToBase64(pdfFile);
          pdfPayload = {
            originalFileName: pdfFile.name,
            mimeType: 'application/pdf',
            contentBase64,
          };
        }

        const safeDescAr =
          descriptionAr.trim().length >= 5 ? descriptionAr.trim() : `مرجع تدريبي: ${titleAr.trim()}`;
        const safeDescEn =
          descriptionEn.trim().length >= 5 ? descriptionEn.trim() : `Reference guide: ${titleEn.trim()}`;

        if (editingBook) {
          await administrationApi.updateBook(editingBook.id, {
            titleAr: titleAr.trim(),
            titleEn: titleEn.trim(),
            descriptionAr: safeDescAr,
            descriptionEn: safeDescEn,
            authorName: authorName.trim() || 'INFINOX Global Research',
            category: category.trim() || 'introductory',
            levelId: levelId || null,
            pageCount: pageCount ? Number(pageCount) : null,
            watermarkEnabled,
            requiredTier,
            publishStatus,
            ...(pdfPayload ?? {}),
          });
          showSuccess('تم تحديث الكتاب بنجاح.');
        } else if (pdfPayload) {
          await administrationApi.createBook({
            slug: slugifyBook(titleEn),
            titleAr: titleAr.trim(),
            titleEn: titleEn.trim(),
            descriptionAr: safeDescAr,
            descriptionEn: safeDescEn,
            authorName: authorName.trim() || 'INFINOX Global Research',
            category: category.trim() || 'introductory',
            ...(levelId ? { levelId } : {}),
            ...(pageCount ? { pageCount: Number(pageCount) } : {}),
            watermarkEnabled,
            requiredTier,
            publishStatus,
            ...pdfPayload,
          });
          showSuccess('تم رفع الكتاب وحفظه بنجاح.');
        }

        setModalOpen(false);
        await fetchBooks();
      } catch (err) {
        setError(err);
      }
    });
  };

  const handleToggleStatus = async (book: AdminBookItem) => {
    const nextStatus = book.publishStatus === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    try {
      await administrationApi.updateBook(book.id, { publishStatus: nextStatus });
      showSuccess(nextStatus === 'PUBLISHED' ? 'تم تفعيل ونشر الكتاب.' : 'تم تعطيل الكتاب.');
      await fetchBooks();
    } catch (err) {
      setError(err);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    try {
      await administrationApi.deleteBook(confirmDelete.id);
      setConfirmDelete(null);
      showSuccess('تم حذف الكتاب.');
      await fetchBooks();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-portal-ink flex items-center gap-2">
            <BookMarked className="w-6 h-6 text-gold-cta shrink-0" />
            إدارة الكتب والمراجع (PDF)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            رفع وتعديل الكتب التدريبية وحذفها أو تفعيلها، مع التحكم في العلامة المائية وفئة الحساب.
          </p>
        </div>
        <ActionButton variant="gold" onClick={openCreateModal}>
          <Plus className="w-4 h-4 ms-1" />
          رفع كتاب جديد
        </ActionButton>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error ? <ProblemAlert error={error} /> : null}

      <PortalCard className="p-3 sm:p-6 space-y-4">
        {loading ? (
          <div className="py-12 text-center text-sm text-portal-muted flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            جاري تحميل الكتب...
          </div>
        ) : books.length === 0 ? (
          <div className="py-12 text-center text-sm text-portal-muted">
            لا توجد كتب مسجلة حاليًا. اضغط &quot;رفع كتاب جديد&quot; لإضافة أول مرجع.
          </div>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {books.map((b) => (
                <div
                  key={b.id}
                  className="rounded-card border border-portal-border bg-portal-elevated/40 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-portal-ink">{b.titleAr}</div>
                      <div className="text-[11px] text-portal-muted ltr-code mt-0.5">{b.titleEn}</div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        b.publishStatus === 'PUBLISHED'
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                          : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                      }`}
                    >
                      {formatPublishStatusLabel(b.publishStatus, 'ar')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-portal-secondary">
                    <div>المؤلف: {b.authorName}</div>
                    <div>
                      المستوى: <span className="ltr-code text-portal-ink">{b.level?.code || '—'}</span>
                    </div>
                    <div>
                      الفئة: <span className="ltr-code text-amber-400 font-semibold">{b.requiredTier}</span>
                    </div>
                    <div>
                      الحجم: <span className="ltr-code">{formatSizeMb(b.sizeBytes)}</span>
                    </div>
                    <div>
                      العلامة المائية: {b.watermarkEnabled ? 'مفعلة' : 'غير مفعلة'}
                    </div>
                    <div>{formatSafeDate(b.createdAt, 'ar', '—')}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-portal-border/60">
                    <button
                      type="button"
                      onClick={() => openEditModal(b)}
                      className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold rounded bg-amber-500/15 text-amber-300"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleStatus(b)}
                      className="h-8 px-2.5 text-xs font-semibold rounded border border-portal-border text-portal-secondary"
                    >
                      {b.publishStatus === 'PUBLISHED' ? 'تعطيل' : 'تفعيل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(b)}
                      className="inline-flex h-8 items-center gap-1 px-2.5 text-xs font-semibold rounded bg-red-500/10 text-red-400"
                      title="حذف الكتاب"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      حذف
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <PortalTable
                headers={[
                  'عنوان الكتاب',
                  'المؤلف',
                  'المستوى',
                  'فئة الحساب',
                  'العلامة المائية',
                  'الحجم',
                  'الحالة',
                  'تاريخ الرفع',
                  'الإجراءات',
                ]}
              >
                {books.map((b) => (
                  <tr key={b.id} className="hover:bg-portal-elevated/40 transition-colors">
                    <td className="py-3 px-4 font-medium text-portal-ink text-xs min-w-[200px]">
                      <div>{b.titleAr}</div>
                      <div className="text-portal-muted text-[11px] ltr-code">{b.titleEn}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-portal-muted whitespace-nowrap">
                      {b.authorName}
                    </td>
                    <td className="py-3 px-4 ltr-code text-xs text-portal-ink whitespace-nowrap">
                      {b.level?.code || '—'}
                    </td>
                    <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-semibold whitespace-nowrap">
                      {b.requiredTier}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {b.watermarkEnabled ? (
                        <span className="text-emerald-400 inline-flex items-center gap-1 font-semibold">
                          <ShieldCheck className="w-3.5 h-3.5" /> مفعل
                        </span>
                      ) : (
                        <span className="text-portal-muted">غير مفعل</span>
                      )}
                    </td>
                    <td className="py-3 px-4 ltr-code text-xs text-portal-muted whitespace-nowrap">
                      {formatSizeMb(b.sizeBytes)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${
                          b.publishStatus === 'PUBLISHED'
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                        }`}
                      >
                        {formatPublishStatusLabel(b.publishStatus, 'ar')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-portal-muted whitespace-nowrap">
                      {formatSafeDate(b.createdAt, 'ar', '—')}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(b)}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded border border-portal-border text-portal-secondary hover:text-portal-ink"
                        >
                          {b.publishStatus === 'PUBLISHED' ? 'تعطيل' : 'تفعيل'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(b)}
                          className="p-1.5 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20"
                          title="حذف الكتاب"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </PortalTable>
            </div>
          </>
        )}
      </PortalCard>

      {/* Create / Edit Book Modal */}
      <PortalModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingBook ? `تعديل الكتاب: ${editingBook.titleAr}` : 'رفع كتاب مرجعي جديد (PDF)'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveBook} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">العنوان (عربي)</label>
              <PortalInput required value={titleAr} onChange={(e) => setTitleAr(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">العنوان (إنجليزي)</label>
              <PortalInput required dir="ltr" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">المؤلف</label>
              <PortalInput required value={authorName} onChange={(e) => setAuthorName(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">التصنيف</label>
              <PortalInput required value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">الوصف (عربي)</label>
              <textarea
                rows={2}
                value={descriptionAr}
                onChange={(e) => setDescriptionAr(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input p-2.5 text-xs text-portal-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">الوصف (إنجليزي)</label>
              <textarea
                rows={2}
                dir="ltr"
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input p-2.5 text-xs text-portal-ink"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">المستوى</label>
              <select
                value={levelId}
                onChange={(e) => setLevelId(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink"
              >
                <option value="">عام</option>
                {levels.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code} — {l.titleAr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">فئة الحساب</label>
              <select
                value={requiredTier}
                onChange={(e) => setRequiredTier(e.target.value as AccountTierCode)}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink ltr-code"
              >
                <option value="ACADEMY_FREE">ACADEMY_FREE</option>
                <option value="DEMO_TRADER">DEMO_TRADER</option>
                <option value="LIVE_CLIENT">LIVE_CLIENT</option>
                <option value="VIP_CLIENT">VIP_CLIENT</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">الحالة</label>
              <select
                value={publishStatus}
                onChange={(e) => setPublishStatus(e.target.value as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED')}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink"
              >
                <option value="PUBLISHED">مفعل (منشور)</option>
                <option value="DRAFT">غير مفعل (مسودة)</option>
                <option value="ARCHIVED">مؤرشف</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">عدد الصفحات (اختياري)</label>
              <PortalInput
                type="number"
                min={1}
                max={2000}
                value={pageCount}
                onChange={(e) => setPageCount(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-portal-ink pt-4">
              <input
                type="checkbox"
                checked={watermarkEnabled}
                onChange={(e) => setWatermarkEnabled(e.target.checked)}
                className="accent-amber-500"
              />
              تفعيل العلامة المائية ببيانات الطالب
            </label>
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              {editingBook ? 'استبدال ملف PDF (اختياري)' : 'ملف PDF (إلزامي)'}
            </label>
            <PortalInput
              type="file"
              accept=".pdf,application/pdf"
              required={!editingBook}
              onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
              className="file:bg-gold-cta file:text-black file:border-0 file:rounded file:px-3 file:py-1 file:font-semibold"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري الحفظ...' : editingBook ? 'حفظ التعديلات' : 'رفع وحفظ الكتاب'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>

      <PortalModal
        isOpen={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="تأكيد حذف الكتاب"
      >
        <p className="text-sm text-portal-secondary">
          هل أنت متأكد من حذف الكتاب{' '}
          <span className="font-bold text-portal-ink">{confirmDelete?.titleAr}</span> نهائيًا؟
        </p>
        <div className="flex justify-end gap-2 pt-4">
          <ActionButton variant="secondary" onClick={() => setConfirmDelete(null)}>
            إلغاء
          </ActionButton>
          <ActionButton variant="danger" onClick={() => void handleConfirmDelete()}>
            تأكيد الحذف
          </ActionButton>
        </div>
      </PortalModal>
    </div>
  );
}
