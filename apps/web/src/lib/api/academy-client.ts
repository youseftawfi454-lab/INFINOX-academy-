import {
  FALLBACK_CATALOG_BOOKS,
  FALLBACK_CATALOG_COURSES,
  FALLBACK_LIVE_SESSIONS,
  OFFICIAL_FALLBACK_HOMEPAGE,
} from './fallback-data';
import type {
  BookListItem,
  CourseDetail,
  CourseListItem,
  FeaturedBookItem,
  FeaturedCourseItem,
  HomepagePayload,
  LiveSessionItem,
  PaginatedResponse,
  RegulatoryLicenseItem,
  UpcomingLiveSessionItem,
} from './types';

import { normalizeApiBaseUrl } from './http-client';

const serverPublicBase = [process.env.NEXT_PUBLIC_API_BASE_URL, process.env.NEXT_PUBLIC_API_URL].find(
  (value) => typeof value === 'string' && /^https?:\/\//i.test(value.trim()),
);

const API_BASE_URL = normalizeApiBaseUrl(
  process.env.API_URL || process.env.API_INTERNAL_URL || serverPublicBase,
  false,
);

const API_COOLDOWN_MS = 45_000;
const apiCircuitState = globalThis as typeof globalThis & {
  __infinoxApiUnavailableUntil?: number;
};

export async function safeGetJson<T>(path: string, timeoutMs = 900): Promise<T | null> {
  if (Date.now() < (apiCircuitState.__infinoxApiUnavailableUntil ?? 0)) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      next: { revalidate: 120 },
    });
    apiCircuitState.__infinoxApiUnavailableUntil = 0;
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    apiCircuitState.__infinoxApiUnavailableUntil = Date.now() + API_COOLDOWN_MS;
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

interface RawLicenseResponse {
  id: string;
  jurisdictionAr: string;
  jurisdictionEn: string;
  entityName: string;
  licenseNumber: string;
  regulatorName?: string;
  address?: string;
}

interface RawCourseListResponse {
  items?: Array<{
    id: string;
    slug: string;
    titleAr: string;
    titleEn: string;
    summaryAr?: string;
    summaryEn?: string;
    level?: { code?: string };
    _count?: { modules?: number };
    estimatedMinutes?: number;
    requiredTier?: string;
  }>;
}

interface RawBookListResponse {
  items?: Array<{
    id: string;
    slug: string;
    titleAr: string;
    titleEn: string;
    authorName: string;
    pageCount?: number | null;
    category?: string;
  }>;
}

interface RawLiveSession {
  id: string;
  titleAr: string;
  titleEn: string;
  startAt: string;
  capacity: number;
  bookedCount: number;
  instructor?: { user?: { fullName?: string } };
}

export async function fetchHomepageData(): Promise<HomepagePayload> {
  const [licensesRaw, coursesRaw, booksRaw, liveRaw] = await Promise.all([
    safeGetJson<RawLicenseResponse[]>('/regulatory-licenses'),
    safeGetJson<RawCourseListResponse>('/courses?limit=6'),
    safeGetJson<RawBookListResponse>('/books?limit=2'),
    safeGetJson<RawLiveSession[]>('/live-sessions'),
  ]);

  const anyLiveData = Boolean(
    licensesRaw?.length || coursesRaw?.items?.length || booksRaw?.items?.length || liveRaw?.length,
  );

  if (!anyLiveData) {
    return OFFICIAL_FALLBACK_HOMEPAGE;
  }

  const licenses: RegulatoryLicenseItem[] =
    licensesRaw && licensesRaw.length > 0
      ? licensesRaw.slice(0, 4).map((item) => ({
          id: item.id,
          jurisdictionAr: item.jurisdictionAr,
          jurisdictionEn: item.jurisdictionEn,
          entityName: item.entityName,
          regulatorLabelAr: item.regulatorName ? `ترخيص ${item.regulatorName} رقم` : 'رقم الترخيص',
          regulatorLabelEn: item.regulatorName ? `${item.regulatorName} License No.` : 'License No.',
          licenseCode: item.licenseNumber,
          address: item.address ?? '',
          isPrimaryTimeline: true,
        }))
      : OFFICIAL_FALLBACK_HOMEPAGE.licenses;

  const courses: FeaturedCourseItem[] =
    coursesRaw?.items && coursesRaw.items.length > 0
      ? coursesRaw.items.slice(0, 6).map((c, idx) => ({
          id: c.id,
          slug: c.slug,
          levelCode: (['01', '02', '03', '04'].includes(c.level?.code ?? '')
            ? c.level?.code
            : `0${Math.min(4, idx + 1)}`) as '01' | '02' | '03' | '04',
          titleAr: c.titleAr,
          titleEn: c.titleEn,
          summaryAr: c.summaryAr ?? '',
          summaryEn: c.summaryEn ?? '',
          lessonsCount: Math.max(4, (c._count?.modules ?? 2) * 4),
          durationHours: Math.max(1, Math.round((c.estimatedMinutes ?? 240) / 60)),
          requiredTierLabelAr: c.requiredTier ?? 'الأكاديمية',
          requiredTierLabelEn: c.requiredTier ?? 'Academy',
        }))
      : OFFICIAL_FALLBACK_HOMEPAGE.courses;

  const books: FeaturedBookItem[] =
    booksRaw?.items && booksRaw.items.length > 0
      ? booksRaw.items.slice(0, 2).map((b) => ({
          id: b.id,
          slug: b.slug,
          titleAr: b.titleAr,
          titleEn: b.titleEn,
          authorName: b.authorName,
          pageCount: b.pageCount ?? 64,
          categoryAr: b.category ?? 'مرجع تعليمي',
          categoryEn: b.category ?? 'Reference',
        }))
      : OFFICIAL_FALLBACK_HOMEPAGE.books;

  const liveSessions: UpcomingLiveSessionItem[] =
    liveRaw && liveRaw.length > 0
      ? liveRaw.slice(0, 2).map((s) => ({
          id: s.id,
          titleAr: s.titleAr,
          titleEn: s.titleEn,
          instructorName: s.instructor?.user?.fullName ?? 'INFINOX Faculty',
          startAtIso: s.startAt,
          capacity: s.capacity,
          bookedCount: s.bookedCount,
        }))
      : OFFICIAL_FALLBACK_HOMEPAGE.liveSessions;

  return {
    source: 'live-api',
    stats: {
      ...OFFICIAL_FALLBACK_HOMEPAGE.stats,
      coursesCount: Math.max(OFFICIAL_FALLBACK_HOMEPAGE.stats.coursesCount, courses.length),
    },
    licenses,
    courses,
    books,
    liveSessions,
  };
}

export async function fetchPublicCourses(): Promise<{
  source: 'live-api' | 'preview-fallback';
  data: PaginatedResponse<CourseListItem>;
}> {
  const live = await safeGetJson<PaginatedResponse<CourseListItem>>('/courses?page=1&limit=24');
  if (live && Array.isArray(live.items)) {
    return { source: 'live-api', data: live };
  }
  return {
    source: 'preview-fallback',
    data: {
      items: FALLBACK_CATALOG_COURSES,
      meta: {
        total: FALLBACK_CATALOG_COURSES.length,
        page: 1,
        limit: 24,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    },
  };
}

export async function fetchPublicBooks(): Promise<{
  source: 'live-api' | 'preview-fallback';
  data: PaginatedResponse<BookListItem>;
}> {
  const live = await safeGetJson<PaginatedResponse<BookListItem>>('/books?page=1&limit=24');
  if (live && Array.isArray(live.items)) {
    return { source: 'live-api', data: live };
  }
  return {
    source: 'preview-fallback',
    data: {
      items: FALLBACK_CATALOG_BOOKS,
      meta: {
        total: FALLBACK_CATALOG_BOOKS.length,
        page: 1,
        limit: 24,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    },
  };
}

export async function fetchPublicLiveSessions(): Promise<{
  source: 'live-api' | 'preview-fallback';
  items: LiveSessionItem[];
}> {
  const live = await safeGetJson<LiveSessionItem[]>('/live-sessions');
  if (Array.isArray(live)) {
    return { source: 'live-api', items: live };
  }
  return {
    source: 'preview-fallback',
    items: FALLBACK_LIVE_SESSIONS,
  };
}

export async function fetchPublicCourseDetail(
  slug: string,
): Promise<{
  source: 'live-api' | 'preview-fallback';
  detail: CourseDetail | null;
}> {
  const safeSlug = slug.trim();
  if (!safeSlug) {
    return { source: 'preview-fallback', detail: null };
  }

  const live = await safeGetJson<CourseDetail>(`/courses/${encodeURIComponent(safeSlug)}`);
  if (live && live.id) {
    return { source: 'live-api', detail: live };
  }

  const match = FALLBACK_CATALOG_COURSES.find((c) => c.slug === safeSlug);
  if (!match) {
    return { source: 'preview-fallback', detail: null };
  }

  return {
    source: 'preview-fallback',
    detail: {
      id: match.id,
      slug: match.slug,
      titleAr: match.titleAr,
      titleEn: match.titleEn,
      summaryAr: match.summaryAr,
      summaryEn: match.summaryEn,
      descriptionAr: `${match.summaryAr} يشمل هذا البرنامج دروسًا تطبيقية مشفّرة، قراءات مرجعية، ونقاط تحقق لإدارة المخاطر وفق معايير أكاديمية INFINOX.`,
      descriptionEn: `${match.summaryEn} This structured program includes encrypted applied lessons, reference notes, and risk management checkpoints.`,
      requiredTier: match.requiredTier,
      isExclusive: match.isExclusive,
      estimatedMinutes: match.estimatedMinutes,
      isEnrolled: false,
      progressPercent: 0,
      level: {
        id: `level-${match.level.code}`,
        code: match.level.code,
        titleAr: match.level.titleAr,
        titleEn: match.level.titleEn,
        sortOrder: match.level.sortOrder,
      },
      instructor: {
        id: match.instructor.id,
        specialtyAr: match.instructor.specialtyAr,
        specialtyEn: match.instructor.specialtyEn,
        user: match.instructor.user,
      },
      modules: [
        {
          id: `${match.id}-mod-1`,
          sortOrder: 1,
          titleAr: 'الوحدة 01: الإطار التأسيسي وإدارة المخاطر',
          titleEn: 'Module 01: Core Mechanics & Risk Rules',
          lessons: [
            {
              id: `${match.id}-lesson-1`,
              sortOrder: 1,
              titleAr: 'مقدمة البرنامج وخطة التطبيق العملي',
              titleEn: 'Program Overview & Execution Plan',
              lessonType: 'ARTICLE',
              durationSeconds: 720,
              isPreview: true,
              hasProtectedVideo: false,
              contentAr: `## ${match.titleAr}\n\n${match.summaryAr}\n\n- فهم قواعد إدارة رأس المال وحجم العقد الآمن.\n- ربط التحليل الفني بهيكل السيولة وتوقيت التنفيذ.\n- يتطلب تشغيل البث الفيديو المشفّر تسجيل الدخول بحساب الطالب والتحقق من صلاحية الجلسة عبر الخادم.`,
              contentEn: `## ${match.titleEn}\n\n${match.summaryEn}\n\n- Understand capital protection limits and position sizing.\n- Connect market structure analysis with disciplined execution timing.\n- Encrypted HLS video lessons require signing in with a verified student account.`,
              completed: false,
            },
            {
              id: `${match.id}-lesson-2`,
              sortOrder: 2,
              titleAr: 'الدرس التطبيقي المشفّر (يتطلب تسجيل الدخول)',
              titleEn: 'Encrypted Applied Session (Sign-in Required)',
              lessonType: 'ENCRYPTED_VIDEO',
              durationSeconds: 1800,
              isPreview: false,
              hasProtectedVideo: true,
              completed: false,
            },
          ],
        },
      ],
    },
  };
}
