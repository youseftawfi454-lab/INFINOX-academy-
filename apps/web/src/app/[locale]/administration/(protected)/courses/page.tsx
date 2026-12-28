'use client';

import React, { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import type { AccountTierCode, AdminInstructorRecord } from '@/portals/administration/types';
import {
  ActionButton,
  PortalCard,
  PortalInput,
  PortalModal,
  PortalTable,
  ProblemAlert,
} from '@/components/ui/StateBlocks';
import {
  formatPublishStatusLabel,
  formatSafeDate,
  formatVideoStatusLabel,
} from '@/lib/i18n/friendly-error';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Star,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';

type PlatformCode = 'MT4' | 'MT5' | 'IX_APP' | 'IX_SOCIAL';
type PublishStatus = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
type LessonType = 'ENCRYPTED_VIDEO' | 'ARTICLE' | 'LIVE_REPLAY';

interface LevelOption {
  id: string;
  code: string;
  titleAr: string;
  titleEn: string;
  sortOrder: number;
}

interface LessonVideoAsset {
  id: string;
  providerVideoId: string;
  title: string;
  status: string;
  durationSeconds: number;
  errorMessage?: string | null;
}

interface AdminLesson {
  id: string;
  sortOrder: number;
  titleAr: string;
  titleEn: string;
  lessonType: LessonType;
  durationSeconds: number;
  videoAssetId?: string | null;
  videoAsset?: LessonVideoAsset | null;
  isPreview: boolean;
  publishStatus: PublishStatus;
  contentAr?: string | null;
  contentEn?: string | null;
}

interface AdminModule {
  id: string;
  sortOrder: number;
  titleAr: string;
  titleEn: string;
  lessons: AdminLesson[];
}

interface AdminCourseItem {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  summaryAr?: string;
  summaryEn?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  levelId?: string;
  instructorId?: string;
  requiredTier?: AccountTierCode;
  targetPlatforms?: PlatformCode[];
  publishStatus?: PublishStatus;
  estimatedMinutes?: number;
  isExclusive?: boolean;
  createdAt?: string | null;
  publishedAt?: string | null;
  level?: { id?: string; code?: string; titleAr?: string; titleEn?: string };
  instructor?: { id?: string; user?: { fullName?: string } };
  _count?: { modules?: number; enrollments?: number };
  modules?: AdminModule[];
}

interface CourseReviewRow {
  id: string;
  rating: number;
  comment?: string | null;
  status: string;
  student?: { fullName?: string; academyId?: string };
  user?: { fullName?: string; academyId?: string };
  course?: { titleAr?: string; slug?: string };
}

const ALL_PLATFORMS: PlatformCode[] = ['MT4', 'MT5', 'IX_APP', 'IX_SOCIAL'];

function slugifyCourse(value: string): string {
  const cleaned = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || `course-${Date.now().toString(36)}`;
}

function getPublishBadgeClass(status: string | undefined): string {
  if (status === 'PUBLISHED') {
    return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  }
  if (status === 'ARCHIVED') {
    return 'bg-zinc-500/15 text-zinc-400 border-zinc-500/30';
  }
  return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
}

function getVideoBadgeClass(status: string | undefined): string {
  if (status === 'ENCRYPTED') return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  if (status === 'FAILED') return 'bg-red-500/15 text-red-400 border-red-500/30';
  return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
}

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<AdminCourseItem[]>([]);
  const [levels, setLevels] = useState<LevelOption[]>([]);
  const [instructors, setInstructors] = useState<AdminInstructorRecord[]>([]);
  const [reviews, setReviews] = useState<CourseReviewRow[]>([]);
  const [ffmpegStatus, setFfmpegStatus] = useState<{
    available: boolean;
    messageAr: string;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<'courses' | 'reviews'>('courses');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Course Create / Edit Modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<AdminCourseItem | null>(null);
  const [slug, setSlug] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [summaryAr, setSummaryAr] = useState('');
  const [summaryEn, setSummaryEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [levelId, setLevelId] = useState('');
  const [instructorId, setInstructorId] = useState('');
  const [requiredTier, setRequiredTier] = useState<AccountTierCode>('ACADEMY_FREE');
  const [targetPlatforms, setTargetPlatforms] = useState<PlatformCode[]>(['MT5']);
  const [publishStatus, setPublishStatus] = useState<PublishStatus>('PUBLISHED');
  const [estimatedMinutes, setEstimatedMinutes] = useState(60);

  // Module & Lesson Management inside Edit Modal
  const [newModTitleAr, setNewModTitleAr] = useState('');
  const [newModTitleEn, setNewModTitleEn] = useState('');
  const [activeLessonModuleId, setActiveLessonModuleId] = useState<string | null>(null);
  const [lessonTitleAr, setLessonTitleAr] = useState('');
  const [lessonTitleEn, setLessonTitleEn] = useState('');
  const [lessonType, setLessonType] = useState<LessonType>('ENCRYPTED_VIDEO');
  const [lessonPreview, setLessonPreview] = useState(false);
  const [lessonStatus, setLessonStatus] = useState<PublishStatus>('PUBLISHED');
  const [editingLesson, setEditingLesson] = useState<AdminLesson | null>(null);

  // Direct MP4 upload per lesson
  const [uploadingLessonId, setUploadingLessonId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const pollingTimerRef = useRef<number | null>(null);

  // Delete confirmation modal
  const [confirmDeleteCourse, setConfirmDeleteCourse] = useState<AdminCourseItem | null>(null);

  const showSuccess = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice((prev) => (prev === message ? null : prev)), 4000);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, rRes, lRes, iRes, sysRes] = await Promise.all([
        administrationApi.listCourses(),
        administrationApi.listReviewsForModeration(),
        administrationApi.listCourseLevels().catch(() => [] as LevelOption[]),
        administrationApi.listInstructors().catch(() => ({ items: [] as AdminInstructorRecord[] })),
        administrationApi.getVideoSystemStatus().catch(() => null),
      ]);
      const courseList = Array.isArray(cRes) ? cRes : (cRes.items ?? []);
      setCourses(courseList as unknown as AdminCourseItem[]);
      setReviews((rRes.courseReviews ?? []) as unknown as CourseReviewRow[]);
      setLevels(Array.isArray(lRes) ? lRes : []);
      setInstructors(Array.isArray(iRes?.items) ? iRes.items : []);
      if (sysRes?.ffmpeg) {
        setFfmpegStatus({
          available: sysRes.ffmpeg.available,
          messageAr: sysRes.ffmpeg.messageAr,
        });
      }
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
    return () => {
      if (pollingTimerRef.current) window.clearInterval(pollingTimerRef.current);
    };
  }, [fetchData]);

  const reloadEditingCourse = useCallback(async (courseId: string) => {
    try {
      const detail = (await administrationApi.getAdminCourseDetail(courseId)) as unknown as AdminCourseItem;
      setEditingCourse(detail);
      return detail;
    } catch (err) {
      setError(err);
      return null;
    }
  }, []);

  // Poll transcoding video statuses automatically while Edit Modal is open
  useEffect(() => {
    if (pollingTimerRef.current) {
      window.clearInterval(pollingTimerRef.current);
      pollingTimerRef.current = null;
    }
    if (!courseModalOpen || !editingCourse) return;

    const hasPendingVideo = (editingCourse.modules ?? []).some((mod) =>
      (mod.lessons ?? []).some((lesson) => {
        const s = lesson.videoAsset?.status;
        return s === 'UPLOADING' || s === 'QUEUED' || s === 'TRANSCODING';
      }),
    );

    if (!hasPendingVideo) return;

    pollingTimerRef.current = window.setInterval(() => {
      void reloadEditingCourse(editingCourse.id);
    }, 4000);

    return () => {
      if (pollingTimerRef.current) {
        window.clearInterval(pollingTimerRef.current);
        pollingTimerRef.current = null;
      }
    };
  }, [courseModalOpen, editingCourse, reloadEditingCourse]);

  const openCreateModal = () => {
    setEditingCourse(null);
    setSlug('');
    setTitleAr('');
    setTitleEn('');
    setSummaryAr('');
    setSummaryEn('');
    setDescriptionAr('');
    setDescriptionEn('');
    setLevelId(levels[0]?.id ?? '');
    setInstructorId(instructors[0]?.id ?? '');
    setRequiredTier('ACADEMY_FREE');
    setTargetPlatforms(['MT5']);
    setPublishStatus('PUBLISHED');
    setEstimatedMinutes(60);
    setActiveLessonModuleId(null);
    setEditingLesson(null);
    setCourseModalOpen(true);
  };

  const openEditModal = async (course: AdminCourseItem) => {
    setError(null);
    const detail = (await reloadEditingCourse(course.id)) ?? course;
    setSlug(detail.slug ?? '');
    setTitleAr(detail.titleAr ?? '');
    setTitleEn(detail.titleEn ?? '');
    setSummaryAr(detail.summaryAr ?? '');
    setSummaryEn(detail.summaryEn ?? '');
    setDescriptionAr(detail.descriptionAr ?? '');
    setDescriptionEn(detail.descriptionEn ?? '');
    setLevelId(detail.levelId ?? detail.level?.id ?? levels[0]?.id ?? '');
    setInstructorId(detail.instructorId ?? detail.instructor?.id ?? instructors[0]?.id ?? '');
    setRequiredTier(detail.requiredTier ?? 'ACADEMY_FREE');
    setTargetPlatforms(
      Array.isArray(detail.targetPlatforms) && detail.targetPlatforms.length > 0
        ? detail.targetPlatforms
        : ['MT5'],
    );
    setPublishStatus(detail.publishStatus ?? 'DRAFT');
    setEstimatedMinutes(detail.estimatedMinutes ?? 60);
    setActiveLessonModuleId(null);
    setEditingLesson(null);
    setCourseModalOpen(true);
  };

  const togglePlatform = (code: PlatformCode) => {
    setTargetPlatforms((prev) => {
      if (prev.includes(code)) {
        return prev.length > 1 ? prev.filter((p) => p !== code) : prev;
      }
      return [...prev, code];
    });
  };

  const handleSaveCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleAr.trim() || !titleEn.trim() || !levelId) {
      setError(new Error('يرجى إدخال عنوان الكورس بالعربية والإنجليزية وتحديد المستوى.'));
      return;
    }

    const safeSummaryAr = summaryAr.trim().length >= 5 ? summaryAr.trim() : descriptionAr.trim().slice(0, 120) || titleAr.trim();
    const safeSummaryEn = summaryEn.trim().length >= 5 ? summaryEn.trim() : descriptionEn.trim().slice(0, 120) || titleEn.trim();
    const safeDescAr = descriptionAr.trim().length >= 10 ? descriptionAr.trim() : `${safeSummaryAr} — محتوى تدريبي من أكاديمية إنفينوكس`;
    const safeDescEn = descriptionEn.trim().length >= 10 ? descriptionEn.trim() : `${safeSummaryEn} — INFINOX Academy training course`;

    startTransition(async () => {
      try {
        if (editingCourse) {
          await administrationApi.updateCourse(editingCourse.id, {
            titleAr: titleAr.trim(),
            titleEn: titleEn.trim(),
            summaryAr: safeSummaryAr,
            summaryEn: safeSummaryEn,
            descriptionAr: safeDescAr,
            descriptionEn: safeDescEn,
            levelId,
            ...(instructorId ? { instructorId } : {}),
            requiredTier,
            targetPlatforms,
            publishStatus,
            estimatedMinutes: Math.max(0, Number(estimatedMinutes) || 0),
          });
          showSuccess('تم تحديث بيانات الكورس بنجاح.');
          await reloadEditingCourse(editingCourse.id);
        } else {
          const finalSlug = slugifyCourse(slug.trim() || titleEn.trim());
          await administrationApi.createCourse({
            slug: finalSlug,
            titleAr: titleAr.trim(),
            titleEn: titleEn.trim(),
            summaryAr: safeSummaryAr,
            summaryEn: safeSummaryEn,
            descriptionAr: safeDescAr,
            descriptionEn: safeDescEn,
            levelId,
            ...(instructorId ? { instructorId } : {}),
            requiredTier,
            targetPlatforms,
            publishStatus,
            estimatedMinutes: Math.max(0, Number(estimatedMinutes) || 0),
          });
          showSuccess('تم إنشاء الكورس بنجاح.');
          setCourseModalOpen(false);
        }
        await fetchData();
      } catch (err) {
        setError(err);
      }
    });
  };

  const handleToggleCourseStatus = async (course: AdminCourseItem) => {
    const nextStatus: PublishStatus = course.publishStatus === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    try {
      await administrationApi.updateCourse(course.id, { publishStatus: nextStatus });
      showSuccess(nextStatus === 'PUBLISHED' ? 'تم تفعيل ونشر الكورس.' : 'تم إيقاف نشر الكورس.');
      await fetchData();
    } catch (err) {
      setError(err);
    }
  };

  const handleConfirmDeleteCourse = async () => {
    if (!confirmDeleteCourse) return;
    try {
      await administrationApi.deleteCourse(confirmDeleteCourse.id);
      showSuccess('تم حذف الكورس بنجاح.');
      setConfirmDeleteCourse(null);
      if (editingCourse?.id === confirmDeleteCourse.id) {
        setCourseModalOpen(false);
        setEditingCourse(null);
      }
      await fetchData();
    } catch (err) {
      setError(err);
    }
  };

  const handleAddModule = async () => {
    if (!editingCourse || !newModTitleAr.trim() || !newModTitleEn.trim()) return;
    try {
      const nextSort = (editingCourse.modules?.length ?? 0) + 1;
      await administrationApi.addModule(editingCourse.id, {
        sortOrder: nextSort,
        titleAr: newModTitleAr.trim(),
        titleEn: newModTitleEn.trim(),
      });
      setNewModTitleAr('');
      setNewModTitleEn('');
      await reloadEditingCourse(editingCourse.id);
      showSuccess('تمت إضافة الوحدة التعليمية.');
    } catch (err) {
      setError(err);
    }
  };

  const handleDeleteModule = async (moduleId: string) => {
    if (!editingCourse) return;
    if (!window.confirm('هل أنت متأكد من حذف هذه الوحدة وجميع دروسها؟')) return;
    try {
      await administrationApi.deleteModule(moduleId);
      await reloadEditingCourse(editingCourse.id);
      showSuccess('تم حذف الوحدة.');
    } catch (err) {
      setError(err);
    }
  };

  const resetLessonForm = () => {
    setActiveLessonModuleId(null);
    setEditingLesson(null);
    setLessonTitleAr('');
    setLessonTitleEn('');
    setLessonType('ENCRYPTED_VIDEO');
    setLessonPreview(false);
    setLessonStatus('PUBLISHED');
  };

  const handleSaveLesson = async (moduleId: string) => {
    if (!editingCourse || !lessonTitleAr.trim() || !lessonTitleEn.trim()) return;
    try {
      if (editingLesson) {
        await administrationApi.updateLesson(editingLesson.id, {
          titleAr: lessonTitleAr.trim(),
          titleEn: lessonTitleEn.trim(),
          lessonType,
          isPreview: lessonPreview,
          publishStatus: lessonStatus,
        });
        showSuccess('تم تحديث الدرس.');
      } else {
        const mod = (editingCourse.modules ?? []).find((m) => m.id === moduleId);
        const nextSort = (mod?.lessons?.length ?? 0) + 1;
        await administrationApi.addLesson(moduleId, {
          sortOrder: nextSort,
          titleAr: lessonTitleAr.trim(),
          titleEn: lessonTitleEn.trim(),
          lessonType,
          isPreview: lessonPreview,
          publishStatus: lessonStatus,
        });
        showSuccess('تمت إضافة الدرس.');
      }
      resetLessonForm();
      await reloadEditingCourse(editingCourse.id);
    } catch (err) {
      setError(err);
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    if (!editingCourse) return;
    if (!window.confirm('هل أنت متأكد من حذف هذا الدرس؟')) return;
    try {
      await administrationApi.deleteLesson(lessonId);
      await reloadEditingCourse(editingCourse.id);
      showSuccess('تم حذف الدرس.');
    } catch (err) {
      setError(err);
    }
  };

  const handleUploadLessonVideo = async (lesson: AdminLesson, file: File | null) => {
    if (!file || !editingCourse) return;
    if (!file.name.toLowerCase().endsWith('.mp4') && file.type !== 'video/mp4') {
      setError(new Error('يرجى اختيار ملف فيديو بصيغة MP4 فقط.'));
      return;
    }

    setUploadingLessonId(lesson.id);
    setUploadProgress(0);
    setError(null);
    try {
      await administrationApi.uploadVideoMp4({
        file,
        title: lesson.titleAr || lesson.titleEn || file.name,
        lessonId: lesson.id,
        onProgress: (pct) => setUploadProgress(pct),
      });
      showSuccess('تم رفع الفيديو بنجاح وبدأت معالجته وحمايته تلقائيًا.');
      await reloadEditingCourse(editingCourse.id);
    } catch (err) {
      setError(err);
    } finally {
      setUploadingLessonId(null);
      setUploadProgress(0);
    }
  };

  const handleDeleteLessonVideo = async (lesson: AdminLesson) => {
    if (!editingCourse || !lesson.videoAssetId) return;
    if (!window.confirm('هل تريد حذف فيديو هذا الدرس نهائيًا من الخادم؟')) return;
    try {
      await administrationApi.deleteVideoAsset(lesson.videoAssetId);
      await reloadEditingCourse(editingCourse.id);
      showSuccess('تم حذف الفيديو بنجاح.');
    } catch (err) {
      setError(err);
    }
  };

  const handleModerateReview = async (reviewId: string, status: 'APPROVED' | 'HIDDEN') => {
    try {
      await administrationApi.moderateCourseReview(reviewId, status, 'Admin moderation review action');
      await fetchData();
      showSuccess(status === 'APPROVED' ? 'تم نشر التقييم.' : 'تم إخفاء التقييم.');
    } catch (err) {
      setError(err);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-portal-ink flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-gold-cta shrink-0" />
            إدارة الكورسات والدروس والتقييمات
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            إنشاء وتعديل الكورسات، إدارة الوحدات والدروس، ورفع فيديوهات MP4 التي تُعالج وتُحمى تلقائيًا.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ActionButton variant="gold" onClick={openCreateModal}>
            <Plus className="w-4 h-4 ms-1" />
            إضافة كورس جديد
          </ActionButton>
        </div>
      </div>

      {ffmpegStatus && !ffmpegStatus.available && (
        <div className="flex items-start gap-3 rounded-card border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-400 mt-0.5" />
          <div>
            <p className="font-bold text-amber-300">تنبيه للإدارة: خدمة معالجة الفيديو غير مفعلة على السيرفر</p>
            <p className="mt-1 text-amber-200/90">{ffmpegStatus.messageAr}</p>
          </div>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error ? <ProblemAlert error={error} /> : null}

      {/* Tabs */}
      <div className="flex border-b border-portal-border overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('courses')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'courses'
              ? 'border-gold-cta text-gold-cta'
              : 'border-transparent text-portal-muted hover:text-portal-ink'
          }`}
        >
          الكورسات ({courses.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('reviews')}
          className={`pb-3 px-4 font-semibold text-sm border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'reviews'
              ? 'border-gold-cta text-gold-cta'
              : 'border-transparent text-portal-muted hover:text-portal-ink'
          }`}
        >
          تقييمات الكورسات ({reviews.filter((r) => r.status === 'PENDING').length} بانتظار المراجعة)
        </button>
      </div>

      {activeTab === 'courses' && (
        <PortalCard className="p-3 sm:p-6 space-y-4">
          {loading ? (
            <div className="py-12 text-center text-sm text-portal-muted flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              جاري تحميل الكورسات...
            </div>
          ) : courses.length === 0 ? (
            <div className="py-12 text-center text-sm text-portal-muted">
              لا توجد كورسات مسجلة حاليًا. اضغط &quot;إضافة كورس جديد&quot; للبدء.
            </div>
          ) : (
            <PortalTable
              headers={[
                'عنوان الكورس',
                'المستوى',
                'فئة الحساب',
                'المنصة',
                'الحالة',
                'تاريخ النشر',
                'الإجراءات',
              ]}
            >
              {courses.map((course) => (
                <tr key={course.id} className="hover:bg-portal-elevated/40 transition-colors">
                  <td className="py-3 px-4 font-medium text-portal-ink text-xs min-w-[200px]">
                    <div>{course.titleAr}</div>
                    <div className="text-portal-muted text-[11px] ltr-code">{course.titleEn}</div>
                  </td>
                  <td className="py-3 px-4 ltr-code text-xs text-portal-ink whitespace-nowrap">
                    {course.level?.code || '—'}
                  </td>
                  <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-semibold whitespace-nowrap">
                    {course.requiredTier || '—'}
                  </td>
                  <td className="py-3 px-4 ltr-code text-xs text-portal-muted whitespace-nowrap">
                    {Array.isArray(course.targetPlatforms) && course.targetPlatforms.length > 0
                      ? course.targetPlatforms.join(' / ')
                      : '—'}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${getPublishBadgeClass(
                        course.publishStatus,
                      )}`}
                    >
                      {formatPublishStatusLabel(course.publishStatus, 'ar')}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-portal-muted whitespace-nowrap">
                    {course.publishStatus === 'PUBLISHED'
                      ? formatSafeDate(course.publishedAt ?? course.createdAt, 'ar', 'غير منشور')
                      : 'غير منشور'}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void openEditModal(course)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleCourseStatus(course)}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded border border-portal-border text-portal-secondary hover:text-portal-ink hover:border-copper-core transition-colors"
                      >
                        {course.publishStatus === 'PUBLISHED' ? 'تعطيل' : 'تفعيل'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCourse(course)}
                        className="p-1.5 text-xs rounded bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors"
                        title="حذف الكورس"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </PortalTable>
          )}
        </PortalCard>
      )}

      {activeTab === 'reviews' && (
        <PortalCard className="p-3 sm:p-6 space-y-4">
          {reviews.length === 0 ? (
            <div className="py-10 text-center text-sm text-portal-muted">لا توجد تقييمات حاليًا.</div>
          ) : (
            <PortalTable
              headers={['الطالب', 'الكورس', 'التقييم', 'التعليق', 'الحالة', 'الإجراءات']}
            >
              {reviews.map((rev) => (
                <tr key={rev.id} className="hover:bg-portal-elevated/40 transition-colors">
                  <td className="py-3 px-4 font-medium text-portal-ink text-xs min-w-[140px]">
                    <div>{rev.student?.fullName || rev.user?.fullName || '—'}</div>
                    <div className="text-portal-muted text-[11px] ltr-code">
                      {rev.student?.academyId || rev.user?.academyId || ''}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-portal-ink">
                    {rev.course?.titleAr || rev.course?.slug || '—'}
                  </td>
                  <td className="py-3 px-4 text-amber-400 font-bold ltr-code text-xs whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {rev.rating} / 5
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-portal-muted max-w-xs truncate">
                    {rev.comment || 'بدون تعليق'}
                  </td>
                  <td className="py-3 px-4 text-xs whitespace-nowrap">
                    <span className="text-portal-secondary font-medium">
                      {rev.status === 'APPROVED'
                        ? 'معتمد'
                        : rev.status === 'HIDDEN'
                          ? 'مخفي'
                          : 'قيد المراجعة'}
                    </span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      {rev.status !== 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => void handleModerateReview(rev.id, 'APPROVED')}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25"
                        >
                          قبول
                        </button>
                      )}
                      {rev.status !== 'HIDDEN' && (
                        <button
                          type="button"
                          onClick={() => void handleModerateReview(rev.id, 'HIDDEN')}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-red-500/10 text-red-400 hover:bg-red-500/20"
                        >
                          إخفاء
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </PortalTable>
          )}
        </PortalCard>
      )}

      {/* Create / Edit Course Modal */}
      <PortalModal
        isOpen={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        title={editingCourse ? `تعديل الكورس: ${editingCourse.titleAr}` : 'إنشاء كورس جديد'}
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleSaveCourse} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">العنوان (عربي)</label>
              <PortalInput
                required
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                placeholder="أساسيات التحليل الفني"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">العنوان (إنجليزي)</label>
              <PortalInput
                required
                dir="ltr"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="Technical Analysis Basics"
              />
            </div>
          </div>

          {!editingCourse && (
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                الرابط المختصر (Slug بالإنجليزية — يُنشأ تلقائيًا إذا تُرك فارغًا)
              </label>
              <PortalInput
                dir="ltr"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="technical-analysis-basics"
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">ملخص قصير (عربي)</label>
              <PortalInput
                value={summaryAr}
                onChange={(e) => setSummaryAr(e.target.value)}
                placeholder="ملخص سريع يظهر في بطاقة الكورس..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">ملخص قصير (إنجليزي)</label>
              <PortalInput
                dir="ltr"
                value={summaryEn}
                onChange={(e) => setSummaryEn(e.target.value)}
                placeholder="Short summary for course card..."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">الوصف الكامل (عربي)</label>
              <textarea
                rows={3}
                value={descriptionAr}
                onChange={(e) => setDescriptionAr(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                placeholder="وصف تفصيلي لمحتوى الكورس..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">الوصف الكامل (إنجليزي)</label>
              <textarea
                rows={3}
                dir="ltr"
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                placeholder="Detailed course description..."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">المستوى</label>
              <select
                required
                value={levelId}
                onChange={(e) => setLevelId(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="">اختر المستوى</option>
                {levels.map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {lvl.code} — {lvl.titleAr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">فئة الحساب</label>
              <select
                value={requiredTier}
                onChange={(e) => setRequiredTier(e.target.value as AccountTierCode)}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none ltr-code"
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
                onChange={(e) => setPublishStatus(e.target.value as PublishStatus)}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="PUBLISHED">مفعل (منشور)</option>
                <option value="DRAFT">غير مفعل (مسودة)</option>
                <option value="IN_REVIEW">قيد المراجعة</option>
                <option value="ARCHIVED">مؤرشف</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">المدة التقديرية (دقيقة)</label>
              <PortalInput
                type="number"
                min={0}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">المحاضر</label>
              <select
                value={instructorId}
                onChange={(e) => setInstructorId(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="">تعيين تلقائي</option>
                {instructors.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.user?.fullName || inst.id}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">منصات التداول</label>
              <div className="flex flex-wrap gap-2">
                {ALL_PLATFORMS.map((p) => {
                  const selected = targetPlatforms.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => togglePlatform(p)}
                      className={`px-3 py-1.5 rounded-cta text-xs font-semibold border transition-colors ltr-code ${
                        selected
                          ? 'bg-gold-cta text-ink-onGold border-gold-cta'
                          : 'border-portal-border text-portal-secondary hover:border-copper-core'
                      }`}
                    >
                      {p.replace('_', ' ')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-portal-border">
            {editingCourse ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteCourse(editingCourse)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-cta text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف الكورس
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <ActionButton variant="secondary" onClick={() => setCourseModalOpen(false)}>
                إغلاق
              </ActionButton>
              <ActionButton variant="gold" type="submit" disabled={isPending}>
                {isPending ? 'جاري الحفظ...' : editingCourse ? 'حفظ تعديلات الكورس' : 'إنشاء الكورس'}
              </ActionButton>
            </div>
          </div>
        </form>

        {/* Modules & Lessons Management Section (shown when editing existing course) */}
        {editingCourse && (
          <div className="mt-6 pt-5 border-t border-portal-border space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-portal-ink flex items-center gap-2">
                <Video className="w-4 h-4 text-gold-cta" />
                إدارة الوحدات والدروس وفيديوهات MP4
              </h4>
              <span className="text-[11px] text-portal-muted">
                يُقبل رفع ملفات MP4 مباشرة وتُحوَّل وتُحمى تلقائيًا على الخادم
              </span>
            </div>

            {/* Add Module bar */}
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 rounded-lg border border-portal-border bg-portal-elevated/40 p-3">
              <PortalInput
                className="sm:col-span-2"
                placeholder="عنوان الوحدة الجديدة (عربي)"
                value={newModTitleAr}
                onChange={(e) => setNewModTitleAr(e.target.value)}
              />
              <PortalInput
                className="sm:col-span-2"
                dir="ltr"
                placeholder="Module title (English)"
                value={newModTitleEn}
                onChange={(e) => setNewModTitleEn(e.target.value)}
              />
              <ActionButton variant="gold" onClick={() => void handleAddModule()}>
                + إضافة وحدة
              </ActionButton>
            </div>

            {/* Existing Modules */}
            <div className="space-y-3">
              {(editingCourse.modules ?? []).length === 0 ? (
                <p className="text-xs text-portal-muted text-center py-4">
                  لا توجد وحدات بعد. أضف أول وحدة لإدراج الدروس ورفع الفيديوهات.
                </p>
              ) : (
                (editingCourse.modules ?? []).map((mod) => (
                  <div
                    key={mod.id}
                    className="rounded-lg border border-portal-border bg-portal-elevated/20 p-3 sm:p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-portal-ink">
                          {mod.sortOrder}. {mod.titleAr}
                        </p>
                        <p className="text-[11px] text-portal-muted ltr-code">{mod.titleEn}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            resetLessonForm();
                            setActiveLessonModuleId(mod.id);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-gold-cta/15 text-gold-cta hover:bg-gold-cta/25"
                        >
                          + إضافة درس
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteModule(mod.id)}
                          className="p-1.5 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20"
                          title="حذف الوحدة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Add / Edit Lesson Form */}
                    {activeLessonModuleId === mod.id && (
                      <div className="rounded-lg border border-gold-cta/40 bg-portal-card p-3 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <PortalInput
                            placeholder="عنوان الدرس (عربي)"
                            value={lessonTitleAr}
                            onChange={(e) => setLessonTitleAr(e.target.value)}
                          />
                          <PortalInput
                            dir="ltr"
                            placeholder="Lesson title (English)"
                            value={lessonTitleEn}
                            onChange={(e) => setLessonTitleEn(e.target.value)}
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={lessonType}
                            onChange={(e) => setLessonType(e.target.value as LessonType)}
                            className="rounded-cta border border-portal-border bg-portal-input px-2.5 py-2 text-xs text-portal-ink"
                          >
                            <option value="ENCRYPTED_VIDEO">درس فيديو</option>
                            <option value="ARTICLE">مقال نصي</option>
                            <option value="LIVE_REPLAY">تسجيل جلسة مباشرة</option>
                          </select>
                          <select
                            value={lessonStatus}
                            onChange={(e) => setLessonStatus(e.target.value as PublishStatus)}
                            className="rounded-cta border border-portal-border bg-portal-input px-2.5 py-2 text-xs text-portal-ink"
                          >
                            <option value="PUBLISHED">مفعل (منشور)</option>
                            <option value="DRAFT">غير مفعل (مسودة)</option>
                          </select>
                          <label className="flex items-center gap-2 text-xs text-portal-secondary px-2">
                            <input
                              type="checkbox"
                              checked={lessonPreview}
                              onChange={(e) => setLessonPreview(e.target.checked)}
                              className="accent-amber-500"
                            />
                            متاح كمعاينة مجانية
                          </label>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <ActionButton variant="secondary" onClick={resetLessonForm}>
                            إلغاء
                          </ActionButton>
                          <ActionButton variant="gold" onClick={() => void handleSaveLesson(mod.id)}>
                            {editingLesson ? 'حفظ تعديل الدرس' : 'إضافة الدرس'}
                          </ActionButton>
                        </div>
                      </div>
                    )}

                    {/* Lessons List */}
                    <div className="space-y-2">
                      {(mod.lessons ?? []).length === 0 ? (
                        <p className="text-[11px] text-portal-muted">لا توجد دروس في هذه الوحدة بعد.</p>
                      ) : (
                        (mod.lessons ?? []).map((lesson) => {
                          const isUploadingThis = uploadingLessonId === lesson.id;
                          return (
                            <div
                              key={lesson.id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-lg border border-portal-border bg-portal-card p-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-xs font-semibold text-portal-ink">
                                    {lesson.sortOrder}. {lesson.titleAr}
                                  </span>
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getPublishBadgeClass(
                                      lesson.publishStatus,
                                    )}`}
                                  >
                                    {formatPublishStatusLabel(lesson.publishStatus, 'ar')}
                                  </span>
                                  {lesson.videoAsset ? (
                                    <span
                                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getVideoBadgeClass(
                                        lesson.videoAsset.status,
                                      )}`}
                                    >
                                      الفيديو: {formatVideoStatusLabel(lesson.videoAsset.status, 'ar')}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-portal-muted">بدون فيديو</span>
                                  )}
                                </div>
                                {lesson.videoAsset?.status === 'FAILED' && lesson.videoAsset.errorMessage && (
                                  <p className="text-[11px] text-red-400">{lesson.videoAsset.errorMessage}</p>
                                )}
                                {isUploadingThis && (
                                  <div className="w-full max-w-xs space-y-1 pt-1">
                                    <div className="h-1.5 w-full rounded bg-portal-elevated overflow-hidden">
                                      <div
                                        className="h-full bg-gold-cta transition-all"
                                        style={{ width: `${uploadProgress}%` }}
                                      />
                                    </div>
                                    <p className="text-[10px] text-gold-cta">
                                      جاري الرفع: {uploadProgress}%
                                    </p>
                                  </div>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded bg-gold-cta/15 text-gold-cta hover:bg-gold-cta/25 transition-colors">
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>{lesson.videoAsset ? 'تبديل MP4' : 'رفع MP4'}</span>
                                  <input
                                    type="file"
                                    accept="video/mp4,.mp4"
                                    className="hidden"
                                    disabled={isUploadingThis}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0] ?? null;
                                      void handleUploadLessonVideo(lesson, f);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                {lesson.videoAssetId && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteLessonVideo(lesson)}
                                    className="px-2 py-1.5 text-[11px] font-semibold rounded bg-red-500/10 text-red-400 hover:bg-red-500/20"
                                  >
                                    حذف الفيديو
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveLessonModuleId(mod.id);
                                    setEditingLesson(lesson);
                                    setLessonTitleAr(lesson.titleAr);
                                    setLessonTitleEn(lesson.titleEn);
                                    setLessonType(lesson.lessonType);
                                    setLessonPreview(lesson.isPreview);
                                    setLessonStatus(lesson.publishStatus);
                                  }}
                                  className="p-1.5 rounded border border-portal-border text-portal-secondary hover:text-portal-ink"
                                  title="تعديل الدرس"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteLesson(lesson.id)}
                                  className="p-1.5 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20"
                                  title="حذف الدرس"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </PortalModal>

      {/* Delete Course Confirmation Modal */}
      <PortalModal
        isOpen={Boolean(confirmDeleteCourse)}
        onClose={() => setConfirmDeleteCourse(null)}
        title="تأكيد حذف الكورس"
      >
        <p className="text-sm text-portal-secondary leading-relaxed">
          هل أنت متأكد من حذف الكورس{' '}
          <span className="font-bold text-portal-ink">{confirmDeleteCourse?.titleAr}</span> وجميع
          الوحدات والدروس المرتبطة به؟ لا يمكن التراجع عن هذا الإجراء.
        </p>
        <div className="flex justify-end gap-2 pt-4">
          <ActionButton variant="secondary" onClick={() => setConfirmDeleteCourse(null)}>
            إلغاء
          </ActionButton>
          <ActionButton variant="danger" onClick={() => void handleConfirmDeleteCourse()}>
            تأكيد الحذف
          </ActionButton>
        </div>
      </PortalModal>
    </div>
  );
}
