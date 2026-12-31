'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { administrationApi } from '@/portals/administration/api';
import {
  buildCourseCreatePayload,
  DEFAULT_MAX_VIDEO_BYTES,
  formatDurationLabel,
  formatFileSize,
  isSupportedVideoFile,
  type LessonUploadTracker,
} from '@/portals/administration/course-upload-helpers';
import type { AccountTierCode, AdminInstructorRecord } from '@/portals/administration/types';
import { ProtectedVideoPlayer } from '@/components/video/ProtectedVideoPlayer';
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
  getFriendlyErrorCopy,
} from '@/lib/i18n/friendly-error';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  Film,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  Video,
  X,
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
  createdAt?: string | null;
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
  thumbnailKey?: string | null;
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

type ConfirmTarget =
  | { kind: 'course'; course: AdminCourseItem }
  | { kind: 'module'; mod: AdminModule }
  | { kind: 'lesson'; lesson: AdminLesson }
  | { kind: 'video'; lesson: AdminLesson };

const ALL_PLATFORMS: PlatformCode[] = ['MT4', 'MT5', 'IX_APP', 'IX_SOCIAL'];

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
  const [storageWritable, setStorageWritable] = useState<boolean>(true);

  const [activeTab, setActiveTab] = useState<'courses' | 'reviews'>('courses');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<PublishStatus | ''>('');
  const [filterLevel, setFilterLevel] = useState('');
  const [filterTier, setFilterTier] = useState<AccountTierCode | ''>('');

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
  const [thumbnailKey, setThumbnailKey] = useState('');
  const [levelId, setLevelId] = useState('');
  const [instructorId, setInstructorId] = useState('');
  const [requiredTier, setRequiredTier] = useState<AccountTierCode>('ACADEMY_FREE');
  const [targetPlatforms, setTargetPlatforms] = useState<PlatformCode[]>(['MT5']);
  const [publishStatus, setPublishStatus] = useState<PublishStatus>('PUBLISHED');
  const [estimatedMinutes, setEstimatedMinutes] = useState(60);

  // Module Management
  const [newModTitleAr, setNewModTitleAr] = useState('');
  const [newModTitleEn, setNewModTitleEn] = useState('');
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [editModTitleAr, setEditModTitleAr] = useState('');
  const [editModTitleEn, setEditModTitleEn] = useState('');

  // Lesson Management
  const [activeLessonModuleId, setActiveLessonModuleId] = useState<string | null>(null);
  const [editingLesson, setEditingLesson] = useState<AdminLesson | null>(null);
  const [lessonTitleAr, setLessonTitleAr] = useState('');
  const [lessonTitleEn, setLessonTitleEn] = useState('');
  const [lessonType, setLessonType] = useState<LessonType>('ENCRYPTED_VIDEO');
  const [lessonContentAr, setLessonContentAr] = useState('');
  const [lessonDurationMin, setLessonDurationMin] = useState<string>('');
  const [lessonPreview, setLessonPreview] = useState(false);
  const [lessonStatus, setLessonStatus] = useState<PublishStatus>('PUBLISHED');
  const [newLessonVideoFile, setNewLessonVideoFile] = useState<File | null>(null);
  const [newLessonVideoError, setNewLessonVideoError] = useState<string | null>(null);
  const [newLessonSaving, setNewLessonSaving] = useState(false);
  const [newLessonPhaseLabel, setNewLessonPhaseLabel] = useState<string | null>(null);
  const [newLessonUploadPercent, setNewLessonUploadPercent] = useState<number | null>(null);
  const [retryCreatedLesson, setRetryCreatedLesson] = useState<{
    id: string;
    titleAr: string;
    titleEn: string;
    moduleId: string;
  } | null>(null);

  // 5-stage Upload lifecycle per lesson
  const [uploadTrackers, setUploadTrackers] = useState<Record<string, LessonUploadTracker>>({});
  const [uploadedSizesByAsset, setUploadedSizesByAsset] = useState<Record<string, number>>({});
  const uploadControllersRef = useRef<Record<string, AbortController>>({});
  const lastFilesByLessonRef = useRef<Record<string, File>>({});
  const pollingTimerRef = useRef<number | null>(null);

  // Preview video modal (admin-only playback session)
  const [previewLesson, setPreviewLesson] = useState<AdminLesson | null>(null);

  // Unified delete confirmation modal
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const showSuccess = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice((prev) => (prev === message ? null : prev)), 4500);
  }, []);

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
      if (sysRes?.storage) {
        setStorageWritable(Boolean(sysRes.storage.writable));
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
    const controllersRef = uploadControllersRef;
    return () => {
      if (pollingTimerRef.current) window.clearInterval(pollingTimerRef.current);
      Object.values(controllersRef.current).forEach((ctrl) => ctrl.abort());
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

    const pendingAssets: Array<{ lessonId: string; assetId: string }> = [];
    for (const mod of editingCourse.modules ?? []) {
      for (const lesson of mod.lessons ?? []) {
        const s = lesson.videoAsset?.status;
        if (lesson.videoAsset?.id && (s === 'UPLOADING' || s === 'QUEUED' || s === 'TRANSCODING')) {
          pendingAssets.push({ lessonId: lesson.id, assetId: lesson.videoAsset.id });
        }
      }
    }

    if (pendingAssets.length === 0) return;

    pollingTimerRef.current = window.setInterval(async () => {
      let changed = false;
      for (const item of pendingAssets) {
        try {
          const asset = await administrationApi.getVideoAsset(item.assetId);
          if (asset.status === 'ENCRYPTED') {
            changed = true;
            setUploadTrackers((prev) => {
              const next = { ...prev };
              delete next[item.lessonId];
              return next;
            });
            showSuccess('الفيديو جاهز الآن للعرض داخل الدرس.');
          } else if (asset.status === 'FAILED') {
            changed = true;
            setUploadTrackers((prev) => ({
              ...prev,
              [item.lessonId]: {
                phase: 'failed',
                percent: 0,
                loadedBytes: 0,
                totalBytes: 0,
                fileName: asset.title || '',
                errorMessage:
                  asset.errorMessage || 'تعذرت معالجة ملف الفيديو. يرجى التحقق من الملف وإعادة المحاولة.',
              },
            }));
          }
        } catch {
          // Next poll interval will retry cleanly.
        }
      }
      if (changed) {
        await reloadEditingCourse(editingCourse.id);
      }
    }, 3500);

    return () => {
      if (pollingTimerRef.current) {
        window.clearInterval(pollingTimerRef.current);
        pollingTimerRef.current = null;
      }
    };
  }, [courseModalOpen, editingCourse, reloadEditingCourse, showSuccess]);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return courses.filter((course) => {
      if (filterStatus && course.publishStatus !== filterStatus) return false;
      if (filterLevel && (course.levelId ?? course.level?.id) !== filterLevel && course.level?.code !== filterLevel) {
        return false;
      }
      if (filterTier && course.requiredTier !== filterTier) return false;
      if (q) {
        const hay = `${course.titleAr} ${course.titleEn} ${course.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [courses, searchQuery, filterStatus, filterLevel, filterTier]);

  const openCreateModal = () => {
    setError(null);
    setEditingCourse(null);
    setSlug('');
    setTitleAr('');
    setTitleEn('');
    setSummaryAr('');
    setSummaryEn('');
    setDescriptionAr('');
    setDescriptionEn('');
    setThumbnailKey('');
    setLevelId(levels[0]?.id ?? '');
    setInstructorId(instructors[0]?.id ?? '');
    setRequiredTier('ACADEMY_FREE');
    setTargetPlatforms(['MT5']);
    setPublishStatus('PUBLISHED');
    setEstimatedMinutes(60);
    setActiveLessonModuleId(null);
    setEditingLesson(null);
    setEditingModuleId(null);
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
    setThumbnailKey(detail.thumbnailKey ?? '');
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
    setEditingModuleId(null);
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
    setError(null);

    if (titleAr.trim().length < 3) {
      setError(new Error('يرجى إدخال عنوان الكورس بالعربية (3 أحرف على الأقل).'));
      return;
    }
    if (!levelId) {
      setError(new Error('يرجى اختيار المستوى التعليمي للكورس.'));
      return;
    }

    const payload = buildCourseCreatePayload({
      slug,
      titleAr,
      titleEn,
      summaryAr,
      summaryEn,
      descriptionAr,
      descriptionEn,
      levelId,
      instructorId: instructorId || undefined,
      requiredTier,
      targetPlatforms,
      publishStatus,
      thumbnailKey: thumbnailKey.trim() || null,
      estimatedMinutes,
    });

    startTransition(async () => {
      try {
        if (editingCourse) {
          await administrationApi.updateCourse(editingCourse.id, {
            titleAr: payload.titleAr,
            titleEn: payload.titleEn,
            summaryAr: payload.summaryAr,
            summaryEn: payload.summaryEn,
            descriptionAr: payload.descriptionAr,
            descriptionEn: payload.descriptionEn,
            levelId: payload.levelId,
            ...(instructorId ? { instructorId } : {}),
            requiredTier: payload.requiredTier,
            targetPlatforms: payload.targetPlatforms,
            publishStatus: payload.publishStatus,
            thumbnailKey: thumbnailKey.trim() || null,
            estimatedMinutes: payload.estimatedMinutes,
          });
          showSuccess('تم حفظ تعديلات الكورس بنجاح.');
          await reloadEditingCourse(editingCourse.id);
        } else {
          await administrationApi.createCourse(payload);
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

  const handleExecuteDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    setError(null);
    try {
      if (confirmTarget.kind === 'course') {
        await administrationApi.deleteCourse(confirmTarget.course.id);
        showSuccess('تم حذف الكورس بنجاح.');
        if (editingCourse?.id === confirmTarget.course.id) {
          setCourseModalOpen(false);
          setEditingCourse(null);
        }
        await fetchData();
      } else if (confirmTarget.kind === 'module' && editingCourse) {
        await administrationApi.deleteModule(confirmTarget.mod.id);
        showSuccess('تم حذف الوحدة بنجاح.');
        await reloadEditingCourse(editingCourse.id);
      } else if (confirmTarget.kind === 'lesson' && editingCourse) {
        await administrationApi.deleteLesson(confirmTarget.lesson.id);
        showSuccess('تم حذف الدرس بنجاح.');
        if (editingLesson?.id === confirmTarget.lesson.id) resetLessonForm();
        await reloadEditingCourse(editingCourse.id);
      } else if (confirmTarget.kind === 'video' && editingCourse && confirmTarget.lesson.videoAssetId) {
        await administrationApi.deleteVideoAsset(confirmTarget.lesson.videoAssetId);
        setUploadTrackers((prev) => {
          const next = { ...prev };
          delete next[confirmTarget.lesson.id];
          return next;
        });
        showSuccess('تم حذف الفيديو بنجاح.');
        await reloadEditingCourse(editingCourse.id);
      }
      setConfirmTarget(null);
    } catch (err) {
      setError(err);
    } finally {
      setDeleting(false);
    }
  };

  // Module CRUD & Reorder
  const handleAddModule = async () => {
    if (!editingCourse || newModTitleAr.trim().length < 2) {
      setError(new Error('يرجى إدخال عنوان الوحدة بالعربية (حرفان على الأقل).'));
      return;
    }
    try {
      const nextSort = (editingCourse.modules?.length ?? 0) + 1;
      await administrationApi.addModule(editingCourse.id, {
        sortOrder: nextSort,
        titleAr: newModTitleAr.trim(),
        titleEn: newModTitleEn.trim() || newModTitleAr.trim(),
      });
      setNewModTitleAr('');
      setNewModTitleEn('');
      await reloadEditingCourse(editingCourse.id);
      showSuccess('تمت إضافة الوحدة التعليمية.');
    } catch (err) {
      setError(err);
    }
  };

  const handleSaveModuleEdit = async (modId: string) => {
    if (!editingCourse || editModTitleAr.trim().length < 2) {
      setError(new Error('يرجى إدخال عنوان الوحدة بالعربية.'));
      return;
    }
    try {
      await administrationApi.updateModule(modId, {
        titleAr: editModTitleAr.trim(),
        titleEn: editModTitleEn.trim() || editModTitleAr.trim(),
      });
      setEditingModuleId(null);
      await reloadEditingCourse(editingCourse.id);
      showSuccess('تم تحديث بيانات الوحدة.');
    } catch (err) {
      setError(err);
    }
  };

  const handleReorderModule = async (modIndex: number, direction: -1 | 1) => {
    if (!editingCourse?.modules) return;
    const targetIndex = modIndex + direction;
    if (targetIndex < 0 || targetIndex >= editingCourse.modules.length) return;
    const previousCourse = editingCourse;
    const current = editingCourse.modules[modIndex];
    const swapWith = editingCourse.modules[targetIndex];
    const tempSortOrder =
      Math.max(...editingCourse.modules.map((m) => m.sortOrder), 0) + 1000;
    try {
      setError(null);
      await administrationApi.updateModule(current.id, { sortOrder: tempSortOrder });
      await administrationApi.updateModule(swapWith.id, { sortOrder: current.sortOrder });
      await administrationApi.updateModule(current.id, { sortOrder: swapWith.sortOrder });
      await reloadEditingCourse(editingCourse.id);
    } catch (err) {
      await administrationApi
        .updateModule(current.id, { sortOrder: current.sortOrder })
        .catch(() => undefined);
      setEditingCourse(previousCourse);
      setError(err);
      await reloadEditingCourse(editingCourse.id).catch(() => undefined);
    }
  };

  // Lesson CRUD & Reorder
  const resetLessonForm = () => {
    setActiveLessonModuleId(null);
    setEditingLesson(null);
    setLessonTitleAr('');
    setLessonTitleEn('');
    setLessonContentAr('');
    setLessonDurationMin('');
    setLessonType('ENCRYPTED_VIDEO');
    setLessonPreview(false);
    setLessonStatus('PUBLISHED');
    setNewLessonVideoFile(null);
    setNewLessonVideoError(null);
    setNewLessonSaving(false);
    setNewLessonPhaseLabel(null);
    setNewLessonUploadPercent(null);
    setRetryCreatedLesson(null);
  };

  const handleSelectNewLessonVideo = (file: File | null) => {
    setNewLessonVideoError(null);
    if (!file) {
      setNewLessonVideoFile(null);
      return;
    }
    if (!isSupportedVideoFile(file)) {
      setNewLessonVideoFile(null);
      setNewLessonVideoError('يرجى اختيار ملف فيديو صالح بصيغة MP4 أو MOV أو M4V فقط.');
      return;
    }
    if (file.size > DEFAULT_MAX_VIDEO_BYTES) {
      setNewLessonVideoFile(null);
      setNewLessonVideoError(
        `حجم الملف (${formatFileSize(file.size)}) يتجاوز الحد الأقصى المسموح (${formatFileSize(DEFAULT_MAX_VIDEO_BYTES)}).`,
      );
      return;
    }
    setNewLessonVideoFile(file);

    // Best-effort client-side metadata duration detection (never blocks form submission)
    try {
      const objectUrl = URL.createObjectURL(file);
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      const cleanup = () => {
        probe.removeAttribute('src');
        URL.revokeObjectURL(objectUrl);
      };
      probe.onloadedmetadata = () => {
        if (Number.isFinite(probe.duration) && probe.duration > 0) {
          const mins = Math.max(1, Math.round(probe.duration / 60));
          setLessonDurationMin((prev) => (prev.trim() === '' ? String(mins) : prev));
        }
        cleanup();
      };
      probe.onerror = () => cleanup();
      probe.src = objectUrl;
    } catch {
      // Ignore metadata probe failures
    }
  };

  const uploadVideoForCreatedLesson = async (
    target: { id: string; titleAr: string; titleEn: string; moduleId: string },
    file: File,
  ) => {
    if (!editingCourse) return;
    setNewLessonVideoError(null);
    setNewLessonPhaseLabel('جارٍ رفع الفيديو... 0%');
    setNewLessonUploadPercent(0);

    try {
      const response = await administrationApi.uploadVideoMp4({
        file,
        title: target.titleAr || target.titleEn || file.name,
        lessonId: target.id,
        onProgress: (pct) => {
          setNewLessonUploadPercent(pct);
          setNewLessonPhaseLabel(
            pct >= 100 ? 'جارٍ حفظ وتشفير الفيديو...' : `جارٍ رفع الفيديو... ${pct}%`,
          );
        },
        onUploadSent: () => {
          setNewLessonUploadPercent(100);
          setNewLessonPhaseLabel('جارٍ حفظ وتشفير الفيديو...');
        },
      });
      if (response.asset?.id && response.uploadedBytes) {
        setUploadedSizesByAsset((prev) => ({
          ...prev,
          [response.asset.id]: response.uploadedBytes!,
        }));
      }
      showSuccess('تم إنشاء الدرس ورفع الفيديو بنجاح وجاري تجهيزه للعرض.');
      resetLessonForm();
      await reloadEditingCourse(editingCourse.id);
    } catch (uploadErr) {
      const friendly = getFriendlyErrorCopy({ error: uploadErr, locale: 'ar' });
      setRetryCreatedLesson(target);
      setNewLessonPhaseLabel(null);
      setNewLessonUploadPercent(null);
      setNewLessonVideoError(
        `تم إنشاء الدرس، لكن تعذّر رفع الفيديو: ${friendly.detail || friendly.title}. يمكنك إعادة المحاولة دون تكرار الدرس.`,
      );
      await reloadEditingCourse(editingCourse.id).catch(() => undefined);
    }
  };

  const handleSaveLesson = async (moduleId: string) => {
    if (!editingCourse || newLessonSaving) return;

    // Duplicate-safe retry path: only re-run video upload for the already-created lesson
    if (!editingLesson && retryCreatedLesson && retryCreatedLesson.moduleId === moduleId) {
      if (!newLessonVideoFile) {
        setNewLessonVideoError('يرجى اختيار ملف الفيديو لإعادة محاولة الرفع.');
        return;
      }
      setNewLessonSaving(true);
      try {
        await uploadVideoForCreatedLesson(retryCreatedLesson, newLessonVideoFile);
      } finally {
        setNewLessonSaving(false);
      }
      return;
    }

    if (lessonTitleAr.trim().length < 2) {
      setError(new Error('يرجى إدخال عنوان الدرس بالعربية (حرفان على الأقل).'));
      return;
    }
    const parsedMinutes = Number(lessonDurationMin);
    const durationSeconds =
      lessonDurationMin.trim() !== '' && Number.isFinite(parsedMinutes) && parsedMinutes >= 0
        ? Math.round(parsedMinutes * 60)
        : undefined;

    setNewLessonSaving(true);
    setNewLessonVideoError(null);
    setNewLessonPhaseLabel(editingLesson ? 'جارٍ حفظ التعديلات...' : 'جارٍ إنشاء الدرس...');
    setNewLessonUploadPercent(null);

    try {
      if (editingLesson) {
        await administrationApi.updateLesson(editingLesson.id, {
          titleAr: lessonTitleAr.trim(),
          titleEn: lessonTitleEn.trim() || lessonTitleAr.trim(),
          lessonType,
          isPreview: lessonPreview,
          publishStatus: lessonStatus,
          contentAr: lessonContentAr.trim() || null,
          ...(durationSeconds !== undefined ? { durationSeconds } : {}),
        });
        showSuccess('تم تحديث الدرس بنجاح.');
        resetLessonForm();
        await reloadEditingCourse(editingCourse.id);
      } else {
        const mod = (editingCourse.modules ?? []).find((m) => m.id === moduleId);
        const nextSort = (mod?.lessons?.length ?? 0) + 1;
        const createdTitleAr = lessonTitleAr.trim();
        const createdTitleEn = lessonTitleEn.trim() || createdTitleAr;
        const created = await administrationApi.addLesson(moduleId, {
          sortOrder: nextSort,
          titleAr: createdTitleAr,
          titleEn: createdTitleEn,
          lessonType,
          isPreview: lessonPreview,
          publishStatus: lessonStatus,
          ...(lessonContentAr.trim() ? { contentAr: lessonContentAr.trim() } : {}),
          ...(durationSeconds !== undefined ? { durationSeconds } : {}),
        });

        const createdId = typeof created?.id === 'string' ? created.id : '';
        const shouldUploadVideo =
          Boolean(newLessonVideoFile) &&
          (lessonType === 'ENCRYPTED_VIDEO' || lessonType === 'LIVE_REPLAY') &&
          Boolean(createdId);

        if (shouldUploadVideo && newLessonVideoFile) {
          await uploadVideoForCreatedLesson(
            {
              id: createdId,
              titleAr: createdTitleAr,
              titleEn: createdTitleEn,
              moduleId,
            },
            newLessonVideoFile,
          );
        } else {
          showSuccess('تمت إضافة الدرس بنجاح.');
          resetLessonForm();
          await reloadEditingCourse(editingCourse.id);
        }
      }
    } catch (err) {
      setError(err);
      setNewLessonPhaseLabel(null);
      setNewLessonUploadPercent(null);
    } finally {
      setNewLessonSaving(false);
    }
  };

  const handleReorderLesson = async (mod: AdminModule, lessonIndex: number, direction: -1 | 1) => {
    if (!editingCourse) return;
    const targetIndex = lessonIndex + direction;
    if (targetIndex < 0 || targetIndex >= mod.lessons.length) return;
    const previousCourse = editingCourse;
    const current = mod.lessons[lessonIndex];
    const swapWith = mod.lessons[targetIndex];
    try {
      setError(null);
      await administrationApi.updateLesson(current.id, { sortOrder: swapWith.sortOrder });
      await reloadEditingCourse(editingCourse.id);
    } catch (err) {
      setEditingCourse(previousCourse);
      setError(err);
    }
  };

  // 5-stage MP4/MOV/M4V upload lifecycle
  const handleUploadLessonVideo = async (lesson: AdminLesson, file: File | null) => {
    if (!file || !editingCourse) return;
    if (!isSupportedVideoFile(file)) {
      setUploadTrackers((prev) => ({
        ...prev,
        [lesson.id]: {
          phase: 'failed',
          percent: 0,
          loadedBytes: 0,
          totalBytes: file.size,
          fileName: file.name,
          errorMessage: 'يرجى اختيار ملف فيديو صالح بصيغة MP4 أو MOV أو M4V فقط.',
        },
      }));
      return;
    }

    if (file.size > DEFAULT_MAX_VIDEO_BYTES) {
      setUploadTrackers((prev) => ({
        ...prev,
        [lesson.id]: {
          phase: 'failed',
          percent: 0,
          loadedBytes: 0,
          totalBytes: file.size,
          fileName: file.name,
          errorMessage: `حجم الملف (${formatFileSize(file.size)}) يتجاوز الحد الأقصى المسموح (${formatFileSize(DEFAULT_MAX_VIDEO_BYTES)}).`,
        },
      }));
      return;
    }

    lastFilesByLessonRef.current[lesson.id] = file;
    uploadControllersRef.current[lesson.id]?.abort();
    const controller = new AbortController();
    uploadControllersRef.current[lesson.id] = controller;

    setError(null);
    setUploadTrackers((prev) => ({
      ...prev,
      [lesson.id]: {
        phase: 'uploading',
        percent: 0,
        loadedBytes: 0,
        totalBytes: file.size,
        fileName: file.name,
      },
    }));

    try {
      const response = await administrationApi.uploadVideoMp4({
        file,
        title: lesson.titleAr || lesson.titleEn || file.name,
        lessonId: lesson.id,
        signal: controller.signal,
        onProgress: (pct, loadedBytes, totalBytes) => {
          setUploadTrackers((prev) => ({
            ...prev,
            [lesson.id]: {
              phase: pct >= 100 ? 'saving' : 'uploading',
              percent: pct,
              loadedBytes,
              totalBytes,
              fileName: file.name,
            },
          }));
        },
        onUploadSent: () => {
          setUploadTrackers((prev) => ({
            ...prev,
            [lesson.id]: {
              phase: 'saving',
              percent: 100,
              loadedBytes: file.size,
              totalBytes: file.size,
              fileName: file.name,
            },
          }));
        },
      });

      if (response.asset?.id && response.uploadedBytes) {
        setUploadedSizesByAsset((prev) => ({
          ...prev,
          [response.asset.id]: response.uploadedBytes!,
        }));
      }

      setUploadTrackers((prev) => ({
        ...prev,
        [lesson.id]: {
          phase: 'processing',
          percent: 100,
          loadedBytes: file.size,
          totalBytes: file.size,
          fileName: file.name,
        },
      }));

      showSuccess('تم رفع الفيديو بنجاح وجاري تجهيزه للعرض.');
      await reloadEditingCourse(editingCourse.id);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setUploadTrackers((prev) => {
          const next = { ...prev };
          delete next[lesson.id];
          return next;
        });
        showSuccess('تم إلغاء رفع الفيديو.');
        return;
      }

      const friendly = getFriendlyErrorCopy({
        error: err,
        locale: 'ar',
        fallbackMessage: 'تعذّر رفع ملف الفيديو. يرجى التحقق من الملف والمحاولة مرة أخرى.',
      });
      setUploadTrackers((prev) => ({
        ...prev,
        [lesson.id]: {
          phase: 'failed',
          percent: 0,
          loadedBytes: 0,
          totalBytes: file.size,
          fileName: file.name,
          errorMessage: friendly.detail,
        },
      }));
    } finally {
      if (uploadControllersRef.current[lesson.id] === controller) {
        delete uploadControllersRef.current[lesson.id];
      }
    }
  };

  const handleCancelUpload = (lessonId: string) => {
    uploadControllersRef.current[lessonId]?.abort();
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

  const renderLessonVideoControls = (lesson: AdminLesson) => {
    const tracker = uploadTrackers[lesson.id];
    const isBusy = tracker?.phase === 'uploading' || tracker?.phase === 'saving';
    const isProcessing =
      tracker?.phase === 'processing' ||
      lesson.videoAsset?.status === 'TRANSCODING' ||
      lesson.videoAsset?.status === 'QUEUED' ||
      lesson.videoAsset?.status === 'UPLOADING';
    const isReady = lesson.videoAsset?.status === 'ENCRYPTED' && !isBusy && !isProcessing;
    const isFailed = tracker?.phase === 'failed' || lesson.videoAsset?.status === 'FAILED';
    const retryFile = lastFilesByLessonRef.current[lesson.id];

    return (
      <div className="space-y-2 w-full">
        {/* Upload lifecycle status box */}
        {tracker?.phase === 'uploading' && (
          <div className="rounded-lg border border-gold-cta/40 bg-gold-cta/10 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-gold-cta">
                جاري رفع الملف... {tracker.percent}%
              </span>
              <span className="text-portal-muted ltr-code">
                {formatFileSize(tracker.loadedBytes)} / {formatFileSize(tracker.totalBytes)}
              </span>
            </div>
            <div className="h-1.5 w-full rounded bg-portal-elevated overflow-hidden">
              <div
                className="h-full bg-gold-cta transition-all duration-150"
                style={{ width: `${tracker.percent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-portal-muted">
              <span className="truncate max-w-[200px]" dir="ltr">{tracker.fileName}</span>
              <button
                type="button"
                onClick={() => handleCancelUpload(lesson.id)}
                className="inline-flex items-center gap-1 text-red-400 hover:text-red-300 font-semibold"
              >
                <X className="w-3 h-3" />
                إلغاء الرفع
              </button>
            </div>
          </div>
        )}

        {tracker?.phase === 'saving' && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] font-semibold text-amber-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>تم إرسال الملف — جاري الحفظ وبدء المعالجة...</span>
          </div>
        )}

        {!isBusy && isProcessing && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-amber-400" />
            <span>جاري تجهيز الفيديو للعرض... يتم التحديث تلقائيًا كل بضع ثوانٍ.</span>
          </div>
        )}

        {isReady && lesson.videoAsset && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-emerald-300">
              <span className="inline-flex items-center gap-1 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                جاهز للعرض
              </span>
              {lesson.videoAsset.durationSeconds > 0 && (
                <span className="text-emerald-200/90 ltr-code">
                  المدة: {formatDurationLabel(lesson.videoAsset.durationSeconds)}
                </span>
              )}
              {uploadedSizesByAsset[lesson.videoAsset.id] && (
                <span className="text-emerald-200/90 ltr-code">
                  {formatFileSize(uploadedSizesByAsset[lesson.videoAsset.id])}
                </span>
              )}
              {lesson.videoAsset.createdAt && (
                <span className="text-emerald-200/80">
                  {formatSafeDate(lesson.videoAsset.createdAt, 'ar', '')}
                </span>
              )}
            </div>
          </div>
        )}

        {!isBusy && !isProcessing && isFailed && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
            <div className="min-w-0 space-y-0.5">
              <p className="font-bold flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                فشل رفع أو تجهيز الفيديو
              </p>
              <p className="text-red-200/90">
                {tracker?.errorMessage ||
                  lesson.videoAsset?.errorMessage ||
                  'تعذرت معالجة الفيديو. يرجى التحقق من الملف وإعادة المحاولة.'}
              </p>
            </div>
            {retryFile && (
              <button
                type="button"
                onClick={() => void handleUploadLessonVideo(lesson, retryFile)}
                className="inline-flex items-center gap-1 rounded border border-red-400/50 bg-red-500/20 px-2.5 py-1 text-[11px] font-semibold text-red-100 hover:bg-red-500/30"
              >
                <RotateCcw className="w-3 h-3" />
                إعادة المحاولة
              </button>
            )}
          </div>
        )}

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <label
            className={`cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded transition-colors ${
              isBusy
                ? 'bg-portal-elevated text-portal-muted pointer-events-none'
                : 'bg-gold-cta/15 text-gold-cta hover:bg-gold-cta/25'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{lesson.videoAsset ? 'تبديل الفيديو' : 'رفع فيديو (MP4 / MOV / M4V)'}</span>
            <input
              type="file"
              accept="video/mp4,video/quicktime,video/x-m4v,.mp4,.mov,.m4v"
              className="hidden"
              disabled={isBusy}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                void handleUploadLessonVideo(lesson, f);
                e.target.value = '';
              }}
            />
          </label>

          {isReady && (
            <button
              type="button"
              onClick={() => setPreviewLesson(lesson)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              معاينة الفيديو
            </button>
          )}

          {lesson.videoAssetId && !isBusy && (
            <button
              type="button"
              onClick={() => setConfirmTarget({ kind: 'video', lesson })}
              className="px-2 py-1.5 text-[11px] font-semibold rounded bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors"
            >
              حذف الفيديو
            </button>
          )}
        </div>
      </div>
    );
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
            إنشاء وتعديل الكورسات، تنظيم الوحدات والدروس، ورفع فيديوهات MP4 أو MOV أو M4V مباشرة.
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

      {!storageWritable && (
        <div className="flex items-start gap-3 rounded-card border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200">
          <AlertTriangle className="w-5 h-5 shrink-0 text-red-400 mt-0.5" />
          <div>
            <p className="font-bold text-red-300">تنبيه للإدارة: مجلد تخزين الفيديو غير قابل للكتابة</p>
            <p className="mt-1 text-red-200/90">يرجى مراجعة صلاحيات مجلد video-storage على السيرفر قبل رفع ملفات جديدة.</p>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="fixed bottom-4 start-4 z-[60] flex items-center gap-2 rounded-card border border-emerald-500/50 bg-[#0d1f17] px-4 py-3 text-xs font-semibold text-emerald-300 shadow-2xl"
        >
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
          {/* Search & Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto w-3.5 h-3.5 text-portal-muted" />
              <PortalInput
                className="ps-9"
                placeholder="ابحث باسم الكورس أو الرابط..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as PublishStatus | '')}
              className="rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="">كل الحالات</option>
              <option value="PUBLISHED">مفعل (منشور)</option>
              <option value="DRAFT">غير مفعل (مسودة)</option>
              <option value="IN_REVIEW">قيد المراجعة</option>
              <option value="ARCHIVED">مؤرشف</option>
            </select>
            <select
              value={filterLevel}
              onChange={(e) => setFilterLevel(e.target.value)}
              className="rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="">كل المستويات</option>
              {levels.map((lvl) => (
                <option key={lvl.id} value={lvl.id}>
                  {lvl.code} — {lvl.titleAr}
                </option>
              ))}
            </select>
            <select
              value={filterTier}
              onChange={(e) => setFilterTier(e.target.value as AccountTierCode | '')}
              className="rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none ltr-code"
            >
              <option value="">كل فئات الحساب</option>
              <option value="ACADEMY_FREE">ACADEMY_FREE</option>
              <option value="DEMO_TRADER">DEMO_TRADER</option>
              <option value="LIVE_CLIENT">LIVE_CLIENT</option>
              <option value="VIP_CLIENT">VIP_CLIENT</option>
            </select>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-portal-muted flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              جاري تحميل الكورسات...
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="py-12 text-center text-sm text-portal-muted">
              {courses.length === 0
                ? 'لا توجد كورسات مسجلة حاليًا. اضغط "إضافة كورس جديد" للبدء.'
                : 'لا توجد كورسات تطابق معايير البحث الحالية.'}
            </div>
          ) : (
            <>
              {/* Mobile Cards View */}
              <div className="grid gap-3 md:hidden">
                {filteredCourses.map((course) => (
                  <div
                    key={course.id}
                    className="rounded-lg border border-portal-border bg-portal-elevated/30 p-3.5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-portal-ink truncate">{course.titleAr}</p>
                        {course.titleEn && course.titleEn !== course.titleAr && (
                          <p className="text-[11px] text-portal-muted ltr-code truncate">{course.titleEn}</p>
                        )}
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-semibold ${getPublishBadgeClass(
                          course.publishStatus,
                        )}`}
                      >
                        {formatPublishStatusLabel(course.publishStatus, 'ar')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-portal-secondary">
                      <span className="rounded bg-portal-card border border-portal-border px-2 py-0.5 ltr-code">
                        المستوى: {course.level?.code || '—'}
                      </span>
                      <span className="rounded bg-portal-card border border-portal-border px-2 py-0.5 text-amber-400 ltr-code">
                        {course.requiredTier || '—'}
                      </span>
                      <span className="text-portal-muted">
                        {course.publishStatus === 'PUBLISHED'
                          ? formatSafeDate(course.publishedAt ?? course.createdAt, 'ar', 'غير منشور')
                          : 'غير منشور'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-portal-border/60">
                      <button
                        type="button"
                        onClick={() => void openEditModal(course)}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold rounded bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        تعديل وإدارة الدروس
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleCourseStatus(course)}
                        className="px-2.5 py-2 text-xs font-semibold rounded border border-portal-border text-portal-secondary hover:text-portal-ink"
                      >
                        {course.publishStatus === 'PUBLISHED' ? 'تعطيل' : 'تفعيل'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmTarget({ kind: 'course', course })}
                        className="p-2 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20"
                        title="حذف الكورس"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block">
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
                  {filteredCourses.map((course) => (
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
                          {course.publishStatus === 'PUBLISHED' && (
                            <Link
                              href={`/ar/courses/${encodeURIComponent(course.slug)}`}
                              className="p-1.5 rounded border border-portal-border text-portal-secondary hover:text-gold-cta transition-colors"
                              title="معاينة صفحة الكورس"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmTarget({ kind: 'course', course })}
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
              </div>
            </>
          )}
        </PortalCard>
      )}

      {activeTab === 'reviews' && (
        <PortalCard className="p-3 sm:p-6 space-y-4">
          {reviews.length === 0 ? (
            <div className="py-10 text-center text-sm text-portal-muted">لا توجد تقييمات حاليًا.</div>
          ) : (
            <>
              <div className="grid gap-3 md:hidden">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-lg border border-portal-border bg-portal-elevated/30 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-portal-ink">
                        {rev.student?.fullName || rev.user?.fullName || '—'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-400 font-bold ltr-code text-xs">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        {rev.rating} / 5
                      </span>
                    </div>
                    <p className="text-[11px] text-portal-secondary">{rev.course?.titleAr || rev.course?.slug || '—'}</p>
                    <p className="text-xs text-portal-muted">{rev.comment || 'بدون تعليق'}</p>
                    <div className="flex items-center gap-2 pt-1">
                      {rev.status !== 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => void handleModerateReview(rev.id, 'APPROVED')}
                          className="px-3 py-1.5 text-xs font-semibold rounded bg-emerald-500/15 text-emerald-400"
                        >
                          قبول
                        </button>
                      )}
                      {rev.status !== 'HIDDEN' && (
                        <button
                          type="button"
                          onClick={() => void handleModerateReview(rev.id, 'HIDDEN')}
                          className="px-3 py-1.5 text-xs font-semibold rounded bg-red-500/10 text-red-400"
                        >
                          إخفاء
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <PortalTable headers={['الطالب', 'الكورس', 'التقييم', 'التعليق', 'الحالة', 'الإجراءات']}>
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
              </div>
            </>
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
              <label className="block text-xs font-medium text-portal-muted mb-1">
                العنوان (عربي) <span className="text-red-400">*</span>
              </label>
              <PortalInput
                required
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                placeholder="أساسيات التحليل الفني"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                العنوان (إنجليزي — اختياري، يُنسخ من العربي تلقائيًا)
              </label>
              <PortalInput
                dir="ltr"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="Technical Analysis Basics"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {!editingCourse ? (
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">
                  الرابط المختصر (Slug — يُنشأ تلقائيًا إذا تُرك فارغًا)
                </label>
                <PortalInput
                  dir="ltr"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="technical-analysis-basics"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">الرابط المختصر الحالي</label>
                <div className="flex items-center gap-2">
                  <PortalInput dir="ltr" value={slug} disabled className="opacity-70" />
                  {editingCourse.publishStatus === 'PUBLISHED' && (
                    <Link
                      href={`/ar/courses/${encodeURIComponent(editingCourse.slug)}`}
                      className="shrink-0 inline-flex items-center gap-1 rounded-cta border border-gold-cta/50 px-3 py-2 text-xs font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      معاينة
                    </Link>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                رابط صورة الغلاف (اختياري — https:// أو /path)
              </label>
              <PortalInput
                dir="ltr"
                value={thumbnailKey}
                onChange={(e) => setThumbnailKey(e.target.value)}
                placeholder="https://example.com/course-cover.jpg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">ملخص قصير (عربي — اختياري)</label>
              <PortalInput
                value={summaryAr}
                onChange={(e) => setSummaryAr(e.target.value)}
                placeholder="ملخص سريع يظهر في بطاقة الكورس..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">ملخص قصير (إنجليزي — اختياري)</label>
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
              <label className="block text-xs font-medium text-portal-muted mb-1">الوصف الكامل (عربي — اختياري)</label>
              <textarea
                rows={3}
                value={descriptionAr}
                onChange={(e) => setDescriptionAr(e.target.value)}
                className="w-full rounded-cta border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                placeholder="وصف تفصيلي لمحتوى الكورس..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">الوصف الكامل (إنجليزي — اختياري)</label>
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
              <label className="block text-xs font-medium text-portal-muted mb-1">
                المستوى <span className="text-red-400">*</span>
              </label>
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
                onClick={() => setConfirmTarget({ kind: 'course', course: editingCourse })}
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

        {/* Modules & Lessons Management Section */}
        {editingCourse && (
          <div className="mt-6 pt-5 border-t border-portal-border space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-portal-ink flex items-center gap-2">
                <Video className="w-4 h-4 text-gold-cta" />
                إدارة الوحدات والدروس والفيديوهات
              </h4>
              <span className="text-[11px] text-portal-muted">
                يُقبل رفع MP4 / MOV / M4V حتى 500 MB وتتم المعالجة تلقائيًا في الخلفية
              </span>
            </div>

            {/* Add Module bar */}
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 rounded-lg border border-portal-border bg-portal-elevated/40 p-3">
              <PortalInput
                className="sm:col-span-2"
                placeholder="عنوان الوحدة الجديدة (عربي) *"
                value={newModTitleAr}
                onChange={(e) => setNewModTitleAr(e.target.value)}
              />
              <PortalInput
                className="sm:col-span-2"
                dir="ltr"
                placeholder="Module title (English — optional)"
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
                (editingCourse.modules ?? []).map((mod, modIdx) => (
                  <div
                    key={mod.id}
                    className="rounded-lg border border-portal-border bg-portal-elevated/20 p-3 sm:p-4 space-y-3"
                  >
                    {editingModuleId === mod.id ? (
                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 rounded-lg border border-gold-cta/40 bg-portal-card p-2.5">
                        <PortalInput
                          className="sm:col-span-2"
                          value={editModTitleAr}
                          onChange={(e) => setEditModTitleAr(e.target.value)}
                          placeholder="عنوان الوحدة (عربي)"
                        />
                        <PortalInput
                          className="sm:col-span-2"
                          dir="ltr"
                          value={editModTitleEn}
                          onChange={(e) => setEditModTitleEn(e.target.value)}
                          placeholder="Module title (English)"
                        />
                        <div className="flex items-center gap-1.5">
                          <ActionButton variant="gold" onClick={() => void handleSaveModuleEdit(mod.id)}>
                            حفظ
                          </ActionButton>
                          <ActionButton variant="secondary" onClick={() => setEditingModuleId(null)}>
                            إلغاء
                          </ActionButton>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-portal-ink">
                            {mod.sortOrder}. {mod.titleAr}
                          </p>
                          {mod.titleEn && mod.titleEn !== mod.titleAr && (
                            <p className="text-[11px] text-portal-muted ltr-code">{mod.titleEn}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={modIdx === 0}
                            onClick={() => void handleReorderModule(modIdx, -1)}
                            className="p-1.5 rounded border border-portal-border text-portal-secondary hover:text-portal-ink disabled:opacity-30"
                            title="تحريك للأعلى"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={modIdx === (editingCourse.modules?.length ?? 1) - 1}
                            onClick={() => void handleReorderModule(modIdx, 1)}
                            className="p-1.5 rounded border border-portal-border text-portal-secondary hover:text-portal-ink disabled:opacity-30"
                            title="تحريك للأسفل"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingModuleId(mod.id);
                              setEditModTitleAr(mod.titleAr);
                              setEditModTitleEn(mod.titleEn);
                            }}
                            className="p-1.5 rounded border border-portal-border text-portal-secondary hover:text-portal-ink"
                            title="تعديل الوحدة"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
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
                            onClick={() => setConfirmTarget({ kind: 'module', mod })}
                            className="p-1.5 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20"
                            title="حذف الوحدة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Add / Edit Lesson Form */}
                    {activeLessonModuleId === mod.id && (
                      <div className="rounded-lg border border-gold-cta/40 bg-portal-card p-3 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <PortalInput
                            placeholder="عنوان الدرس (عربي) *"
                            value={lessonTitleAr}
                            onChange={(e) => setLessonTitleAr(e.target.value)}
                          />
                          <PortalInput
                            dir="ltr"
                            placeholder="Lesson title (English — optional)"
                            value={lessonTitleEn}
                            onChange={(e) => setLessonTitleEn(e.target.value)}
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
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
                          <PortalInput
                            type="number"
                            min={0}
                            placeholder="المدة (دقائق)"
                            value={lessonDurationMin}
                            onChange={(e) => setLessonDurationMin(e.target.value)}
                          />
                          <label className="flex items-center gap-2 text-xs text-portal-secondary px-2">
                            <input
                              type="checkbox"
                              checked={lessonPreview}
                              onChange={(e) => setLessonPreview(e.target.checked)}
                              className="accent-amber-500"
                            />
                            معاينة مجانية
                          </label>
                        </div>
                        <textarea
                          rows={2}
                          value={lessonContentAr}
                          onChange={(e) => setLessonContentAr(e.target.value)}
                          placeholder="وصف الدرس أو محتواه النصي (اختياري)..."
                          className="w-full rounded-cta border border-portal-border bg-portal-input p-2.5 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                        />
                        {!editingLesson &&
                          (lessonType === 'ENCRYPTED_VIDEO' || lessonType === 'LIVE_REPLAY') && (
                            <div className="pt-2 border-t border-portal-border/60 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[11px] font-semibold text-portal-secondary flex items-center gap-1.5">
                                  <Film className="w-3.5 h-3.5 text-gold-cta" />
                                  <span>ملف فيديو الدرس (اختياري — MP4 / MOV / M4V)</span>
                                </p>
                                <label
                                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-3 py-1.5 text-[11px] font-bold text-gold-cta hover:bg-gold-cta/20 ${
                                    newLessonSaving ? 'pointer-events-none opacity-50' : ''
                                  }`}
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>
                                    {newLessonVideoFile ? 'تغيير ملف الفيديو' : 'اختيار فيديو للرفع المباشر'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="video/mp4,video/quicktime,video/x-m4v,.mp4,.mov,.m4v"
                                    className="hidden"
                                    disabled={newLessonSaving}
                                    onChange={(e) => {
                                      const picked = e.target.files?.[0] ?? null;
                                      handleSelectNewLessonVideo(picked);
                                      e.currentTarget.value = '';
                                    }}
                                  />
                                </label>
                              </div>

                              {newLessonVideoFile && (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-portal-border bg-portal-input px-3 py-2 text-[11px]">
                                  <div className="min-w-0 flex items-center gap-2">
                                    <Film className="w-3.5 h-3.5 shrink-0 text-gold-cta" />
                                    <span className="truncate font-semibold text-portal-ink">
                                      {newLessonVideoFile.name}
                                    </span>
                                    <span dir="ltr" className="font-mono text-[10px] text-portal-muted shrink-0">
                                      {formatFileSize(newLessonVideoFile.size)}
                                    </span>
                                  </div>
                                  {!newLessonSaving && (
                                    <button
                                      type="button"
                                      onClick={() => handleSelectNewLessonVideo(null)}
                                      className="inline-flex items-center gap-1 text-[10px] text-red-400 hover:text-red-300"
                                      title="إزالة الملف"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                      <span>إزالة</span>
                                    </button>
                                  )}
                                </div>
                              )}

                              {newLessonPhaseLabel && (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-gold-cta">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>{newLessonPhaseLabel}</span>
                                  </div>
                                  {newLessonUploadPercent !== null && (
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-portal-border">
                                      <div
                                        className="h-full bg-gold-cta transition-all duration-150"
                                        style={{ width: `${Math.min(100, Math.max(0, newLessonUploadPercent))}%` }}
                                      />
                                    </div>
                                  )}
                                </div>
                              )}

                              {newLessonVideoError && (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
                                  <span className="flex items-center gap-1.5">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>{newLessonVideoError}</span>
                                  </span>
                                </div>
                              )}
                            </div>
                          )}
                        {editingLesson && (
                          <div className="pt-1 border-t border-portal-border/60 space-y-1.5">
                            <p className="text-[11px] font-semibold text-portal-secondary flex items-center gap-1">
                              <Film className="w-3.5 h-3.5 text-gold-cta" />
                              فيديو الدرس
                            </p>
                            {renderLessonVideoControls(editingLesson)}
                          </div>
                        )}
                        <div className="flex items-center justify-end gap-2">
                          <ActionButton
                            variant="secondary"
                            disabled={newLessonSaving}
                            onClick={resetLessonForm}
                          >
                            إلغاء
                          </ActionButton>
                          <ActionButton
                            variant="gold"
                            disabled={newLessonSaving}
                            onClick={() => void handleSaveLesson(mod.id)}
                          >
                            {newLessonSaving ? (
                              <span className="inline-flex items-center gap-1.5">
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>{newLessonPhaseLabel || 'جارٍ الحفظ...'}</span>
                              </span>
                            ) : retryCreatedLesson && retryCreatedLesson.moduleId === mod.id ? (
                              <span className="inline-flex items-center gap-1.5">
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>إعادة محاولة رفع الفيديو</span>
                              </span>
                            ) : editingLesson ? (
                              'حفظ تعديل الدرس'
                            ) : newLessonVideoFile &&
                              (lessonType === 'ENCRYPTED_VIDEO' || lessonType === 'LIVE_REPLAY') ? (
                              'إضافة الدرس ورفع الفيديو'
                            ) : (
                              'إضافة الدرس'
                            )}
                          </ActionButton>
                        </div>
                      </div>
                    )}

                    {/* Lessons List */}
                    <div className="space-y-2">
                      {(mod.lessons ?? []).length === 0 ? (
                        <p className="text-[11px] text-portal-muted">لا توجد دروس في هذه الوحدة بعد.</p>
                      ) : (
                        (mod.lessons ?? []).map((lesson, lessonIdx) => (
                          <div
                            key={lesson.id}
                            className="rounded-lg border border-portal-border bg-portal-card p-3 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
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
                                  {lesson.isPreview && (
                                    <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                                      معاينة مجانية
                                    </span>
                                  )}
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
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={lessonIdx === 0}
                                  onClick={() => void handleReorderLesson(mod, lessonIdx, -1)}
                                  className="p-1.5 rounded border border-portal-border text-portal-secondary hover:text-portal-ink disabled:opacity-30"
                                  title="تحريك الدرس للأعلى"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={lessonIdx === mod.lessons.length - 1}
                                  onClick={() => void handleReorderLesson(mod, lessonIdx, 1)}
                                  className="p-1.5 rounded border border-portal-border text-portal-secondary hover:text-portal-ink disabled:opacity-30"
                                  title="تحريك الدرس للأسفل"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveLessonModuleId(mod.id);
                                    setEditingLesson(lesson);
                                    setLessonTitleAr(lesson.titleAr);
                                    setLessonTitleEn(lesson.titleEn);
                                    setLessonType(lesson.lessonType);
                                    setLessonContentAr(lesson.contentAr ?? '');
                                    setLessonDurationMin(
                                      lesson.durationSeconds > 0
                                        ? String(Math.round(lesson.durationSeconds / 60))
                                        : '',
                                    );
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
                                  onClick={() => setConfirmTarget({ kind: 'lesson', lesson })}
                                  className="p-1.5 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20"
                                  title="حذف الدرس"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* 5-stage video upload/preview/replace/delete bar */}
                            {renderLessonVideoControls(lesson)}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </PortalModal>

      {/* Admin Video Preview Modal */}
      <PortalModal
        isOpen={Boolean(previewLesson)}
        onClose={() => setPreviewLesson(null)}
        title={previewLesson ? `معاينة الفيديو: ${previewLesson.titleAr}` : 'معاينة الفيديو'}
        maxWidthClass="max-w-3xl"
      >
        {previewLesson && (
          <div className="space-y-3">
            <ProtectedVideoPlayer
              lessonId={previewLesson.id}
              title={previewLesson.titleAr}
              portalType="ADMINISTRATION"
            />
            <div className="flex justify-end">
              <ActionButton variant="secondary" onClick={() => setPreviewLesson(null)}>
                إغلاق المعاينة
              </ActionButton>
            </div>
          </div>
        )}
      </PortalModal>

      {/* Unified Delete Confirmation Modal */}
      <PortalModal
        isOpen={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        title={
          confirmTarget?.kind === 'course'
            ? 'تأكيد حذف الكورس'
            : confirmTarget?.kind === 'module'
              ? 'تأكيد حذف الوحدة'
              : confirmTarget?.kind === 'lesson'
                ? 'تأكيد حذف الدرس'
                : 'تأكيد حذف الفيديو'
        }
      >
        <p className="text-sm text-portal-secondary leading-relaxed">
          {confirmTarget?.kind === 'course' && (
            <>
              هل أنت متأكد من حذف الكورس{' '}
              <span className="font-bold text-portal-ink">{confirmTarget.course.titleAr}</span> وجميع
              الوحدات والدروس المرتبطة به؟ لا يمكن التراجع عن هذا الإجراء.
            </>
          )}
          {confirmTarget?.kind === 'module' && (
            <>
              هل أنت متأكد من حذف الوحدة{' '}
              <span className="font-bold text-portal-ink">{confirmTarget.mod.titleAr}</span> وجميع
              دروسها؟
            </>
          )}
          {confirmTarget?.kind === 'lesson' && (
            <>
              هل أنت متأكد من حذف الدرس{' '}
              <span className="font-bold text-portal-ink">{confirmTarget.lesson.titleAr}</span>؟
            </>
          )}
          {confirmTarget?.kind === 'video' && (
            <>
              هل أنت متأكد من حذف الفيديو المرتبط بالدرس{' '}
              <span className="font-bold text-portal-ink">{confirmTarget.lesson.titleAr}</span> نهائيًا
              من الخادم؟
            </>
          )}
        </p>
        <div className="flex justify-end gap-2 pt-4">
          <ActionButton variant="secondary" onClick={() => setConfirmTarget(null)} disabled={deleting}>
            إلغاء
          </ActionButton>
          <ActionButton variant="danger" onClick={() => void handleExecuteDelete()} disabled={deleting}>
            {deleting ? 'جاري الحذف...' : 'تأكيد الحذف'}
          </ActionButton>
        </div>
      </PortalModal>
    </div>
  );
}
