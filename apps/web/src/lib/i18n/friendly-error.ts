import { ProblemDetailsError } from '@/lib/api/http-client';
import type { SupportedLocale } from './locale-context';

export interface FriendlyErrorCopy {
  title: string;
  detail: string;
  showLoginCta: boolean;
  isRateLimited: boolean;
}

const TECHNICAL_LEAK_REGEX =
  /\b(AES(?:-128)?|HLS|DASH|DRM|FFmpeg|ffprobe|stack|trace|prisma|postgres|sql|enoent|econnrefused|jwt|bearer|token|AUTH_[A-Z_]+|VIDEO_[A-Z_]+|PORTAL_[A-Z_]+|IDOR_[A-Z_]+|STREAM_[A-Z_]+|HTTP\s*[45]\d{2})\b|\/home\/|\/var\/|\/app\//i;

const EXACT_CODE_COPY: Record<
  string,
  { ar: [string, string]; en: [string, string]; showLogin?: boolean }
> = {
  AUTH_TOKEN_MISSING: {
    ar: ['يرجى تسجيل الدخول للمتابعة', 'يرجى تسجيل الدخول بحسابك لمشاهدة هذا المحتوى أو إتمام هذا الإجراء.'],
    en: ['Please sign in to continue', 'Please sign in to your account to view this content or complete this action.'],
    showLogin: true,
  },
  AUTH_INVALID_TOKEN: {
    ar: ['انتهت جلسة الدخول', 'انتهت صلاحية جلستك الحالية. يرجى تسجيل الدخول مرة أخرى للمتابعة.'],
    en: ['Session expired', 'Your session has expired. Please sign in again to continue.'],
    showLogin: true,
  },
  UNAUTHORIZED: {
    ar: ['يرجى تسجيل الدخول للمتابعة', 'يجب تسجيل الدخول للوصول إلى هذا المحتوى.'],
    en: ['Sign in required', 'Please sign in to access this content.'],
    showLogin: true,
  },
  ENROLLMENT_REQUIRED: {
    ar: ['يلزم التسجيل في الكورس', 'يرجى التسجيل في هذا الكورس أولًا لفتح الدرس والمتابعة.'],
    en: ['Course enrollment required', 'Please enroll in this course first to unlock and watch this lesson.'],
  },
  TIER_ACCESS_DENIED: {
    ar: ['المحتوى غير متاح لفئة حسابك', 'يرجى ترقية فئة حسابك للوصول إلى هذا الدرس أو المرجع.'],
    en: ['Upgrade required', 'This content is not included in your current account tier.'],
  },
  VIDEO_DEVICE_LIMIT_EXCEEDED: {
    ar: ['تم الوصول للحد الأقصى للأجهزة', 'يمكنك إنهاء إحدى جلسات الأجهزة الأخرى للمتابعة على هذا الجهاز.'],
    en: ['Device limit reached', 'Please close another active viewing session to continue on this device.'],
  },
  VIDEO_NOT_READY: {
    ar: ['الفيديو قيد التجهيز حاليًا', 'هذا الدرس يتم تجهيزه الآن وسيكون جاهزًا للمشاهدة خلال دقائق.'],
    en: ['Video is being prepared', 'This lesson video is currently being prepared and will be ready shortly.'],
  },
  VIDEO_ASSET_NOT_ATTACHED: {
    ar: ['لا يوجد فيديو متاح لهذا الدرس', 'لم يتم ربط فيديو بهذا الدرس بعد. يرجى المحاولة لاحقًا.'],
    en: ['No video available', 'A video has not been added to this lesson yet.'],
  },
  VIDEO_ASSET_FILE_NOT_FOUND: {
    ar: ['الفيديو غير متاح حاليًا', 'تعذّر تشغيل هذا الدرس حاليًا. يرجى المحاولة مرة أخرى لاحقًا.'],
    en: ['Video unavailable', 'This lesson video cannot be played right now. Please try again later.'],
  },
  VIDEO_SESSION_EXPIRED: {
    ar: ['انتهت جلسة المشاهدة', 'يرجى تحديث الصفحة لبدء جلسة مشاهدة جديدة.'],
    en: ['Viewing session expired', 'Please refresh the page to resume watching.'],
  },
  VIDEO_SESSION_REVOKED: {
    ar: ['توقفت جلسة المشاهدة', 'تم إيقاف جلسة المشاهدة الحالية. يرجى تحديث الصفحة أو التحقق من أجهزتك النشطة.'],
    en: ['Viewing session ended', 'Your current viewing session has stopped. Please refresh or check your active devices.'],
  },
  STREAM_ACCESS_DENIED: {
    ar: ['العرض متاح داخل المنصة فقط', 'يمكن تشغيل هذا الفيديو فقط من خلال مشغّل الأكاديمية الرسمي.'],
    en: ['Playback restricted', 'This video can only be played inside the official academy player.'],
  },
  RATE_LIMITED: {
    ar: ['تم تجاوز الحد المسموح مؤقتًا', 'يرجى الانتظار قليلًا ثم المحاولة مرة أخرى.'],
    en: ['Too many attempts', 'Please wait a moment and try again.'],
  },
  NETWORK_ERROR: {
    ar: ['تعذّر الاتصال بالخادم', 'تحقق من اتصال الإنترنت لديك ثم حاول مرة أخرى.'],
    en: ['Connection issue', 'Please check your internet connection and try again.'],
  },
  REQUEST_TIMEOUT: {
    ar: ['استغرق الطلب وقتًا أطول من المعتاد', 'يرجى المحاولة مرة أخرى بعد قليل.'],
    en: ['Request timed out', 'The server took too long to respond. Please try again shortly.'],
  },
};

export function sanitizeUserMessage(raw: string | undefined | null, fallback: string): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (TECHNICAL_LEAK_REGEX.test(trimmed)) return fallback;
  if (/authentication required|valid access token is required|internal server error/i.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export function getFriendlyErrorCopy(params: {
  error: unknown;
  locale: SupportedLocale;
  fallbackMessage?: string;
}): FriendlyErrorCopy {
  const { error, locale, fallbackMessage } = params;
  const isAr = locale === 'ar';

  const genericTitle = isAr ? 'تعذّر إتمام الطلب' : 'Request could not be completed';
  const genericDetail =
    fallbackMessage ||
    (isAr
      ? 'حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى بعد قليل.'
      : 'An unexpected error occurred. Please try again in a moment.');

  if (!error) {
    return { title: genericTitle, detail: genericDetail, showLoginCta: false, isRateLimited: false };
  }

  if (error instanceof ProblemDetailsError) {
    const code = (error.code || '').toUpperCase();
    const mapped = EXACT_CODE_COPY[code];
    if (mapped) {
      return {
        title: isAr ? mapped.ar[0] : mapped.en[0],
        detail: isAr ? mapped.ar[1] : mapped.en[1],
        showLoginCta: Boolean(mapped.showLogin),
        isRateLimited: error.status === 429 || code === 'RATE_LIMITED',
      };
    }

    if (error.status === 401) {
      return {
        title: isAr ? 'يرجى تسجيل الدخول للمتابعة' : 'Please sign in to continue',
        detail: isAr
          ? 'يرجى تسجيل الدخول بحسابك لمشاهدة هذا المحتوى أو إتمام هذا الإجراء.'
          : 'Please sign in to your account to view this content or continue.',
        showLoginCta: true,
        isRateLimited: false,
      };
    }

    if (error.status === 403) {
      return {
        title: isAr ? 'غير مصرح بالوصول' : 'Access restricted',
        detail: isAr
          ? 'لا تملك صلاحية الوصول إلى هذا المحتوى في الوقت الحالي.'
          : 'You do not currently have permission to access this content.',
        showLoginCta: false,
        isRateLimited: false,
      };
    }

    if (error.status === 404) {
      return {
        title: isAr ? 'المحتوى غير موجود' : 'Content not found',
        detail: isAr
          ? 'لم يتم العثور على العنصر المطلوب. قد يكون تم نقله أو حذفه.'
          : 'The requested item could not be found.',
        showLoginCta: false,
        isRateLimited: false,
      };
    }

    if (error.status === 429) {
      return {
        title: isAr ? 'تم تجاوز الحد المسموح مؤقتًا' : 'Too many attempts',
        detail: isAr
          ? 'يرجى الانتظار قليلًا ثم المحاولة مرة أخرى.'
          : 'Please wait a moment before trying again.',
        showLoginCta: false,
        isRateLimited: true,
      };
    }

    if (error.status >= 500) {
      return {
        title: isAr ? 'حدث خلل مؤقت' : 'Temporary issue',
        detail: isAr
          ? 'نواجه مشكلة مؤقتة في الخدمة حاليًا. يرجى المحاولة مرة أخرى بعد قليل.'
          : 'We are experiencing a temporary service issue. Please try again shortly.',
        showLoginCta: false,
        isRateLimited: false,
      };
    }

    // For 400/409/422 validation errors, allow safe non-technical message through.
    return {
      title: sanitizeUserMessage(error.title, genericTitle),
      detail: sanitizeUserMessage(error.detail, genericDetail),
      showLoginCta: false,
      isRateLimited: false,
    };
  }

  const rawMsg = error instanceof Error ? error.message : String(error);
  return {
    title: genericTitle,
    detail: sanitizeUserMessage(rawMsg, genericDetail),
    showLoginCta: false,
    isRateLimited: false,
  };
}

/**
 * Safe date formatter that never outputs "Invalid Date".
 */
export function formatSafeDate(
  value: string | number | Date | null | undefined,
  locale: SupportedLocale = 'ar',
  fallback?: string,
): string {
  const emptyText = fallback ?? (locale === 'ar' ? 'غير منشور' : 'Not published');
  if (value === null || value === undefined || value === '') return emptyText;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return emptyText;
  try {
    return date.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatVideoStatusLabel(
  status: string | null | undefined,
  locale: SupportedLocale = 'ar',
): string {
  const key = (status || '').toUpperCase();
  const isAr = locale === 'ar';
  switch (key) {
    case 'UPLOADING':
      return isAr ? 'جاري الرفع' : 'Uploading';
    case 'QUEUED':
      return isAr ? 'في الانتظار' : 'Queued';
    case 'TRANSCODING':
    case 'PROCESSING':
      return isAr ? 'جاري التشفير' : 'Processing';
    case 'ENCRYPTED':
      return isAr ? 'جاهز' : 'Ready';
    case 'FAILED':
      return isAr ? 'فشل' : 'Failed';
    case 'ARCHIVED':
      return isAr ? 'مؤرشف' : 'Archived';
    default:
      return isAr ? 'غير محدد' : 'Pending';
  }
}

export function formatPublishStatusLabel(
  status: string | null | undefined,
  locale: SupportedLocale = 'ar',
): string {
  const key = (status || '').toUpperCase();
  const isAr = locale === 'ar';
  switch (key) {
    case 'PUBLISHED':
      return isAr ? 'مفعل' : 'Active';
    case 'DRAFT':
      return isAr ? 'غير مفعل' : 'Draft';
    case 'IN_REVIEW':
    case 'REVIEW':
      return isAr ? 'قيد المراجعة' : 'In Review';
    case 'ARCHIVED':
      return isAr ? 'مؤرشف' : 'Archived';
    default:
      return isAr ? 'غير مفعل' : 'Inactive';
  }
}
