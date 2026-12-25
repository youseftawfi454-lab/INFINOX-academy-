'use client';

import React, { useCallback, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Eye,
  FileText,
  Layers,
  Lock,
  Plus,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { instructorsApi } from '@/portals/instructors/api';
import type { InstructorCourseRecord } from '@/portals/instructors/types';
import {
  ActionButton,
  PortalCard,
  PortalInput,
  PortalModal,
  StatusBadge,
} from '@/components/ui/StateBlocks';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

const LEVEL_LABELS: Record<string, { ar: string; en: string }> = {
  LEVEL_01: { ar: 'المستوى 01', en: 'Level 01' },
  LEVEL_02: { ar: 'المستوى 02', en: 'Level 02' },
  LEVEL_03: { ar: 'المستوى 03', en: 'Level 03' },
  LEVEL_04: { ar: 'المستوى 04', en: 'Level 04' },
  '01': { ar: 'المستوى 01', en: 'Level 01' },
  '02': { ar: 'المستوى 02', en: 'Level 02' },
  '03': { ar: 'المستوى 03', en: 'Level 03' },
  '04': { ar: 'المستوى 04', en: 'Level 04' },
};

const LEARNING_TRACK_LABELS: Record<string, { ar: string; en: string }> = {
  LEVEL_01: { ar: 'أساسيات السوق', en: 'Market Fundamentals' },
  LEVEL_02: { ar: 'فئات الأصول', en: 'Asset Classes' },
  LEVEL_03: { ar: 'استراتيجيات التداول', en: 'Trading Strategies' },
  LEVEL_04: { ar: 'إدارة المخاطر', en: 'Risk Management' },
  '01': { ar: 'أساسيات السوق', en: 'Market Fundamentals' },
  '02': { ar: 'فئات الأصول', en: 'Asset Classes' },
  '03': { ar: 'استراتيجيات التداول', en: 'Trading Strategies' },
  '04': { ar: 'إدارة المخاطر', en: 'Risk Management' },
};

const RAW_VIDEO_URL_PATTERN = /\.(mp4|mov|mkv|avi|webm)(\?|$)/i;

type CourseModuleItem = NonNullable<InstructorCourseRecord['modules']>[number];
type CourseLessonItem = CourseModuleItem['lessons'][number];

export default function InstructorCourseDetailPage() {
  const params = useParams<{ locale: string; id: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const courseId = params?.id ?? '';
  const { dir } = useLocale();
  const isAr = locale === 'ar';

  const [course, setCourse] = useState<InstructorCourseRecord | null>(null);
  const [modules, setModules] = useState<CourseModuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Module modal state
  const [moduleModalOpen, setModuleModalOpen] = useState(false);
  const [modTitleAr, setModTitleAr] = useState('');
  const [modTitleEn, setModTitleEn] = useState('');
  const [modOrder, setModOrder] = useState(1);

  // Lesson modal state
  const [lessonModuleId, setLessonModuleId] = useState<string | null>(null);
  const [lessonTitleAr, setLessonTitleAr] = useState('');
  const [lessonTitleEn, setLessonTitleEn] = useState('');
  const [lessonOrder, setLessonOrder] = useState(1);
  const [lessonDurationMin, setLessonDurationMin] = useState(10);
  const [lessonVideoAssetId, setLessonVideoAssetId] = useState('');
  const [lessonPdfAssetKey, setLessonPdfAssetKey] = useState('');
  const [lessonWatermarkEnabled, setLessonWatermarkEnabled] = useState(true);
  const [lessonIsPreview, setLessonIsPreview] = useState(false);
  const [lessonFormError, setLessonFormError] = useState<string | null>(null);

  // Course track/platform settings quick editor
  const [selectedPlatform, setSelectedPlatform] = useState<'MT4' | 'MT5' | 'IX_APP' | 'IX_SOCIAL'>('MT4');
  const [selectedLevelCode, setSelectedLevelCode] = useState('LEVEL_01');
  const [isPending, startTransition] = useTransition();

  const loadCourse = useCallback(async () => {
    if (!courseId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await instructorsApi.getCourseDetail(courseId);
      setCourse(data);
      const sortedMods = [...(data.modules ?? [])]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((m) => ({
          ...m,
          lessons: [...(m.lessons ?? [])].sort((a, b) => a.orderIndex - b.orderIndex),
        }));
      setModules(sortedMods);
      setSelectedPlatform(data.platform);
      setSelectedLevelCode(data.levelCode);
      setModOrder(sortedMods.length + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذّر تحميل تفاصيل الكورس.'
            : 'Unable to load course details.',
      );
    } finally {
      setLoading(false);
    }
  }, [courseId, isAr]);

  useEffect(() => {
    let active = true;
    if (!courseId) return;
    instructorsApi
      .getCourseDetail(courseId)
      .then((data) => {
        if (!active) return;
        setCourse(data);
        const sortedMods = [...(data.modules ?? [])]
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map((m) => ({
            ...m,
            lessons: [...(m.lessons ?? [])].sort((a, b) => a.orderIndex - b.orderIndex),
          }));
        setModules(sortedMods);
        setSelectedPlatform(data.platform);
        setSelectedLevelCode(data.levelCode);
        setModOrder(sortedMods.length + 1);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : isAr
              ? 'تعذّر تحميل تفاصيل الكورس.'
              : 'Unable to load course details.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [courseId, isAr]);

  const handleSaveCourseTrack = () => {
    if (!course) return;
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      try {
        await instructorsApi.updateCourse(course.id, {
          levelCode: selectedLevelCode,
          platform: selectedPlatform,
        });
        setSuccess(
          isAr
            ? 'تم تحديث المسار التعليمي ومنصة التداول للكورس بنجاح.'
            : 'Course educational track and platform updated successfully.',
        );
        await loadCourse();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : isAr
              ? 'تعذّر تحديث إعدادات الكورس.'
              : 'Failed to update course settings.',
        );
      }
    });
  };

  const handleAddModule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!course || !modTitleAr.trim() || !modTitleEn.trim()) return;
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      try {
        await instructorsApi.addModule(course.id, {
          titleAr: modTitleAr.trim(),
          titleEn: modTitleEn.trim(),
          orderIndex: Number(modOrder) || modules.length + 1,
        });
        setModuleModalOpen(false);
        setModTitleAr('');
        setModTitleEn('');
        setSuccess(isAr ? 'تمت إضافة الموديول بنجاح.' : 'Module added successfully.');
        await loadCourse();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : isAr
              ? 'تعذّرت إضافة الموديول.'
              : 'Failed to add module.',
        );
      }
    });
  };

  const openLessonModal = (mod: CourseModuleItem) => {
    setLessonModuleId(mod.id);
    setLessonTitleAr('');
    setLessonTitleEn('');
    setLessonOrder((mod.lessons?.length ?? 0) + 1);
    setLessonDurationMin(10);
    setLessonVideoAssetId('');
    setLessonPdfAssetKey('');
    setLessonWatermarkEnabled(true);
    setLessonIsPreview(false);
    setLessonFormError(null);
  };

  const handleAddLesson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonModuleId || !lessonTitleAr.trim() || !lessonTitleEn.trim()) return;
    setLessonFormError(null);
    setError(null);
    setSuccess(null);

    const trimmedVideoId = lessonVideoAssetId.trim();
    const trimmedPdfKey = lessonPdfAssetKey.trim();

    if (trimmedVideoId && (RAW_VIDEO_URL_PATTERN.test(trimmedVideoId) || /^https?:\/\//i.test(trimmedVideoId))) {
      setLessonFormError(
        isAr
          ? 'ممنوع إدخال روابط فيديو خام أو ملفات MP4. يُقبل فقط معرّف أصل الفيديو المشفّر (VideoAsset ID).'
          : 'Raw video URLs or MP4 links are strictly prohibited. Only an encrypted VideoAsset ID is allowed.',
      );
      return;
    }

    if (trimmedPdfKey && !/^[a-zA-Z0-9/_.-]+\.pdf$/i.test(trimmedPdfKey)) {
      setLessonFormError(
        isAr
          ? 'صيغة مفتاح ملف PDF غير صالحة. يجب أن ينتهي المفتاح بامتداد .pdf دون روابط خارجية.'
          : 'Invalid PDF asset key format. Must be an internal storage key ending in .pdf.',
      );
      return;
    }

    startTransition(async () => {
      try {
        await instructorsApi.addLesson(lessonModuleId, {
          titleAr: lessonTitleAr.trim(),
          titleEn: lessonTitleEn.trim(),
          orderIndex: Number(lessonOrder) || 1,
          durationMinutes: Math.max(1, Number(lessonDurationMin) || 1),
          isPreview: lessonIsPreview,
          ...(trimmedVideoId ? { videoAssetId: trimmedVideoId } : {}),
          ...(trimmedPdfKey ? { pdfAssetKey: trimmedPdfKey, watermarkEnabled: lessonWatermarkEnabled } : {}),
        });
        setLessonModuleId(null);
        setSuccess(
          isAr
            ? 'تمت إضافة الدرس المحمي بنجاح.'
            : 'Protected lesson added successfully.',
        );
        await loadCourse();
      } catch (err) {
        setLessonFormError(
          err instanceof Error
            ? err.message
            : isAr
              ? 'تعذّرت إضافة الدرس.'
              : 'Failed to add lesson.',
        );
      }
    });
  };

  const moveModule = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= modules.length) return;
    const copy = [...modules];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setModules(copy.map((m, i) => ({ ...m, orderIndex: i + 1 })));
    setSuccess(
      isAr
        ? 'تم تحديث ترتيب عرض الموديولات محلياً.'
        : 'Module display order updated locally.',
    );
  };

  const moveLesson = (modIndex: number, lessonIndex: number, delta: -1 | 1) => {
    const mod = modules[modIndex];
    if (!mod) return;
    const target = lessonIndex + delta;
    if (target < 0 || target >= mod.lessons.length) return;
    const nextLessons = [...mod.lessons];
    const [moved] = nextLessons.splice(lessonIndex, 1);
    nextLessons.splice(target, 0, moved);
    const updatedMod: CourseModuleItem = {
      ...mod,
      lessons: nextLessons.map((l, i) => ({ ...l, orderIndex: i + 1 })),
    };
    setModules((prev) => prev.map((item, idx) => (idx === modIndex ? updatedMod : item)));
    setSuccess(
      isAr
        ? 'تم تحديث ترتيب عرض الدروس محلياً.'
        : 'Lesson display order updated locally.',
    );
  };

  const levelLabel = course
    ? LEVEL_LABELS[course.levelCode]?.[isAr ? 'ar' : 'en'] ?? course.levelCode
    : '';
  const trackLabel = course
    ? LEARNING_TRACK_LABELS[course.levelCode]?.[isAr ? 'ar' : 'en'] ?? course.levelCode
    : '';

  return (
    <div className="space-y-6" dir={dir}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href={`/${locale}/instructors/courses`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold-cta hover:underline"
          >
            <ArrowRight className={`h-3.5 w-3.5 ${dir === 'ltr' ? 'rotate-180' : ''}`} />
            <span>{isAr ? 'العودة إلى قائمة الكورسات' : 'Back to Courses'}</span>
          </Link>
          <h1 className="text-2xl font-bold text-portal-ink flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-gold-cta" />
            <span>
              {course
                ? isAr
                  ? course.titleAr
                  : course.titleEn
                : isAr
                  ? 'إدارة الموديولات والدروس'
                  : 'Modules & Lessons Manager'}
            </span>
          </h1>
          {course ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-portal-muted">
              <span className="inline-flex items-center gap-1 rounded border border-copper-core/40 bg-portal-accentSurface px-2 py-0.5 font-semibold text-gold-cta">
                <span>{isAr ? 'المستوى:' : 'Level:'}</span>
                <span>{levelLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded border border-portal-border bg-portal-elevated px-2 py-0.5 font-medium text-portal-ink">
                <span className="text-portal-muted">{isAr ? 'المسار:' : 'Track:'}</span>
                <span>{trackLabel}</span>
              </span>
              <span>•</span>
              <span dir="ltr" className="font-mono text-gold-cta font-semibold">
                {course.requiredTierCode}
              </span>
              <span>•</span>
              <span dir="ltr" className="font-mono">
                {course.platform}
              </span>
              <StatusBadge status={course.isPublished ? 'PUBLISHED' : 'DRAFT'} />
            </div>
          ) : null}
        </div>

        <ActionButton
          variant="gold"
          onClick={() => setModuleModalOpen(true)}
          disabled={!course}
        >
          <Plus className="h-4 w-4 me-1" />
          <span>{isAr ? 'إضافة موديول جديد' : 'Add Module'}</span>
        </ActionButton>
      </div>

      {/* Zero-MP4 Security Notice */}
      <div className="rounded-card border border-copper-core/50 bg-portal-accentSurface p-4 text-xs text-portal-ink flex items-start gap-2.5">
        <ShieldCheck className="h-4 w-4 shrink-0 text-gold-cta mt-0.5" />
        <p className="leading-relaxed">
          {isAr
            ? 'حماية الفيديو والمستندات مفعّلة: لا يُسمح بإدخال روابط فيديو خام أو ملفات MP4. يتم ربط دروس الفيديو بمعرّف VideoAsset المشفّر (HLS/DASH) فقط، بينما تُربط ملفات PDF بمفتاح داخلي محمي بعلامة مائية ديناميكية للطالب.'
            : 'Strict media protection enabled: raw video URLs and MP4 links are prohibited. Video lessons link strictly via encrypted VideoAsset IDs (HLS/DASH), and PDFs use internal storage keys served with dynamic student watermarks.'}
        </p>
      </div>

      {error ? (
        <div className="rounded-card border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-400">
          {error}
        </div>
      ) : null}

      {success ? (
        <div className="rounded-card border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs text-emerald-400 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-card border border-portal-border bg-portal-card" />
          <div className="h-44 animate-pulse rounded-card border border-portal-border bg-portal-card" />
        </div>
      ) : course ? (
        <>
          {/* Track & Platform Controls */}
          <PortalCard className="p-5 space-y-4">
            <h2 className="text-sm font-bold text-portal-ink">
              {isAr ? 'المستوى الدراسي والمسار التعليمي ومنصة التداول' : 'Course Level, Learning Track & Trading Platform'}
            </h2>
            <div className="grid gap-4 sm:grid-cols-4 items-end">
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">
                  {isAr ? 'المستوى الدراسي (01–04)' : 'Course Level (01–04)'}
                </label>
                <select
                  value={selectedLevelCode}
                  onChange={(e) => setSelectedLevelCode(e.target.value)}
                  className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                >
                  <option value="LEVEL_01">{isAr ? 'المستوى 01' : 'Level 01'}</option>
                  <option value="LEVEL_02">{isAr ? 'المستوى 02' : 'Level 02'}</option>
                  <option value="LEVEL_03">{isAr ? 'المستوى 03' : 'Level 03'}</option>
                  <option value="LEVEL_04">{isAr ? 'المستوى 04' : 'Level 04'}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">
                  {isAr ? 'المسار التعليمي المرتبط' : 'Mapped Learning Track'}
                </label>
                <div className="flex h-10 items-center rounded-cta border border-portal-border bg-portal-elevated px-3 text-xs font-semibold text-portal-ink">
                  {LEARNING_TRACK_LABELS[selectedLevelCode]?.[isAr ? 'ar' : 'en'] ?? selectedLevelCode}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">
                  {isAr ? 'منصة التداول' : 'Trading Platform'}
                </label>
                <select
                  value={selectedPlatform}
                  onChange={(e) =>
                    setSelectedPlatform(e.target.value as 'MT4' | 'MT5' | 'IX_APP' | 'IX_SOCIAL')
                  }
                  dir="ltr"
                  className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                >
                  <option value="MT4">MT4</option>
                  <option value="MT5">MT5</option>
                  <option value="IX_APP">IX App</option>
                  <option value="IX_SOCIAL">IX Social</option>
                </select>
              </div>
              <div>
                <ActionButton
                  variant="secondary"
                  disabled={isPending}
                  onClick={handleSaveCourseTrack}
                  className="h-10 w-full"
                >
                  {isAr ? 'حفظ المسار والمنصة' : 'Save Track & Platform'}
                </ActionButton>
              </div>
            </div>
          </PortalCard>

          {/* Modules List */}
          {modules.length === 0 ? (
            <PortalCard className="p-10 text-center space-y-3">
              <Layers className="mx-auto h-8 w-8 text-copper-amber opacity-70" />
              <p className="text-sm font-semibold text-portal-ink">
                {isAr ? 'لا توجد موديولات مضافة بعد لهذا الكورس.' : 'No modules added yet for this course.'}
              </p>
              <ActionButton variant="gold" onClick={() => setModuleModalOpen(true)}>
                <Plus className="h-4 w-4 me-1" />
                <span>{isAr ? 'إنشاء أول موديول' : 'Create First Module'}</span>
              </ActionButton>
            </PortalCard>
          ) : (
            <div className="space-y-4">
              {modules.map((mod, modIdx) => (
                <PortalCard key={mod.id} className="overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-portal-border bg-portal-elevated px-5 py-3.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        dir="ltr"
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-copper-core/50 bg-portal-accentSurface font-mono text-xs font-bold text-gold-cta"
                      >
                        {String(mod.orderIndex).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-portal-ink">
                          {isAr ? mod.titleAr : mod.titleEn}
                        </h3>
                        <p dir="ltr" className="truncate text-[11px] text-portal-muted">
                          {isAr ? mod.titleEn : mod.titleAr}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={modIdx === 0}
                        onClick={() => moveModule(modIdx, -1)}
                        aria-label={isAr ? 'نقل لأعلى' : 'Move up'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded border border-portal-border text-portal-secondary hover:border-gold-cta hover:text-gold-cta disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={modIdx === modules.length - 1}
                        onClick={() => moveModule(modIdx, 1)}
                        aria-label={isAr ? 'نقل لأسفل' : 'Move down'}
                        className="inline-flex h-8 w-8 items-center justify-center rounded border border-portal-border text-portal-secondary hover:border-gold-cta hover:text-gold-cta disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <ActionButton variant="gold" onClick={() => openLessonModal(mod)}>
                        <Plus className="h-3.5 w-3.5 me-1" />
                        <span>{isAr ? 'إضافة درس' : 'Add Lesson'}</span>
                      </ActionButton>
                    </div>
                  </div>

                  <div className="divide-y divide-portal-border">
                    {mod.lessons.length === 0 ? (
                      <p className="px-5 py-6 text-center text-xs text-portal-muted">
                        {isAr ? 'لا توجد دروس في هذا الموديول بعد.' : 'No lessons in this module yet.'}
                      </p>
                    ) : (
                      mod.lessons.map((lesson: CourseLessonItem, lessonIdx: number) => (
                        <div
                          key={lesson.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-portal-hover"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span dir="ltr" className="font-mono text-xs text-portal-muted w-6">
                              {lesson.orderIndex}.
                            </span>
                            <div className="min-w-0 space-y-1">
                              <p className="text-xs font-semibold text-portal-ink truncate">
                                {isAr ? lesson.titleAr : lesson.titleEn}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-portal-muted">
                                <span dir="ltr" className="font-mono">
                                  {lesson.durationMinutes} min
                                </span>
                                {lesson.videoAssetId ? (
                                  <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                                    <Video className="h-3 w-3" />
                                    <span dir="ltr" className="font-mono">
                                      HLS/DASH • {lesson.videoAssetId.slice(0, 8)}
                                    </span>
                                  </span>
                                ) : null}
                                {lesson.pdfAssetKey ? (
                                  <span className="inline-flex items-center gap-1 rounded border border-gold-cta/50 bg-gold-cta/10 px-2 py-0.5 text-[10px] font-semibold text-gold-cta">
                                    <FileText className="h-3 w-3" />
                                    <span>
                                      {lesson.watermarkEnabled !== false
                                        ? isAr
                                          ? 'PDF بعلامة مائية'
                                          : 'Watermarked PDF'
                                        : 'PDF'}
                                    </span>
                                  </span>
                                ) : null}
                                {lesson.isPreview ? (
                                  <span className="inline-flex items-center gap-1 rounded border border-copper-core/50 bg-portal-accentSurface px-2 py-0.5 text-[10px] font-semibold text-portal-accentInk">
                                    <Eye className="h-3 w-3" />
                                    <span>{isAr ? 'معاينة مجانية' : 'Preview'}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] text-portal-muted">
                                    <Lock className="h-3 w-3" />
                                    <span>{isAr ? 'مقفل للمشتركين' : 'Enrolled Only'}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={lessonIdx === 0}
                              onClick={() => moveLesson(modIdx, lessonIdx, -1)}
                              aria-label={isAr ? 'رفع ترتيب الدرس' : 'Move lesson up'}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-portal-border text-portal-muted hover:border-gold-cta hover:text-gold-cta disabled:opacity-35"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={lessonIdx === mod.lessons.length - 1}
                              onClick={() => moveLesson(modIdx, lessonIdx, 1)}
                              aria-label={isAr ? 'خفض ترتيب الدرس' : 'Move lesson down'}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-portal-border text-portal-muted hover:border-gold-cta hover:text-gold-cta disabled:opacity-35"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </PortalCard>
              ))}
            </div>
          )}
        </>
      ) : null}

      {/* Add Module Modal */}
      <PortalModal
        isOpen={moduleModalOpen}
        onClose={() => setModuleModalOpen(false)}
        title={isAr ? 'إضافة موديول جديد' : 'Add New Module'}
      >
        <form onSubmit={handleAddModule} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              {isAr ? 'عنوان الموديول (عربي)' : 'Module Title (AR)'}
            </label>
            <PortalInput
              required
              value={modTitleAr}
              onChange={(e) => setModTitleAr(e.target.value)}
              placeholder={isAr ? 'مثال: بنية السوق والسيولة' : 'Arabic title'}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              {isAr ? 'عنوان الموديول (إنجليزي)' : 'Module Title (EN)'}
            </label>
            <PortalInput
              required
              dir="ltr"
              value={modTitleEn}
              onChange={(e) => setModTitleEn(e.target.value)}
              placeholder="e.g. Market Structure & Liquidity"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              {isAr ? 'رقم الترتيب' : 'Order Index'}
            </label>
            <PortalInput
              type="number"
              min={1}
              dir="ltr"
              value={modOrder}
              onChange={(e) => setModOrder(Number(e.target.value))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setModuleModalOpen(false)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ الموديول' : 'Save Module'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>

      {/* Add Protected Lesson Modal */}
      <PortalModal
        isOpen={Boolean(lessonModuleId)}
        onClose={() => setLessonModuleId(null)}
        title={isAr ? 'إضافة درس محمي (VideoAsset / PDF)' : 'Add Protected Lesson (VideoAsset / PDF)'}
      >
        <form onSubmit={handleAddLesson} className="space-y-4">
          {lessonFormError ? (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
              {lessonFormError}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                {isAr ? 'عنوان الدرس (عربي)' : 'Lesson Title (AR)'}
              </label>
              <PortalInput
                required
                value={lessonTitleAr}
                onChange={(e) => setLessonTitleAr(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                {isAr ? 'عنوان الدرس (إنجليزي)' : 'Lesson Title (EN)'}
              </label>
              <PortalInput
                required
                dir="ltr"
                value={lessonTitleEn}
                onChange={(e) => setLessonTitleEn(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                {isAr ? 'رقم الترتيب' : 'Order Index'}
              </label>
              <PortalInput
                type="number"
                min={1}
                dir="ltr"
                value={lessonOrder}
                onChange={(e) => setLessonOrder(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                {isAr ? 'المدة (بالدقائق)' : 'Duration (Minutes)'}
              </label>
              <PortalInput
                type="number"
                min={1}
                dir="ltr"
                value={lessonDurationMin}
                onChange={(e) => setLessonDurationMin(Number(e.target.value))}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              {isAr
                ? 'معرّف أصل الفيديو المشفّر (VideoAsset UUID — HLS/DASH فقط)'
                : 'Encrypted VideoAsset ID (HLS/DASH Only)'}
            </label>
            <PortalInput
              dir="ltr"
              value={lessonVideoAssetId}
              onChange={(e) => setLessonVideoAssetId(e.target.value)}
              placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              {isAr ? 'مفتاح ملف PDF الداخلي (اختياري)' : 'Internal PDF Asset Key (Optional)'}
            </label>
            <PortalInput
              dir="ltr"
              value={lessonPdfAssetKey}
              onChange={(e) => setLessonPdfAssetKey(e.target.value)}
              placeholder="books/risk-management-guide.pdf"
            />
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-portal-ink">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={lessonWatermarkEnabled}
                onChange={(e) => setLessonWatermarkEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#F5C400]"
              />
              <span>{isAr ? 'تفعيل العلامة المائية الديناميكية للـ PDF' : 'Enable PDF Dynamic Watermark'}</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={lessonIsPreview}
                onChange={(e) => setLessonIsPreview(e.target.checked)}
                className="h-4 w-4 accent-[#F5C400]"
              />
              <span>{isAr ? 'درس معاينة مجانية' : 'Free Preview Lesson'}</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setLessonModuleId(null)}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? (isAr ? 'جاري الإضافة...' : 'Adding...') : isAr ? 'حفظ الدرس' : 'Save Lesson'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
