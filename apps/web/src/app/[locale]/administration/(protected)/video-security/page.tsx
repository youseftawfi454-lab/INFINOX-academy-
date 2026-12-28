'use client';

import React, { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import type {
  VideoEncryptionCode,
  VideoProviderCode,
  VideoSecurityIncidentRecord,
  WatermarkProfileRecord,
  WatermarkScopeCode,
} from '@/portals/administration/types';
import {
  ActionButton,
  PortalCard,
  PortalInput,
  PortalModal,
  PortalTable,
  ProblemAlert,
  StatusBadge,
} from '@/components/ui/StateBlocks';
import { formatSafeDate, formatVideoStatusLabel, getFriendlyErrorCopy } from '@/lib/i18n/friendly-error';
import {
  DEFAULT_MAX_VIDEO_BYTES,
  formatDurationLabel,
  formatFileSize,
  isSupportedVideoFile,
  type LessonUploadPhase,
} from '@/portals/administration/course-upload-helpers';
import { ProtectedVideoPlayer } from '@/components/video/ProtectedVideoPlayer';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Film,
  Loader2,
  Play,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

interface VideoAssetRow {
  id: string;
  provider: VideoProviderCode;
  providerVideoId: string;
  title: string;
  encryptionMode: VideoEncryptionCode;
  status: string;
  durationSeconds?: number;
  errorMessage?: string | null;
  createdAt: string;
  lessons?: Array<{
    id: string;
    titleAr: string;
    titleEn: string;
    module?: { course?: { id: string; titleAr: string; titleEn: string } };
  }>;
}

interface SystemVideoStatus {
  ffmpeg: {
    available: boolean;
    version: string | null;
    checkedAt: string;
    messageAr: string;
    messageEn: string;
  };
  storage?: {
    writable: boolean;
  };
}

function formatOpacityPct(raw: number): number {
  if (!Number.isFinite(raw)) return 25;
  return raw <= 1 ? Math.round(raw * 100) : Math.round(raw);
}

function formatSeverityAr(sev?: string): string {
  switch ((sev || '').toUpperCase()) {
    case 'CRITICAL':
      return 'حرج';
    case 'HIGH':
      return 'مرتفع';
    case 'MEDIUM':
      return 'متوسط';
    case 'LOW':
      return 'منخفض';
    default:
      return 'غير محدد';
  }
}

export default function AdminVideoSecurityPage() {
  const [activeTab, setActiveTab] = useState<'assets' | 'watermarks' | 'incidents'>('assets');
  const [assets, setAssets] = useState<VideoAssetRow[]>([]);
  const [watermarks, setWatermarks] = useState<WatermarkProfileRecord[]>([]);
  const [incidents, setIncidents] = useState<VideoSecurityIncidentRecord[]>([]);
  const [systemStatus, setSystemStatus] = useState<SystemVideoStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Direct MP4/MOV/M4V upload modal state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadLessonId, setUploadLessonId] = useState<string | undefined>(undefined);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadPhase, setUploadPhase] = useState<LessonUploadPhase>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadLoadedBytes, setUploadLoadedBytes] = useState(0);
  const [uploadTotalBytes, setUploadTotalBytes] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  // Admin preview modal
  const [previewTarget, setPreviewTarget] = useState<{ lessonId: string; title: string } | null>(null);

  // External register modal state
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [extProvider, setExtProvider] = useState<VideoProviderCode>('INTERNAL_SANDBOX');
  const [extProviderVideoId, setExtProviderVideoId] = useState('');
  const [extTitle, setExtTitle] = useState('');
  const [extEncryption, setExtEncryption] = useState<VideoEncryptionCode>('HLS_AES_128');

  // Delete asset modal
  const [deleteAssetTarget, setDeleteAssetTarget] = useState<VideoAssetRow | null>(null);

  // Watermark modal
  const [wmModalOpen, setWmModalOpen] = useState(false);
  const [editingWm, setEditingWm] = useState<WatermarkProfileRecord | null>(null);
  const [wmScope, setWmScope] = useState<WatermarkScopeCode>('GLOBAL_DEFAULT');
  const [wmName, setWmName] = useState('');
  const [wmTemplate, setWmTemplate] = useState('{{name}} • {{email}} • {{date}}');
  const [wmOpacityPct, setWmOpacityPct] = useState(25);
  const [wmFontSize, setWmFontSize] = useState(14);
  const [wmInterval, setWmInterval] = useState(7);
  const [wmRotation, setWmRotation] = useState(-15);
  const [wmEnabled, setWmEnabled] = useState(true);
  const [wmDefault, setWmDefault] = useState(false);
  const [deleteWmTarget, setDeleteWmTarget] = useState<WatermarkProfileRecord | null>(null);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 5000);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      uploadAbortRef.current?.abort();
    };
  }, []);

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [aRes, wRes, iRes, sysRes] = await Promise.all([
        administrationApi.listVideoAssets(),
        administrationApi.listWatermarkProfiles(),
        administrationApi.listSecurityIncidents(),
        administrationApi.getVideoSystemStatus().catch(() => null),
      ]);
      setAssets((Array.isArray(aRes) ? aRes : []) as VideoAssetRow[]);
      setWatermarks(Array.isArray(wRes) ? wRes : []);
      setIncidents(Array.isArray(iRes) ? iRes : []);
      if (sysRes) setSystemStatus(sysRes);
    } catch (err) {
      setError(err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // Poll while any asset is actively uploading/queued/transcoding
  useEffect(() => {
    const hasActiveJob = assets.some((a) =>
      ['UPLOADING', 'QUEUED', 'TRANSCODING', 'PROCESSING'].includes((a.status || '').toUpperCase()),
    );
    if (!hasActiveJob) return;
    const timer = window.setInterval(() => {
      void fetchData(true);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [assets, fetchData]);

  const isUploadingBusy = uploadPhase === 'uploading' || uploadPhase === 'saving';

  const openUploadModal = (prefill?: { title?: string; lessonId?: string }) => {
    setUploadTitle(prefill?.title ?? '');
    setUploadLessonId(prefill?.lessonId);
    setUploadFile(null);
    setUploadPhase('idle');
    setUploadProgress(0);
    setUploadLoadedBytes(0);
    setUploadTotalBytes(0);
    setUploadError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setUploadModalOpen(true);
  };

  const handleCancelUpload = () => {
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      uploadAbortRef.current = null;
    }
  };

  const handleFileChange = (file: File | null) => {
    setUploadError(null);
    setUploadFile(file);
    if (file && !isSupportedVideoFile(file)) {
      setUploadError('الصيغ المسموحة فقط هي MP4 أو MOV أو M4V.');
      return;
    }
    if (file && file.size > DEFAULT_MAX_VIDEO_BYTES) {
      setUploadError(`حجم الملف (${formatFileSize(file.size)}) يتجاوز الحد الأقصى المسموح به.`);
      return;
    }
    if (file && !uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.(mp4|mov|m4v)$/i, '').trim());
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setNotice(null);
    if (!uploadFile) {
      setUploadError('يرجى اختيار ملف فيديو بصيغة MP4 أو MOV أو M4V.');
      return;
    }
    if (!isSupportedVideoFile(uploadFile)) {
      setUploadError('الصيغ المسموحة فقط هي MP4 أو MOV أو M4V.');
      return;
    }
    if (uploadFile.size > DEFAULT_MAX_VIDEO_BYTES) {
      setUploadError(`حجم الملف (${formatFileSize(uploadFile.size)}) يتجاوز الحد الأقصى المسموح به.`);
      return;
    }
    if (!uploadTitle.trim()) {
      setUploadError('يرجى إدخال عنوان الفيديو.');
      return;
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploadPhase('uploading');
    setUploadProgress(0);
    setUploadLoadedBytes(0);
    setUploadTotalBytes(uploadFile.size);

    try {
      await administrationApi.uploadVideoMp4({
        file: uploadFile,
        title: uploadTitle.trim(),
        lessonId: uploadLessonId,
        signal: controller.signal,
        onProgress: (pct, loaded, total) => {
          setUploadProgress(pct);
          setUploadLoadedBytes(loaded);
          setUploadTotalBytes(total);
        },
        onUploadSent: () => {
          setUploadProgress(100);
          setUploadPhase('saving');
        },
      });
      uploadAbortRef.current = null;
      setUploadPhase('processing');
      setUploadModalOpen(false);
      setUploadTitle('');
      setUploadLessonId(undefined);
      setUploadFile(null);
      setUploadProgress(0);
      setUploadLoadedBytes(0);
      setUploadTotalBytes(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
      showNotice('تم إرسال الفيديو وحفظه — جاري المعالجة والحماية تلقائيًا.');
      await fetchData();
    } catch (err) {
      uploadAbortRef.current = null;
      if (err instanceof DOMException && err.name === 'AbortError') {
        setUploadPhase('idle');
        setUploadProgress(0);
        setUploadError('تم إلغاء عملية الرفع.');
        return;
      }
      setUploadPhase('failed');
      const friendly = getFriendlyErrorCopy({
        error: err,
        locale: 'ar',
        fallbackMessage: 'تعذّر رفع أو معالجة ملف الفيديو. يرجى المحاولة مرة أخرى.',
      });
      const fieldText =
        friendly.fieldErrors.length > 0
          ? ` (${friendly.fieldErrors.map((f) => `${f.label}: ${f.message}`).join(' • ')})`
          : '';
      setUploadError(`${friendly.detail}${fieldText}`);
    }
  };

  const handleRegisterAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!extProviderVideoId.trim() || !extTitle.trim()) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await administrationApi.registerVideoAsset({
          provider: extProvider,
          providerVideoId: extProviderVideoId.trim(),
          title: extTitle.trim(),
          encryptionMode: extEncryption,
        });
        setRegisterModalOpen(false);
        setExtProviderVideoId('');
        setExtTitle('');
        setExtProvider('INTERNAL_SANDBOX');
        setNotice('تم تسجيل الفيديو بنجاح.');
        await fetchData();
      } catch (err) {
        setError(err);
      }
    });
  };

  const handleConfirmDeleteAsset = () => {
    if (!deleteAssetTarget) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await administrationApi.deleteVideoAsset(deleteAssetTarget.id);
        setDeleteAssetTarget(null);
        setNotice('تم حذف الفيديو وفك ارتباطه بأي دروس بنجاح.');
        await fetchData();
      } catch (err) {
        setError(err);
      }
    });
  };

  const openCreateWmModal = () => {
    setEditingWm(null);
    setWmScope('GLOBAL_DEFAULT');
    setWmName('');
    setWmTemplate('{{name}} • {{email}} • {{date}}');
    setWmOpacityPct(25);
    setWmFontSize(14);
    setWmInterval(7);
    setWmRotation(-15);
    setWmEnabled(true);
    setWmDefault(false);
    setWmModalOpen(true);
  };

  const openEditWmModal = (wm: WatermarkProfileRecord) => {
    setEditingWm(wm);
    setWmScope(wm.scope);
    setWmName(wm.name);
    setWmTemplate(wm.templateText);
    setWmOpacityPct(formatOpacityPct(wm.opacity));
    setWmFontSize(wm.fontSize);
    setWmInterval(wm.moveIntervalSeconds);
    setWmRotation(wm.rotationDegrees ?? -15);
    setWmEnabled(Boolean(wm.enabled));
    setWmDefault(Boolean(wm.isDefault));
    setWmModalOpen(true);
  };

  const handleSaveWatermark = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const normalizedOpacity = Math.min(1, Math.max(0.05, Number(wmOpacityPct) / 100));
    startTransition(async () => {
      try {
        if (editingWm) {
          await administrationApi.updateWatermarkProfile(editingWm.id, {
            name: wmName.trim(),
            templateText: wmTemplate.trim(),
            opacity: normalizedOpacity,
            fontSize: Math.max(10, Math.min(36, Number(wmFontSize) || 14)),
            moveIntervalSeconds: Math.max(2, Math.min(60, Number(wmInterval) || 7)),
            rotationDegrees: Number(wmRotation) || 0,
            enabled: wmEnabled,
            isDefault: wmDefault,
          });
          setNotice('تم تحديث إعدادات العلامة المائية.');
        } else {
          await administrationApi.createWatermarkProfile({
            scope: wmScope,
            name: wmName.trim(),
            templateText: wmTemplate.trim(),
            opacity: normalizedOpacity,
            fontSize: Math.max(10, Math.min(36, Number(wmFontSize) || 14)),
            moveIntervalSeconds: Math.max(2, Math.min(60, Number(wmInterval) || 7)),
            rotationDegrees: Number(wmRotation) || 0,
            enabled: wmEnabled,
            isDefault: wmDefault,
          });
          setNotice('تم إنشاء إعداد علامة مائية جديد.');
        }
        setWmModalOpen(false);
        await fetchData();
      } catch (err) {
        setError(err);
      }
    });
  };

  const handleToggleWatermark = (wm: WatermarkProfileRecord) => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await administrationApi.updateWatermarkProfile(wm.id, { enabled: !wm.enabled });
        setNotice(wm.enabled ? 'تم تعطيل العلامة المائية.' : 'تم تفعيل العلامة المائية.');
        await fetchData();
      } catch (err) {
        setError(err);
      }
    });
  };

  const handleConfirmDeleteWm = () => {
    if (!deleteWmTarget) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await administrationApi.deleteWatermarkProfile(deleteWmTarget.id);
        setDeleteWmTarget(null);
        setNotice('تم حذف إعداد العلامة المائية.');
        await fetchData();
      } catch (err) {
        setError(err);
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl sm:text-2xl font-bold text-portal-ink">
            <ShieldCheck className="h-6 w-6 shrink-0 text-gold-cta" />
            <span>إدارة الفيديو والحماية</span>
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-portal-secondary">
            رفع ملفات MP4 وتحويلها تلقائيًا إلى بث محمي، ضبط العلامة المائية المتحركة، ومراجعة تنبيهات الحماية.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ActionButton variant="secondary" onClick={() => void fetchData()} disabled={loading || isPending}>
            <RefreshCw className={`h-3.5 w-3.5 ml-1.5 ${loading ? 'animate-spin' : ''}`} />
            تحديث
          </ActionButton>
          {activeTab === 'assets' ? (
            <>
              <ActionButton variant="secondary" onClick={() => setRegisterModalOpen(true)}>
                <Plus className="h-3.5 w-3.5 ml-1.5" />
                تسجيل خارجي
              </ActionButton>
              <ActionButton variant="gold" onClick={() => openUploadModal()}>
                <Upload className="h-3.5 w-3.5 ml-1.5" />
                رفع فيديو
              </ActionButton>
            </>
          ) : null}
          {activeTab === 'watermarks' ? (
            <ActionButton variant="gold" onClick={openCreateWmModal}>
              <Plus className="h-3.5 w-3.5 ml-1.5" />
              إضافة علامة مائية
            </ActionButton>
          ) : null}
        </div>
      </div>

      {/* Admin-only FFmpeg & storage status banners */}
      {systemStatus ? (
        <div className="space-y-2">
          <div
            className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-card border p-3.5 text-xs ${
              systemStatus.ffmpeg.available
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            }`}
          >
            <div className="flex items-start gap-2">
              {systemStatus.ffmpeg.available ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <div>
                <span className="font-bold">
                  {systemStatus.ffmpeg.available
                    ? 'محرك المعالجة والتشفير جاهز'
                    : 'تنبيه للمسؤول فقط: محرك المعالجة غير مثبت'}
                </span>
                <p className="mt-0.5 opacity-90">{systemStatus.ffmpeg.messageAr}</p>
              </div>
            </div>
            {systemStatus.ffmpeg.version ? (
              <span dir="ltr" className="font-mono text-[11px] opacity-80 whitespace-nowrap">
                {systemStatus.ffmpeg.version}
              </span>
            ) : null}
          </div>

          {systemStatus.storage && !systemStatus.storage.writable ? (
            <div className="flex items-start gap-2 rounded-card border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-600 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">تنبيه للمسؤول فقط: مجلد تخزين الفيديو غير قابل للكتابة</span>
                <p className="mt-0.5 opacity-90">
                  تأكد من صلاحيات مجلد التخزين على الخادم قبل رفع ملفات جديدة.
                </p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? <ProblemAlert error={error} onRetry={() => void fetchData()} /> : null}
      {notice ? (
        <div className="flex items-center justify-between gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="إغلاق التنبيه"
            className="opacity-70 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-portal-border gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('assets')}
          className={`px-4 pb-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'assets'
              ? 'border-gold-cta text-gold-cta'
              : 'border-transparent text-portal-secondary hover:text-portal-ink'
          }`}
        >
          مكتبة الفيديوهات ({assets.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('watermarks')}
          className={`px-4 pb-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'watermarks'
              ? 'border-gold-cta text-gold-cta'
              : 'border-transparent text-portal-secondary hover:text-portal-ink'
          }`}
        >
          إعدادات العلامة المائية ({watermarks.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('incidents')}
          className={`px-4 pb-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'incidents'
              ? 'border-gold-cta text-gold-cta'
              : 'border-transparent text-portal-secondary hover:text-portal-ink'
          }`}
        >
          سجل تنبيهات الحماية ({incidents.length})
        </button>
      </div>

      {activeTab === 'assets' ? (
        <PortalCard className="p-4 sm:p-6 space-y-4">
          {loading ? (
            <div className="py-10 text-center text-xs text-portal-muted">جاري تحميل مكتبة الفيديوهات...</div>
          ) : assets.length === 0 ? (
            <div className="py-10 text-center text-xs text-portal-muted">
              لا توجد فيديوهات بعد. اضغط &quot;رفع فيديو MP4&quot; لرفع أول درس وتجهيزه تلقائيًا.
            </div>
          ) : (
            <>
              {/* Mobile cards */}
              <div className="space-y-3 md:hidden">
                {assets.map((ast) => {
                  const st = (ast.status || '').toUpperCase();
                  const isReady = st === 'ENCRYPTED';
                  const isFailed = st === 'FAILED';
                  const isProcessing = ['UPLOADING', 'QUEUED', 'TRANSCODING', 'PROCESSING'].includes(st);
                  const linkedLesson = ast.lessons?.[0];
                  const badgeTone = isReady ? 'ACTIVE' : isFailed ? 'SUSPENDED' : 'PENDING';
                  return (
                    <div
                      key={ast.id}
                      className="rounded-card border border-portal-border bg-portal-elevated/40 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-portal-ink">
                          {isProcessing ? (
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-gold-cta" />
                          ) : (
                            <Film className="h-3.5 w-3.5 shrink-0 text-gold-cta" />
                          )}
                          <span>{ast.title}</span>
                        </div>
                        <StatusBadge
                          status={badgeTone}
                          label={formatVideoStatusLabel(ast.status, 'ar')}
                        />
                      </div>
                      {isFailed && ast.errorMessage ? (
                        <p className="text-[11px] text-red-500 dark:text-red-400">{ast.errorMessage}</p>
                      ) : null}
                      <div className="grid grid-cols-2 gap-2 text-[11px] text-portal-secondary">
                        <div>
                          <span className="text-portal-muted">الدرس: </span>
                          {linkedLesson ? linkedLesson.titleAr : 'غير مرتبط'}
                        </div>
                        <div>
                          <span className="text-portal-muted">المدة: </span>
                          <span dir="ltr" className="font-mono">
                            {formatDurationLabel(ast.durationSeconds)}
                          </span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-portal-muted">تاريخ الإضافة: </span>
                          {formatSafeDate(ast.createdAt, 'ar', '—')}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-portal-border/60">
                        {isReady && linkedLesson ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewTarget({ lessonId: linkedLesson.id, title: ast.title })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-cta border border-emerald-500/40 bg-emerald-500/10 px-2.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300"
                          >
                            <Play className="h-3.5 w-3.5" />
                            <span>معاينة</span>
                          </button>
                        ) : null}
                        {isFailed ? (
                          <button
                            type="button"
                            onClick={() =>
                              openUploadModal({ title: ast.title, lessonId: linkedLesson?.id })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-2.5 text-[11px] font-semibold text-gold-cta"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>إعادة الرفع</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setDeleteAssetTarget(ast)}
                          className="inline-flex h-8 items-center gap-1 rounded-cta border border-red-500/40 bg-red-500/10 px-2.5 text-[11px] font-semibold text-red-500 dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block">
                <PortalTable
                  headers={['العنوان', 'الدرس المرتبط', 'المدة', 'الحالة', 'تاريخ الإضافة', 'الإجراءات']}
                >
                  {assets.map((ast) => {
                    const st = (ast.status || '').toUpperCase();
                    const isReady = st === 'ENCRYPTED';
                    const isFailed = st === 'FAILED';
                    const isProcessing = ['UPLOADING', 'QUEUED', 'TRANSCODING', 'PROCESSING'].includes(st);
                    const linkedLesson = ast.lessons?.[0];
                    const badgeTone = isReady ? 'ACTIVE' : isFailed ? 'SUSPENDED' : 'PENDING';
                    return (
                      <tr key={ast.id} className="hover:bg-portal-elevated/50 transition-colors">
                        <td className="px-4 py-3 text-xs text-portal-ink min-w-[200px]">
                          <div className="flex items-center gap-1.5 font-semibold">
                            {isProcessing ? (
                              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-gold-cta" />
                            ) : (
                              <Film className="h-3.5 w-3.5 shrink-0 text-gold-cta" />
                            )}
                            <span>{ast.title}</span>
                          </div>
                          {isFailed && ast.errorMessage ? (
                            <div className="mt-1 text-[11px] text-red-500 dark:text-red-400">
                              {ast.errorMessage}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-portal-secondary min-w-[160px]">
                          {linkedLesson ? (
                            <div>
                              <div className="text-portal-ink">{linkedLesson.titleAr}</div>
                              {linkedLesson.module?.course?.titleAr ? (
                                <div className="text-[11px] text-portal-muted">
                                  {linkedLesson.module.course.titleAr}
                                </div>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-portal-muted">غير مرتبط بدرس</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-portal-secondary whitespace-nowrap font-mono">
                          <span dir="ltr">{formatDurationLabel(ast.durationSeconds)}</span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge
                            status={badgeTone}
                            label={formatVideoStatusLabel(ast.status, 'ar')}
                          />
                        </td>
                        <td className="px-4 py-3 text-xs text-portal-secondary whitespace-nowrap">
                          {formatSafeDate(ast.createdAt, 'ar', '—')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {isReady && linkedLesson ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewTarget({ lessonId: linkedLesson.id, title: ast.title })
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-cta border border-emerald-500/40 bg-emerald-500/10 px-2.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                              >
                                <Play className="h-3.5 w-3.5" />
                                <span>معاينة</span>
                              </button>
                            ) : null}
                            {isFailed ? (
                              <button
                                type="button"
                                onClick={() =>
                                  openUploadModal({ title: ast.title, lessonId: linkedLesson?.id })
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-2.5 text-[11px] font-semibold text-gold-cta hover:bg-gold-cta/20 transition-colors"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>إعادة</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => setDeleteAssetTarget(ast)}
                              className="inline-flex h-8 items-center gap-1 rounded-cta border border-red-500/40 bg-red-500/10 px-2.5 text-[11px] font-semibold text-red-500 dark:text-red-400 hover:bg-red-500/20 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>حذف</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </PortalTable>
              </div>
            </>
          )}
        </PortalCard>
      ) : null}

      {activeTab === 'watermarks' ? (
        <PortalCard className="p-4 sm:p-6 space-y-4">
          {loading ? (
            <div className="py-10 text-center text-xs text-portal-muted">جاري تحميل إعدادات العلامة المائية...</div>
          ) : watermarks.length === 0 ? (
            <div className="py-10 text-center text-xs text-portal-muted">
              لا توجد إعدادات علامة مائية مخصصة بعد.
            </div>
          ) : (
            <>
              <div className="space-y-3 md:hidden">
                {watermarks.map((wm) => (
                  <div
                    key={wm.id}
                    className="rounded-card border border-portal-border bg-portal-elevated/40 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-portal-ink">{wm.name}</div>
                        {wm.isDefault ? (
                          <span className="text-[10px] text-gold-cta font-semibold">افتراضي</span>
                        ) : null}
                      </div>
                      <StatusBadge
                        status={wm.enabled ? 'ACTIVE' : 'INACTIVE'}
                        label={wm.enabled ? 'مفعل' : 'غير مفعل'}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-portal-secondary">
                      <div>
                        النطاق:{' '}
                        {wm.scope === 'GLOBAL_DEFAULT'
                          ? 'عام للجميع'
                          : wm.scope === 'COURSE'
                            ? 'كورس محدد'
                            : 'درس محدد'}
                      </div>
                      <div>
                        الشفافية: <span dir="ltr" className="font-mono">{formatOpacityPct(wm.opacity)}%</span>
                      </div>
                      <div>
                        الخط: <span dir="ltr" className="font-mono">{wm.fontSize}px</span>
                      </div>
                      <div>الحركة: كل {wm.moveIntervalSeconds} ث</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-portal-border/60">
                      <button
                        type="button"
                        onClick={() => openEditWmModal(wm)}
                        className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-2.5 text-[11px] font-semibold text-gold-cta"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>تعديل</span>
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleToggleWatermark(wm)}
                        className="inline-flex h-8 items-center gap-1 rounded-cta border border-portal-border px-2.5 text-[11px] font-semibold text-portal-secondary disabled:opacity-50"
                      >
                        <Power className="h-3.5 w-3.5" />
                        <span>{wm.enabled ? 'تعطيل' : 'تفعيل'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteWmTarget(wm)}
                        aria-label="حذف العلامة المائية"
                        className="inline-flex h-8 items-center gap-1 rounded-cta border border-red-500/40 bg-red-500/10 px-2.5 text-[11px] font-semibold text-red-500 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <PortalTable
                  headers={['الاسم', 'النطاق', 'الشفافية', 'الخط', 'الحركة', 'الحالة', 'الإجراءات']}
                >
                  {watermarks.map((wm) => (
                    <tr key={wm.id} className="hover:bg-portal-elevated/50 transition-colors">
                      <td className="px-4 py-3 text-xs text-portal-ink min-w-[160px]">
                        <div className="font-semibold">{wm.name}</div>
                        {wm.isDefault ? (
                          <span className="text-[10px] text-gold-cta font-semibold">افتراضي</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-xs text-portal-secondary whitespace-nowrap">
                        {wm.scope === 'GLOBAL_DEFAULT'
                          ? 'عام للجميع'
                          : wm.scope === 'COURSE'
                            ? 'كورس محدد'
                            : 'درس محدد'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-portal-ink">
                        <span dir="ltr">{formatOpacityPct(wm.opacity)}%</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-portal-ink">
                        <span dir="ltr">{wm.fontSize}px</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-portal-secondary">
                        كل {wm.moveIntervalSeconds} ث
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge
                          status={wm.enabled ? 'ACTIVE' : 'INACTIVE'}
                          label={wm.enabled ? 'مفعل' : 'غير مفعل'}
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditWmModal(wm)}
                            className="inline-flex h-8 items-center gap-1 rounded-cta border border-gold-cta/50 bg-gold-cta/10 px-2.5 text-[11px] font-semibold text-gold-cta hover:bg-gold-cta/20 transition-colors"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>تعديل</span>
                          </button>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleToggleWatermark(wm)}
                            className="inline-flex h-8 items-center gap-1 rounded-cta border border-portal-border px-2.5 text-[11px] font-semibold text-portal-secondary hover:border-gold-cta hover:text-portal-ink disabled:opacity-50"
                          >
                            <Power className="h-3.5 w-3.5" />
                            <span>{wm.enabled ? 'تعطيل' : 'تفعيل'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteWmTarget(wm)}
                            aria-label="حذف العلامة المائية"
                            className="inline-flex h-8 items-center gap-1 rounded-cta border border-red-500/40 bg-red-500/10 px-2.5 text-[11px] font-semibold text-red-500 dark:text-red-400 hover:bg-red-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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
      ) : null}

      {activeTab === 'incidents' ? (
        <PortalCard className="p-4 sm:p-6 space-y-4">
          <div className="flex items-start gap-2 rounded-card border border-portal-border bg-portal-elevated p-3 text-xs text-portal-secondary">
            <ShieldAlert className="h-4 w-4 shrink-0 text-gold-cta mt-0.5" />
            <span>
              يعرض هذا السجل محاولات التحميل أو التشغيل غير المصرح بها التي تم حجبها تلقائيًا.
            </span>
          </div>
          {loading ? (
            <div className="py-10 text-center text-xs text-portal-muted">جاري تحميل التنبيهات...</div>
          ) : incidents.length === 0 ? (
            <div className="py-10 text-center text-xs text-portal-muted">
              لا توجد تنبيهات حماية مسجلة حاليًا.
            </div>
          ) : (
            <>
              <div className="space-y-2.5 md:hidden">
                {incidents.map((inc) => (
                  <div
                    key={inc.id}
                    className="rounded-card border border-portal-border bg-portal-elevated/40 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-portal-ink">{inc.incidentType}</span>
                      <StatusBadge
                        status={inc.severity === 'CRITICAL' || inc.severity === 'HIGH' ? 'SUSPENDED' : 'PENDING'}
                        label={formatSeverityAr(inc.severity)}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-portal-secondary">
                      <span>{inc.status}</span>
                      <span>{formatSafeDate(inc.createdAt, 'ar', '—')}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <PortalTable headers={['نوع التنبيه', 'الأهمية', 'الحالة', 'التاريخ']}>
                  {incidents.map((inc) => (
                    <tr key={inc.id} className="hover:bg-portal-elevated/50 transition-colors">
                      <td className="px-4 py-3 text-xs font-medium text-portal-ink">
                        {inc.incidentType}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge
                          status={inc.severity === 'CRITICAL' || inc.severity === 'HIGH' ? 'SUSPENDED' : 'PENDING'}
                          label={formatSeverityAr(inc.severity)}
                        />
                      </td>
                      <td className="px-4 py-3 text-xs text-portal-secondary whitespace-nowrap">
                        {inc.status}
                      </td>
                      <td className="px-4 py-3 text-xs text-portal-secondary whitespace-nowrap">
                        {formatSafeDate(inc.createdAt, 'ar', '—')}
                      </td>
                    </tr>
                  ))}
                </PortalTable>
              </div>
            </>
          )}
        </PortalCard>
      ) : null}

      {/* Direct MP4/MOV/M4V Upload Modal */}
      <PortalModal
        isOpen={uploadModalOpen}
        onClose={() => {
          if (!isUploadingBusy) setUploadModalOpen(false);
        }}
        title="رفع فيديو جديد"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <p className="text-xs text-portal-secondary leading-relaxed">
            ارفع ملف الفيديو بصيغة MP4 أو MOV أو M4V مباشرة من جهازك. سيقوم النظام بتجهيزه وحمايته تلقائيًا وحذف الملف الخام بعد اكتمال المعالجة.
          </p>
          {uploadError ? (
            <div className="rounded-card border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-500 dark:text-red-300">
              {uploadError}
            </div>
          ) : null}
          <div>
            <label className="mb-1 block text-xs font-medium text-portal-secondary">
              عنوان الفيديو *
            </label>
            <PortalInput
              required
              disabled={isUploadingBusy}
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="مثال: الدرس الأول - أساسيات إدارة المخاطر"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-portal-secondary">
              ملف الفيديو (MP4 / MOV / M4V) *
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp4,.mov,.m4v,video/mp4,video/quicktime,video/x-m4v"
              disabled={isUploadingBusy}
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              className="block w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink file:ml-3 file:rounded file:border-0 file:bg-gold-cta file:px-3 file:py-1 file:text-xs file:font-bold file:text-ink-onGold"
            />
            {uploadFile ? (
              <p className="mt-1 text-[11px] text-portal-muted">
                {uploadFile.name} •{' '}
                <span dir="ltr" className="font-mono">
                  {formatFileSize(uploadFile.size)}
                </span>
              </p>
            ) : null}
          </div>
          {isUploadingBusy ? (
            <div className="space-y-2 rounded-card border border-gold-cta/30 bg-gold-cta/5 p-3">
              <div className="flex items-center justify-between gap-2 text-xs text-portal-ink">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-gold-cta" />
                  {uploadPhase === 'saving'
                    ? 'تم إرسال الملف — جاري الحفظ وبدء المعالجة...'
                    : 'جاري رفع الملف...'}
                </span>
                <span dir="ltr" className="font-mono font-semibold text-gold-cta">
                  {uploadProgress}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-portal-elevated">
                <div
                  className="h-full bg-gold-cta transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              {uploadTotalBytes > 0 ? (
                <div className="flex justify-between text-[11px] text-portal-muted font-mono" dir="ltr">
                  <span>
                    {formatFileSize(uploadLoadedBytes)} / {formatFileSize(uploadTotalBytes)}
                  </span>
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            {uploadPhase === 'uploading' ? (
              <ActionButton variant="danger" type="button" onClick={handleCancelUpload}>
                إلغاء الرفع
              </ActionButton>
            ) : (
              <ActionButton
                variant="secondary"
                disabled={isUploadingBusy}
                onClick={() => setUploadModalOpen(false)}
              >
                إلغاء
              </ActionButton>
            )}
            <ActionButton
              variant="gold"
              type="submit"
              disabled={isUploadingBusy || !uploadFile || (Boolean(uploadFile) && !isSupportedVideoFile(uploadFile))}
            >
              {isUploadingBusy
                ? uploadPhase === 'saving'
                  ? 'جاري الحفظ...'
                  : 'جاري الرفع...'
                : 'رفع وتجهيز الفيديو'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>

      {/* Admin Protected Preview Modal */}
      <PortalModal
        isOpen={Boolean(previewTarget)}
        onClose={() => setPreviewTarget(null)}
        title={previewTarget ? `معاينة الفيديو: ${previewTarget.title}` : 'معاينة الفيديو'}
        maxWidthClass="max-w-4xl"
      >
        {previewTarget ? (
          <ProtectedVideoPlayer
            lessonId={previewTarget.lessonId}
            title={previewTarget.title}
            portalType="ADMINISTRATION"
          />
        ) : null}
      </PortalModal>

      {/* Register External Asset Modal */}
      <PortalModal
        isOpen={registerModalOpen}
        onClose={() => setRegisterModalOpen(false)}
        title="تسجيل فيديو من مزود خارجي"
      >
        <form onSubmit={handleRegisterAsset} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-portal-secondary">المزود</label>
            <select
              value={extProvider}
              onChange={(e) => setExtProvider(e.target.value as VideoProviderCode)}
              className="h-[34px] w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="INTERNAL_SANDBOX">التخزين المحلي المحمي</option>
              <option value="BUNNY_STREAM">Bunny Stream</option>
              <option value="CLOUDFLARE_STREAM">Cloudflare Stream</option>
              <option value="MUX">Mux</option>
              <option value="AWS_MEDIA_CONVERT">AWS MediaConvert</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-portal-secondary">
              معرف الفيديو لدى المزود
            </label>
            <PortalInput
              required
              dir="ltr"
              value={extProviderVideoId}
              onChange={(e) => setExtProviderVideoId(e.target.value)}
              placeholder="provider-video-id"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-portal-secondary">
              عنوان الفيديو
            </label>
            <PortalInput
              required
              value={extTitle}
              onChange={(e) => setExtTitle(e.target.value)}
              placeholder="عنوان الدرس"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-portal-secondary">
              نمط الحماية
            </label>
            <select
              value={extEncryption}
              onChange={(e) => setExtEncryption(e.target.value as VideoEncryptionCode)}
              className="h-[34px] w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="HLS_AES_128">حماية قياسية</option>
              <option value="MULTI_DRM_READY">حماية متقدمة</option>
            </select>
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setRegisterModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري التسجيل...' : 'حفظ'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>

      {/* Create / Edit Watermark Modal */}
      <PortalModal
        isOpen={wmModalOpen}
        onClose={() => setWmModalOpen(false)}
        title={editingWm ? 'تعديل إعدادات العلامة المائية' : 'إضافة علامة مائية جديدة'}
      >
        <form onSubmit={handleSaveWatermark} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">الاسم</label>
              <PortalInput
                required
                value={wmName}
                onChange={(e) => setWmName(e.target.value)}
                placeholder="العلامة المائية الافتراضية"
              />
            </div>
            {!editingWm ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-portal-secondary">النطاق</label>
                <select
                  value={wmScope}
                  onChange={(e) => setWmScope(e.target.value as WatermarkScopeCode)}
                  className="h-[34px] w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                >
                  <option value="GLOBAL_DEFAULT">عام للجميع</option>
                  <option value="COURSE">كورس محدد</option>
                  <option value="LESSON">درس محدد</option>
                </select>
              </div>
            ) : null}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-portal-secondary">
              قالب النص (يدعم {'{{name}}'} و {'{{email}}'} و {'{{date}}'})
            </label>
            <PortalInput
              required
              dir="ltr"
              value={wmTemplate}
              onChange={(e) => setWmTemplate(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                الشفافية (%)
              </label>
              <PortalInput
                type="number"
                min={5}
                max={100}
                dir="ltr"
                value={wmOpacityPct}
                onChange={(e) => setWmOpacityPct(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                حجم الخط
              </label>
              <PortalInput
                type="number"
                min={10}
                max={36}
                dir="ltr"
                value={wmFontSize}
                onChange={(e) => setWmFontSize(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                الحركة (ث)
              </label>
              <PortalInput
                type="number"
                min={2}
                max={60}
                dir="ltr"
                value={wmInterval}
                onChange={(e) => setWmInterval(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-portal-secondary">
                الميلان
              </label>
              <PortalInput
                type="number"
                min={-45}
                max={45}
                dir="ltr"
                value={wmRotation}
                onChange={(e) => setWmRotation(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <label className="inline-flex items-center gap-2 text-xs text-portal-ink cursor-pointer">
              <input
                type="checkbox"
                checked={wmEnabled}
                onChange={(e) => setWmEnabled(e.target.checked)}
                className="h-4 w-4 accent-gold-cta"
              />
              <span>مفعلة</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-portal-ink cursor-pointer">
              <input
                type="checkbox"
                checked={wmDefault}
                onChange={(e) => setWmDefault(e.target.checked)}
                className="h-4 w-4 accent-gold-cta"
              />
              <span>تعيين كافتراضية</span>
            </label>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setWmModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPending}>
              {isPending ? 'جاري الحفظ...' : 'حفظ'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>

      {/* Delete Video Asset Confirmation */}
      <PortalModal
        isOpen={Boolean(deleteAssetTarget)}
        onClose={() => setDeleteAssetTarget(null)}
        title="تأكيد حذف الفيديو"
      >
        <div className="space-y-4">
          <p className="text-xs text-portal-secondary leading-relaxed">
            هل أنت متأكد من حذف الفيديو{' '}
            <span className="font-bold text-portal-ink">&quot;{deleteAssetTarget?.title}&quot;</span>؟
            سيتم فك ارتباطه بأي دروس أو جلسات مرتبطة وحذف ملفاته نهائيًا.
          </p>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setDeleteAssetTarget(null)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="danger" onClick={handleConfirmDeleteAsset} disabled={isPending}>
              {isPending ? 'جاري الحذف...' : 'تأكيد الحذف'}
            </ActionButton>
          </div>
        </div>
      </PortalModal>

      {/* Delete Watermark Confirmation */}
      <PortalModal
        isOpen={Boolean(deleteWmTarget)}
        onClose={() => setDeleteWmTarget(null)}
        title="تأكيد حذف العلامة المائية"
      >
        <div className="space-y-4">
          <p className="text-xs text-portal-secondary leading-relaxed">
            هل أنت متأكد من حذف إعداد العلامة المائية{' '}
            <span className="font-bold text-portal-ink">&quot;{deleteWmTarget?.name}&quot;</span>؟
          </p>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <ActionButton variant="secondary" onClick={() => setDeleteWmTarget(null)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="danger" onClick={handleConfirmDeleteWm} disabled={isPending}>
              {isPending ? 'جاري الحذف...' : 'تأكيد الحذف'}
            </ActionButton>
          </div>
        </div>
      </PortalModal>
    </div>
  );
}
