export const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.mov', '.m4v'] as const;
export const DEFAULT_MAX_VIDEO_BYTES = 500 * 1024 * 1024;

export type LessonUploadPhase =
  | 'idle'
  | 'uploading'
  | 'saving'
  | 'processing'
  | 'ready'
  | 'failed';

export interface LessonUploadTracker {
  phase: LessonUploadPhase;
  percent: number;
  loadedBytes: number;
  totalBytes: number;
  fileName: string;
  errorMessage?: string;
}

export function isSupportedVideoFile(file: { name?: string; type?: string }): boolean {
  const lowerName = (file.name || '').trim().toLowerCase();
  const hasAllowedExt = ALLOWED_VIDEO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (hasAllowedExt) return true;
  const mime = (file.type || '').trim().toLowerCase();
  return mime === 'video/mp4' || mime === 'video/quicktime' || mime === 'video/x-m4v';
}

export function formatFileSize(bytes?: number | null): string {
  const num = Number(bytes ?? 0);
  if (!Number.isFinite(num) || num <= 0) return '—';
  if (num < 1024) return `${Math.round(num)} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(1)} MB`;
  return `${(num / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDurationLabel(seconds?: number | null): string {
  const total = Math.max(0, Math.round(Number(seconds ?? 0)));
  if (!Number.isFinite(total) || total === 0) return '—';
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function buildSafeCourseSlug(rawSlug: string, titleEn?: string, titleAr?: string): string {
  const source = (rawSlug || titleEn || '').trim().toLowerCase();
  const cleaned = source
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
  if (cleaned) return cleaned;
  // Deterministic safe fallback for Arabic-only titles
  const hashHint = (titleAr || '')
    .split('')
    .reduce((acc, ch) => ((acc * 31 + ch.charCodeAt(0)) >>> 0), 7)
    .toString(36);
  return `course-${hashHint}-${Date.now().toString(36).slice(-4)}`;
}

export function buildCourseCreatePayload(input: {
  slug?: string;
  titleAr: string;
  titleEn?: string;
  summaryAr?: string;
  summaryEn?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  levelId: string;
  instructorId?: string;
  requiredTier: 'ACADEMY_FREE' | 'DEMO_TRADER' | 'LIVE_CLIENT' | 'VIP_CLIENT';
  targetPlatforms: Array<'MT4' | 'MT5' | 'IX_APP' | 'IX_SOCIAL'>;
  publishStatus: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
  thumbnailKey?: string | null;
  estimatedMinutes?: number;
}) {
  const titleAr = input.titleAr.trim();
  const titleEn = input.titleEn?.trim() || titleAr;
  const summaryAr = input.summaryAr?.trim() || titleAr;
  const summaryEn = input.summaryEn?.trim() || titleEn;
  const descriptionAr =
    input.descriptionAr?.trim() || `${summaryAr} — دورة تعليمية ضمن أكاديمية إنفينوكس`;
  const descriptionEn =
    input.descriptionEn?.trim() || `${summaryEn} — INFINOX Trading Academy educational course`;
  const cleanThumb = input.thumbnailKey?.trim() || '';

  return {
    slug: buildSafeCourseSlug(input.slug ?? '', input.titleEn, titleAr),
    titleAr,
    titleEn,
    summaryAr,
    summaryEn,
    descriptionAr,
    descriptionEn,
    levelId: input.levelId,
    ...(input.instructorId ? { instructorId: input.instructorId } : {}),
    requiredTier: input.requiredTier,
    targetPlatforms: input.targetPlatforms.length > 0 ? input.targetPlatforms : ['MT5' as const],
    publishStatus: input.publishStatus,
    ...(cleanThumb ? { thumbnailKey: cleanThumb } : {}),
    estimatedMinutes: Math.max(0, Number(input.estimatedMinutes) || 0),
  };
}
