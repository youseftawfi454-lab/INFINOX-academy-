import { NextRequest, NextResponse } from 'next/server';
import { FALLBACK_CATALOG_COURSES } from '@/lib/api/fallback-data';
import { normalizeApiBaseUrl } from '@/lib/api/http-client';
import type { CourseListItem, PaginatedResponse } from '@/lib/api/types';

const serverPublicBase = [process.env.NEXT_PUBLIC_API_BASE_URL, process.env.NEXT_PUBLIC_API_URL].find(
  (value) => typeof value === 'string' && /^https?:\/\//i.test(value.trim()),
);

const API_BASE_URL = normalizeApiBaseUrl(
  process.env.API_URL || process.env.API_INTERNAL_URL || serverPublicBase,
  false,
);

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const page = Math.max(1, Number(sp.get('page') ?? '1') || 1);
  const limit = Math.min(48, Math.max(1, Number(sp.get('limit') ?? '9') || 9));
  const search = (sp.get('search') ?? '').trim();
  const levelCode = (sp.get('levelCode') ?? '').trim();
  const requiredTier = (sp.get('requiredTier') ?? '').trim();

  const backendQuery = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (search) backendQuery.set('search', search);
  if (levelCode) backendQuery.set('levelCode', levelCode);
  if (requiredTier) backendQuery.set('requiredTier', requiredTier);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 900);
  try {
    const res = await fetch(`${API_BASE_URL}/courses?${backendQuery.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as PaginatedResponse<CourseListItem>;
      if (data && Array.isArray(data.items)) {
        return NextResponse.json({ source: 'live-api', ...data });
      }
    }
  } catch {
    // Fallback cleanly when NestJS backend is stopped
  } finally {
    clearTimeout(timer);
  }

  const normalizedSearch = search.toLowerCase();
  const filtered = FALLBACK_CATALOG_COURSES.filter((course) => {
    if (levelCode && course.level.code !== levelCode) return false;
    if (requiredTier && course.requiredTier !== requiredTier) return false;
    if (normalizedSearch) {
      const hay = `${course.titleAr} ${course.titleEn} ${course.summaryAr} ${course.summaryEn}`.toLowerCase();
      if (!hay.includes(normalizedSearch)) return false;
    }
    return true;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * limit;
  const items = filtered.slice(offset, offset + limit);

  return NextResponse.json({
    source: 'preview-fallback',
    items,
    meta: {
      total,
      page: safePage,
      limit,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPreviousPage: safePage > 1,
    },
  });
}
