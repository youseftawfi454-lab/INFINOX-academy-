'q-disable-ssr'
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { instructorsApi } from '@/portals/instructors/api';
import { ActionButton, StatusBadge, PortalCard, PortalTable, PortalInput, PortalModal } from '@/components/ui/StateBlocks';
import { GraduationCap, Plus, BookOpen, Layers } from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';

export default function InstructorCoursesPage() {
  const { locale } = useLocale();
  const [courses, setCourses] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [levelCode, setLevelCode] = useState('LEVEL_01');
  const [tierCode, setTierCode] = useState('ACADEMY_FREE');
  const [platform, setPlatform] = useState<'MT4' | 'MT5' | 'IX_APP' | 'IX_SOCIAL'>('MT4');
  const [isPending, startTransition] = useTransition();

  const fetchCourses = () => {
    instructorsApi.listMyCourses()
      .then((res) => {
        setCourses(Array.isArray(res) ? res : []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load courses.');
      });
  };

  useEffect(() => {
    fetchCourses();
  }, []);

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleAr.trim() || !titleEn.trim()) return;
    startTransition(async () => {
      try {
        await instructorsApi.createCourse({
          titleAr,
          titleEn,
          descriptionAr,
          descriptionEn,
          levelCode,
          requiredTierCode: tierCode,
          platform,
          assetCategory: 'FOREX',
          isPublished: true,
        });
        setCreateModalOpen(false);
        setTitleAr('');
        setTitleEn('');
        setDescriptionAr('');
        setDescriptionEn('');
        fetchCourses();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create course.');
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-amber-500" />
            إدارة كورساتي الأكاديمية والدروس (Instructor Courses)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            إنشاء وتعديل كورساتك، تنظيم الموديولات والدروس، وربطها بأصول الفيديو المحمية وكتب المراجع.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ActionButton variant="gold" onClick={() => setCreateModalOpen(true)}>
            <Plus className="w-4 h-4 ml-1" />
            إنشاء كورس جديد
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
          headers={['عنوان الكورس', 'المستوى', 'فئة الحساب', 'المنصة', 'الحالة', 'الإجراءات']}
        >
          {courses.map((course) => (
            <tr key={course.id} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
              <td className="py-3 px-4 font-medium text-portal-text text-xs">
                <div>{course.titleAr}</div>
                <div className="text-portal-muted text-[11px] ltr-code">{course.titleEn}</div>
              </td>
              <td className="py-3 px-4 ltr-code text-xs text-portal-text">{course.levelCode}</td>
              <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-semibold">{course.requiredTierCode}</td>
              <td className="py-3 px-4 ltr-code text-xs text-portal-muted">{course.platform}</td>
              <td className="py-3 px-4">
                <StatusBadge status={course.isPublished ? 'ACTIVE' : 'INACTIVE'} />
              </td>
              <td className="py-3 px-4">
                <a
                  href={`/${locale}/instructors/courses/${course.id}`}
                  className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors inline-block"
                >
                  إدارة الموديولات والدروس
                </a>
              </td>
            </tr>
          ))}
        </PortalTable>
      </PortalCard>

      {/* Create Course Modal */}
      <PortalModal isOpen={createModalOpen} onClose={() => setCreateModalOpen(false)} title="إنشاء كورس أكاديمي جديد">
        <form onSubmit={handleCreateCourse} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">عنوان الكورس (عربي)</label>
              <PortalInput required value={titleAr} onChange={(e) => setTitleAr(e.target.value)} placeholder="مثال: أساسيات التداول الفني" />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">عنوان الكورس (إنجليزي)</label>
              <PortalInput required value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="Technical Trading Basics" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">المستوى التعليمي</label>
              <select
                value={levelCode}
                onChange={(e) => setLevelCode(e.target.value)}
                className="w-full bg-portal-card border border-portal-border rounded-lg px-3 py-2 text-portal-text text-sm focus:outline-none focus:border-amber-500 ltr-code"
              >
                <option value="LEVEL_01">LEVEL_01: أساسيات السوق</option>
                <option value="LEVEL_02">LEVEL_02: فئات الأصول</option>
                <option value="LEVEL_03">LEVEL_03: استراتيجيات التداول</option>
                <option value="LEVEL_04">LEVEL_04: إدارة المخاطر</option>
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
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">منصة التداول</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as any)}
                className="w-full bg-portal-card border border-portal-border rounded-lg px-3 py-2 text-portal-text text-sm focus:outline-none focus:border-amber-500 ltr-code"
              >
                <option value="MT4">MT4</option>
                <option value="MT5">MT5</option>
                <option value="IX_APP">IX App</option>
                <option value="IX_SOCIAL">IX Social</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">وصف الكورس (عربي)</label>
            <textarea
              rows={3}
              value={descriptionAr}
              onChange={(e) => setDescriptionAr(e.target.value)}
              className="w-full bg-portal-card border border-portal-border rounded-lg p-3 text-portal-text text-sm focus:outline-none focus:border-amber-500"
              placeholder="وصف تفصيلي..."
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <ActionButton variant="secondary" onClick={() => setCreateModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري الحفظ...' : 'حفظ الكورس'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
