import { ProblemDetailsError } from '@/lib/api/http-client';
import type { ProblemFieldError } from '@/lib/api/types';
import type { SupportedLocale } from './locale-context';

export interface FriendlyFieldError {
  field: string;
  label: string;
  message: string;
}

export interface FriendlyErrorCopy {
  title: string;
  detail: string;
  showLoginCta: boolean;
  isRateLimited: boolean;
  fieldErrors: FriendlyFieldError[];
}

const TECHNICAL_LEAK_REGEX =
  /\b(AES(?:-128)?|HLS|DASH|DRM|FFmpeg|ffprobe|stack|trace|prisma|postgres|sql|enoent|econnrefused|jwt|bearer|token|AUTH_[A-Z_]+|VIDEO_[A-Z_]+|PORTAL_[A-Z_]+|IDOR_[A-Z_]+|STREAM_[A-Z_]+|HTTP\s*[45]\d{2})\b|\/home\/|\/var\/|\/app\//i;

const GENERIC_ENGLISH_ERROR_REGEX =
  /^(bad request|request validation failed\.?|validation error|http error|request error|unprocessable entity|internal server error|conflict)$/i;

const RAW_UUID_VALIDATION_REGEX =
  /validation failed\s*\(\s*uuid|invalid uuid format|uuid\s+v\s*\d+\s+is\s+expected/i;

const FIELD_LABELS: Record<string, { ar: string; en: string }> = {
  email: { ar: 'البريد الإلكتروني', en: 'Email' },
  password: { ar: 'كلمة المرور', en: 'Password' },
  newPassword: { ar: 'كلمة المرور الجديدة', en: 'New password' },
  fullName: { ar: 'الاسم الكامل', en: 'Full name' },
  preferredLocale: { ar: 'اللغة المفضلة', en: 'Preferred language' },
  certificateDisplayMode: { ar: 'طريقة عرض الاسم في الشهادة', en: 'Certificate name mode' },
  slug: { ar: 'الرابط المختصر', en: 'Slug' },
  titleAr: { ar: 'العنوان بالعربية', en: 'Arabic title' },
  titleEn: { ar: 'العنوان بالإنجليزية', en: 'English title' },
  summaryAr: { ar: 'الملخص بالعربية', en: 'Arabic summary' },
  summaryEn: { ar: 'الملخص بالإنجليزية', en: 'English summary' },
  descriptionAr: { ar: 'الوصف بالعربية', en: 'Arabic description' },
  descriptionEn: { ar: 'الوصف بالإنجليزية', en: 'English description' },
  levelId: { ar: 'المستوى التعليمي', en: 'Course level' },
  instructorId: { ar: 'المحاضر', en: 'Instructor' },
  requiredTier: { ar: 'فئة الحساب', en: 'Account tier' },
  targetPlatforms: { ar: 'منصات التداول', en: 'Trading platforms' },
  thumbnailKey: { ar: 'صورة الغلاف', en: 'Cover image' },
  estimatedMinutes: { ar: 'المدة التقديرية', en: 'Estimated duration' },
  lessonId: { ar: 'الدرس', en: 'Lesson' },
  title: { ar: 'العنوان', en: 'Title' },
};

export function translateFieldError(
  err: ProblemFieldError,
  locale: SupportedLocale,
): FriendlyFieldError {
  const isAr = locale === 'ar';
  const fieldKey = err.field || 'body';
  const label = FIELD_LABELS[fieldKey]?.[locale] ?? (isAr ? 'حقل الإدخال' : fieldKey);
  const code = (err.code || '').toUpperCase();
  const raw = (err.message || '').toLowerCase();

  let message: string;
  if (fieldKey === 'password' || code === 'WEAK_PASSWORD') {
    message = isAr
      ? 'يجب أن تتكون كلمة المرور من 10 أحرف على الأقل وتشمل حرفًا كبيرًا، حرفًا صغيرًا، رقمًا، ورمزًا خاصًا.'
      : 'Password must be 10–128 chars with uppercase, lowercase, number, and symbol.';
  } else if (code === 'INVALID_EMAIL' || (fieldKey === 'email' && raw.includes('email'))) {
    message = isAr
      ? 'يرجى إدخال بريد إلكتروني صحيح.'
      : 'Please enter a valid email address.';
  } else if (code === 'UNEXPECTED_FIELD') {
    message = isAr
      ? 'تم إرسال بيانات غير متوقعة. يرجى تحديث الصفحة والمحاولة مرة أخرى.'
      : 'An unexpected field was submitted. Please refresh and try again.';
  } else if (code === 'INVALID_UUID') {
    message = isAr
      ? `يرجى اختيار ${label} صحيح.`
      : `Please select a valid ${label}.`;
  } else if (code === 'INVALID_SLUG') {
    message = isAr
      ? 'الرابط المختصر يجب أن يحتوي على أحرف إنجليزية صغيرة وأرقام وشرطات فقط.'
      : 'Slug must use lowercase letters, numbers, and hyphens only.';
  } else if (code === 'MIN_LENGTH') {
    message = isAr
      ? `${label} أقصر من الحد الأدنى المطلوب.`
      : `${label} is shorter than the minimum required length.`;
  } else if (code === 'MAX_LENGTH') {
    message = isAr
      ? `${label} أطول من الحد المسموح.`
      : `${label} exceeds the maximum allowed length.`;
  } else if (code === 'REQUIRED') {
    message = isAr
      ? `${label} حقل مطلوب.`
      : `${label} is required.`;
  } else if (code === 'INVALID_ENUM') {
    message = isAr
      ? `القيمة المختارة لحقل ${label} غير صالحة.`
      : `The selected value for ${label} is invalid.`;
  } else if (code === 'INVALID_NUMBER') {
    message = isAr
      ? `يرجى إدخال رقم صحيح في حقل ${label}.`
      : `Please enter a valid number for ${label}.`;
  } else {
    message = isAr
      ? `يرجى التحقق من قيمة حقل ${label}.`
      : `Please verify the value entered for ${label}.`;
  }

  return { field: fieldKey, label, message };
}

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
  AUTH_EMAIL_IN_USE: {
    ar: ['البريد الإلكتروني مسجّل بالفعل', 'هذا البريد الإلكتروني مرتبط بحساب موجود مسبقًا. يمكنك تسجيل الدخول أو استخدام بريد آخر.'],
    en: ['Email already registered', 'An account with this email address already exists. Sign in or use another email.'],
    showLogin: true,
  },
  AUTH_INVALID_CREDENTIALS: {
    ar: ['بيانات الدخول غير صحيحة', 'البريد الإلكتروني أو كلمة المرور غير صحيحة. يرجى التحقق والمحاولة مجددًا.'],
    en: ['Invalid credentials', 'Incorrect email or password. Please try again.'],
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
  INVALID_MP4_SIGNATURE: {
    ar: ['صيغة الفيديو غير مدعومة', 'يرجى اختيار ملف فيديو صالح بصيغة MP4 أو MOV أو M4V.'],
    en: ['Unsupported video format', 'Please choose a valid MP4, MOV, or M4V video file.'],
  },
  INVALID_VIDEO_EXTENSION: {
    ar: ['صيغة الفيديو غير مدعومة', 'الامتدادات المسموحة هي: MP4 وMOV وM4V فقط.'],
    en: ['Unsupported file type', 'Only MP4, MOV, and M4V video files are supported.'],
  },
  VIDEO_FILE_TOO_LARGE: {
    ar: ['حجم الفيديو أكبر من المسموح', 'يرجى اختيار ملف فيديو أصغر حجمًا والمحاولة مرة أخرى.'],
    en: ['Video file too large', 'Please upload a smaller video file and try again.'],
  },
  EMPTY_VIDEO_UPLOAD: {
    ar: ['لم يتم استلام ملف الفيديو', 'يرجى اختيار ملف فيديو صالح قبل الضغط على رفع.'],
    en: ['No video received', 'Please select a valid video file before uploading.'],
  },
  UPLOAD_FAILED: {
    ar: ['فشل رفع الفيديو', 'تعذّر رفع أو معالجة ملف الفيديو. تأكد من الاتصال وحجم الملف وحاول مرة أخرى.'],
    en: ['Video upload failed', 'Unable to upload or process the video file. Check your connection and file size, then try again.'],
  },
  VIDEO_STORAGE_UNAVAILABLE: {
    ar: ['تعذّر حفظ ملف الفيديو', 'خدمة تخزين الفيديو غير متاحة حاليًا. يرجى إبلاغ الدعم الفني.'],
    en: ['Video storage unavailable', 'Video storage is currently unavailable. Please contact support.'],
  },
  INSTRUCTOR_REQUIRED: {
    ar: ['المحاضر مطلوب', 'يرجى إضافة وتفعيل محاضر واحد على الأقل قبل إنشاء الكورس.'],
    en: ['Instructor required', 'Please add and activate an instructor before creating a course.'],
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
  if (GENERIC_ENGLISH_ERROR_REGEX.test(trimmed)) return fallback;
  if (/^validation failed for fields:/i.test(trimmed)) return fallback;
  if (RAW_UUID_VALIDATION_REGEX.test(trimmed)) return fallback;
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
    return {
      title: genericTitle,
      detail: genericDetail,
      showLoginCta: false,
      isRateLimited: false,
      fieldErrors: [],
    };
  }

  if (error instanceof ProblemDetailsError) {
    const code = (error.code || '').toUpperCase();
    const mapped = EXACT_CODE_COPY[code];
    const sourceFieldErrors: ProblemFieldError[] =
      error.fieldErrors && error.fieldErrors.length > 0
        ? error.fieldErrors
        : (error.invalidParams ?? []).map((p) => ({
            field: p.name,
            code: '',
            message: p.reason,
          }));
    const translatedFieldErrors = sourceFieldErrors.map((f) => translateFieldError(f, locale));

    if (mapped) {
      return {
        title: isAr ? mapped.ar[0] : mapped.en[0],
        detail: isAr ? mapped.ar[1] : mapped.en[1],
        showLoginCta: Boolean(mapped.showLogin),
        isRateLimited: error.status === 429 || code === 'RATE_LIMITED',
        fieldErrors: translatedFieldErrors,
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
        fieldErrors: [],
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
        fieldErrors: [],
      };
    }

    if (code === 'FXBO_LINK_NOT_FOUND') {
      return {
        title: isAr ? 'الحساب غير مرتبط بـ FXBackOffice' : 'Account not linked to FXBackOffice',
        detail: isAr
          ? 'هذا العميل غير مرتبط بحساب FXBO حاليًا، لذلك لا يمكن تنفيذ المزامنة.'
          : 'This client does not have an FXBackOffice link yet, so sync cannot run.',
        showLoginCta: false,
        isRateLimited: false,
        fieldErrors: [],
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
        fieldErrors: [],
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
        fieldErrors: [],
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
        fieldErrors: [],
      };
    }

    if (translatedFieldErrors.length > 0 || code === 'VALIDATION_ERROR' || error.status === 400) {
      if (
        RAW_UUID_VALIDATION_REGEX.test(error.detail || '') ||
        RAW_UUID_VALIDATION_REGEX.test(error.title || '')
      ) {
        return {
          title: isAr ? 'معرّف غير صالح' : 'Invalid identifier',
          detail: isAr
            ? 'تعذّر قراءة معرّف العنصر المطلوب. يرجى العودة والمحاولة من القائمة.'
            : 'The requested identifier is not valid. Please return to the list and try again.',
          showLoginCta: false,
          isRateLimited: false,
          fieldErrors: translatedFieldErrors,
        };
      }
      const validationTitle = isAr
        ? 'يرجى مراجعة البيانات المدخلة'
        : 'Please review the entered fields';
      const validationDetail =
        translatedFieldErrors.length > 0
          ? isAr
            ? 'تعذّر حفظ البيانات بسبب الحقول التالية:'
            : 'Please correct the following fields:'
          : sanitizeUserMessage(
              error.detail,
              isAr
                ? 'بعض البيانات المدخلة غير صحيحة. يرجى مراجعتها والمحاولة مرة أخرى.'
                : 'Some submitted values are invalid. Please review and try again.',
            );
      return {
        title: sanitizeUserMessage(error.title, validationTitle),
        detail: validationDetail,
        showLoginCta: false,
        isRateLimited: false,
        fieldErrors: translatedFieldErrors,
      };
    }

    if (error.status === 409) {
      return {
        title: sanitizeUserMessage(error.title, isAr ? 'تعارض في البيانات' : 'Conflict'),
        detail: sanitizeUserMessage(
          error.detail,
          isAr ? 'هذه البيانات مسجّلة بالفعل.' : 'This record already exists.',
        ),
        showLoginCta: false,
        isRateLimited: false,
        fieldErrors: [],
      };
    }

    return {
      title: sanitizeUserMessage(error.title, genericTitle),
      detail: sanitizeUserMessage(error.detail, genericDetail),
      showLoginCta: false,
      isRateLimited: false,
      fieldErrors: translatedFieldErrors,
    };
  }

  const rawMsg = error instanceof Error ? error.message : String(error);
  return {
    title: genericTitle,
    detail: sanitizeUserMessage(rawMsg, genericDetail),
    showLoginCta: false,
    isRateLimited: false,
    fieldErrors: [],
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
