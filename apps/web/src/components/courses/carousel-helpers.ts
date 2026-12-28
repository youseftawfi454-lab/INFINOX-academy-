import type { FeaturedCourseItem } from '@/lib/api/types';

export type TradingPlatformBadge = 'MT4' | 'MT5' | 'IX App' | 'IX Social';

export const TRADING_PLATFORM_OPTIONS: readonly TradingPlatformBadge[] = [
  'MT4',
  'MT5',
  'IX App',
  'IX Social',
];

export interface CourseShowcaseMeta {
  levelCode: '01' | '02' | '03' | '04';
  levelLabelAr: string;
  levelLabelEn: string;
  trackLabelAr: string;
  trackLabelEn: string;
  platforms: TradingPlatformBadge[];
}

const LEVEL_MAP: Record<
  '01' | '02' | '03' | '04',
  {
    levelLabelAr: string;
    levelLabelEn: string;
    trackLabelAr: string;
    trackLabelEn: string;
    platforms: TradingPlatformBadge[];
  }
> = {
  '01': {
    levelLabelAr: 'مبتدئ',
    levelLabelEn: 'Beginner',
    trackLabelAr: 'أساسيات السوق',
    trackLabelEn: 'Market Basics',
    platforms: ['MT4', 'MT5', 'IX App'],
  },
  '02': {
    levelLabelAr: 'متوسط',
    levelLabelEn: 'Intermediate',
    trackLabelAr: 'فئات الأصول',
    trackLabelEn: 'Asset Classes',
    platforms: ['MT4', 'MT5', 'IX Social'],
  },
  '03': {
    levelLabelAr: 'متقدم',
    levelLabelEn: 'Advanced',
    trackLabelAr: 'استراتيجيات التداول',
    trackLabelEn: 'Trading Strategies',
    platforms: ['MT5', 'IX App', 'IX Social'],
  },
  '04': {
    levelLabelAr: 'احترافي',
    levelLabelEn: 'Professional',
    trackLabelAr: 'إدارة المخاطر',
    trackLabelEn: 'Risk Management',
    platforms: ['MT5', 'IX App', 'IX Social', 'MT4'],
  },
};

export function resolveLevelTrackMetaByCode(levelCode?: string | null): CourseShowcaseMeta {
  const safeCode = (
    levelCode && ['01', '02', '03', '04'].includes(levelCode) ? levelCode : '01'
  ) as '01' | '02' | '03' | '04';

  const base = LEVEL_MAP[safeCode];
  return {
    levelCode: safeCode,
    levelLabelAr: base.levelLabelAr,
    levelLabelEn: base.levelLabelEn,
    trackLabelAr: base.trackLabelAr,
    trackLabelEn: base.trackLabelEn,
    platforms: base.platforms,
  };
}

export function resolveCourseShowcaseMeta(course: FeaturedCourseItem): CourseShowcaseMeta {
  return resolveLevelTrackMetaByCode(course.levelCode);
}

export function filterCatalogCoursesByTrackAndPlatform<
  T extends { level?: { code?: string | null } | null },
>(
  courses: readonly T[],
  filters: {
    levelCode?: string;
    platform?: '' | TradingPlatformBadge;
  },
): T[] {
  const activeLevel = (filters.levelCode ?? '').trim();
  const activePlatform = filters.platform ?? '';

  return courses.filter((course) => {
    const code = course.level?.code ?? '01';
    if (activeLevel && code !== activeLevel) {
      return false;
    }
    if (activePlatform) {
      const meta = resolveLevelTrackMetaByCode(code);
      if (!meta.platforms.includes(activePlatform)) {
        return false;
      }
    }
    return true;
  });
}

export function clampSlideIndex(index: number, totalSlides: number): number {
  if (totalSlides <= 0) return 0;
  return ((index % totalSlides) + totalSlides) % totalSlides;
}

export function resolveSwipeDeltaDirection(
  deltaPx: number,
  dir: 'rtl' | 'ltr',
  thresholdPx = 42,
): -1 | 0 | 1 {
  if (Math.abs(deltaPx) < thresholdPx) return 0;
  const draggedRight = deltaPx > 0;
  if (dir === 'rtl') {
    return draggedRight ? 1 : -1;
  }
  return draggedRight ? -1 : 1;
}

export function clampBoundedIndex(index: number, totalSlides: number): number {
  if (totalSlides <= 0) return 0;
  return Math.max(0, Math.min(totalSlides - 1, index));
}

export function applyEdgeRubberBand(
  rawDeltaPx: number,
  activeIndex: number,
  totalSlides: number,
  dir: 'rtl' | 'ltr',
  resistance = 0.28,
  maxOverscrollPx = 110,
): number {
  if (totalSlides <= 1 || rawDeltaPx === 0) {
    return Math.max(-maxOverscrollPx, Math.min(maxOverscrollPx, rawDeltaPx * resistance));
  }

  // Forward drag moves toward higher slide index:
  // In LTR, dragging left (delta < 0) advances; in RTL, dragging right (delta > 0) advances.
  const tryingNext = dir === 'rtl' ? rawDeltaPx > 0 : rawDeltaPx < 0;
  const tryingPrev = !tryingNext;
  const atFirst = activeIndex <= 0;
  const atLast = activeIndex >= totalSlides - 1;

  if ((atFirst && tryingPrev) || (atLast && tryingNext)) {
    const sign = rawDeltaPx >= 0 ? 1 : -1;
    const abs = Math.abs(rawDeltaPx);
    const damped = (abs * resistance) / (1 + abs / 360);
    return sign * Math.min(maxOverscrollPx, damped);
  }

  return rawDeltaPx;
}

export function resolveVelocitySnapStep(
  deltaPx: number,
  velocityPxPerMs: number,
  slideWidthPx: number,
  dir: 'rtl' | 'ltr',
): -1 | 0 | 1 {
  const absDelta = Math.abs(deltaPx);
  const absVel = Math.abs(velocityPxPerMs);
  const distanceThreshold = Math.max(48, slideWidthPx * 0.2);
  const isFlick = absVel >= 0.35 && absDelta >= 12;
  const isSameDirection = deltaPx === 0 || velocityPxPerMs === 0 || deltaPx * velocityPxPerMs > 0;

  let shouldAdvance = false;
  let movedRight = deltaPx > 0;

  if (isFlick && isSameDirection) {
    shouldAdvance = true;
    movedRight = velocityPxPerMs > 0;
  } else if (absDelta >= distanceThreshold) {
    shouldAdvance = true;
    movedRight = deltaPx > 0;
  }

  if (!shouldAdvance) return 0;
  if (dir === 'rtl') {
    return movedRight ? 1 : -1;
  }
  return movedRight ? -1 : 1;
}

export interface CardDepthStyle {
  scale: number;
  opacity: number;
  rotateYDeg: number;
  isCenterFocus: boolean;
}

export function computeCardDepthStyle(
  index: number,
  activeIndex: number,
  dragOffsetPx: number,
  slideStridePx: number,
  dir: 'rtl' | 'ltr',
): CardDepthStyle {
  const safeStride = slideStridePx > 0 ? slideStridePx : 1;
  const dragProgress = dir === 'rtl' ? dragOffsetPx / safeStride : -dragOffsetPx / safeStride;
  const signedDistance = index - (activeIndex + dragProgress);
  const absDist = Math.abs(signedDistance);
  const clampedDist = Math.min(absDist, 1);

  const scale = Number((1 - clampedDist * 0.07).toFixed(4));
  const opacity = Number((1 - clampedDist * 0.45).toFixed(4));

  const dirSign = dir === 'rtl' ? 1 : -1;
  const rawAngle = Math.max(-1, Math.min(1, signedDistance)) * 5 * dirSign;
  const rotateYDeg = Object.is(rawAngle, -0) ? 0 : Number(rawAngle.toFixed(2));

  return {
    scale,
    opacity,
    rotateYDeg,
    isCenterFocus: absDist < 0.35,
  };
}

export function isCleanTap(totalDistancePx: number, maxTapDistancePx = 9): boolean {
  return Math.abs(totalDistancePx) < maxTapDistancePx;
}
