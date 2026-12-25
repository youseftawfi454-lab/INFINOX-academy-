'q-disable-ssr'
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import { ActionButton, StatusBadge, PortalCard, PortalTable, PortalInput, PortalModal } from '@/components/ui/StateBlocks';
import { BookOpen, Plus, CheckCircle, Eye, Archive, Filter, Star } from 'lucide-react';

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'courses' | 'reviews'>('courses');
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

  const fetchData = () => {
    Promise.all([
      administrationApi.listCourses(),
      administrationApi.listReviewsForModeration(),
    ])
      .then(([cRes, rRes]) => {
        setCourses(Array.isArray(cRes) ? cRes : cRes.items ?? []);
        setReviews(rRes.courseReviews ?? []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load courses and reviews.');
      });
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleAr.trim() || !titleEn.trim()) return;
    startTransition(async () => {
      try {
        await administrationApi.createCourse({
          titleAr,
          titleEn,
          descriptionAr,
          descriptionEn,
          levelCode,
          requiredTierCode: tierCode as 'ACADEMY_FREE' | 'DEMO_TRADER' | 'LIVE_CLIENT' | 'VIP_CLIENT',
          platform,
          assetCategory: 'FOREX',
          isPublished: true,
        });
        setCreateModalOpen(false);
        setTitleAr('');
        setTitleEn('');
        setDescriptionAr('');
        setDescriptionEn('');
        fetchData();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create course.');
      }
    });
  };

  const handleModerateReview = async (reviewId: string, status: 'APPROVED' | 'HIDDEN') => {
    try {
      await administrationApi.moderateCourseReview(reviewId, status, 'Admin moderation review action');
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to moderate review.');
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-amber-500" />
            إدارة الكورسات والمسارات التعليمية وتقييمات الطلاب
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            مراجعة ونشر المحتوى الأكاديمي، تعيين مستويات التدريب (أساسيات السوق، فئات الأصول، استراتيجيات التداول، إدارة المخاطر) ومنصات التداول (MT4 / MT5 / IX App / IX Social)، والاعتدال على التقييمات.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ActionButton variant="gold" onClick={() => setCreateModalOpen(true)}>
            <Plus className="w-4 h-4 ml-1" />
            إضافة كورس جديد
          </ActionButton>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-portal-border">
        <button
          onClick={() => setActiveTab('courses')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'courses' ? 'border-amber-500 text-amber-400' : 'border-transparent text-portal-muted hover:text-portal-text'
          }`}
        >
          الكورسات النشطة والمنشورة
        </button>
        <button
          onClick={() => setActiveTab('reviews')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 transition-colors ${
            activeTab === 'reviews' ? 'border-amber-500 text-amber-400' : 'border-transparent text-portal-muted hover:text-portal-text'
          }`}
        >
          مراجعة تقييمات الكورسات ({reviews.filter(r => r.status === 'PENDING').length})
        </button>
      </div>

      {activeTab === 'courses' && (
        <PortalCard className="p-6 space-y-4">
          <PortalTable
            headers={['عنوان الكورس', 'المستوى', 'فئة الحساب', 'المنصة', 'الحالة', 'تاريخ النشر', 'الإجراءات']}
          >
            {courses.map((course: any) => (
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
                <td className="py-3 px-4 ltr-code text-xs text-portal-muted">
                  {new Date(course.createdAt).toLocaleDateString('en-US')}
                </td>
                <td className="py-3 px-4">
                  <button className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors">
                    تعديل
                  </button>
                </td>
              </tr>
            ))}
          </PortalTable>
        </PortalCard>
      )}

      {activeTab === 'reviews' && (
        <PortalCard className="p-6 space-y-4">
          <PortalTable
            headers={['الطالب', 'الكورس', 'التقييم', 'التعليق', 'الحالة', 'إجراءات الاعتدال']}
          >
            {reviews.map((rev: any) => (
              <tr key={rev.id} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
                <td className="py-3 px-4 font-medium text-portal-text text-xs">
                  <div>{rev.student?.fullName || rev.user?.fullName}</div>
                  <div className="text-portal-muted text-[11px] ltr-code">{rev.student?.academyId || rev.user?.academyId}</div>
                </td>
                <td className="py-3 px-4 text-xs text-portal-text">{rev.course?.titleAr || rev.course?.slug}</td>
                <td className="py-3 px-4 flex items-center gap-1 text-amber-400 font-bold ltr-code text-xs">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {rev.rating} / 5
                </td>
                <td className="py-3 px-4 text-xs text-portal-muted max-w-xs truncate">{rev.comment || 'بدون تعليق'}</td>
                <td className="py-3 px-4">
                  <StatusBadge status={rev.status} />
                </td>
                <td className="py-3 px-4">
                  {rev.status === 'PENDING' ? (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleModerateReview(rev.id, 'APPROVED')}
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                      >
                        قبول ونشر
                      </button>
                      <button
                        onClick={() => handleModerateReview(rev.id, 'HIDDEN')}
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-red-500/10 text-red-400 hover:bg-red-500/20"
                      >
                        إخفاء
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-portal-muted">معالج</span>
                  )}
                </td>
              </tr>
            ))}
          </PortalTable>
        </PortalCard>
      )}

      {/* Create Course Modal */}
      <PortalModal isOpen={createModalOpen} onClose={() => setCreateModalOpen(false)} title="إنشاء كورس أكاديمي جديد">
        <form onSubmit={handleCreateCourse} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">عنوان الكورس (عربي)</label>
              <PortalInput required value={titleAr} onChange={(e) => setTitleAr(e.target.value)} placeholder="مثال: أساسيات التحليل الفني المتقدم" />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">عنوان الكورس (إنجليزي)</label>
              <PortalInput required value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="Advanced Technical Analysis" />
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
                <option value="LEVEL_01">Level 01: أساسيات السوق</option>
                <option value="LEVEL_02">Level 02: فئات الأصول</option>
                <option value="LEVEL_03">Level 03: استراتيجيات التداول</option>
                <option value="LEVEL_04">Level 04: إدارة المخاطر</option>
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
              <label className="block text-xs font-medium text-portal-muted mb-1">منصة التداول المدعومة</label>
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
              placeholder="وصف تفصيلي لمحتوى الكورس..."
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <ActionButton variant="secondary" onClick={() => setCreateModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري الحفظ...' : 'حفظ ونشر الكورس'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
