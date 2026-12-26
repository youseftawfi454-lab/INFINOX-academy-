'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Layers,
  MonitorSmartphone,
  Sparkles,
} from 'lucide-react';
import type { FeaturedCourseItem } from '@/lib/api/types';
import { OFFICIAL_FALLBACK_HOMEPAGE } from '@/lib/api/fallback-data';
import { useLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import {
  applyEdgeRubberBand,
  clampBoundedIndex,
  computeCardDepthStyle,
  isCleanTap,
  resolveCourseShowcaseMeta,
  resolveVelocitySnapStep,
} from './carousel-helpers';

const AXIS_LOCK_THRESHOLD_PX = 6;
const TAP_GUARD_THRESHOLD_PX = 9;
const SNAP_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

interface DragGestureState {
  pointerId: number | null;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  velocityX: number;
  rawDeltaX: number;
  maxDistance: number;
  axisLocked: 'none' | 'x' | 'y';
  active: boolean;
}

const INITIAL_DRAG_STATE: DragGestureState = {
  pointerId: null,
  startX: 0,
  startY: 0,
  lastX: 0,
  lastTime: 0,
  velocityX: 0,
  rawDeltaX: 0,
  maxDistance: 0,
  axisLocked: 'none',
  active: false,
};

export function CourseShowcaseCarousel({
  courses,
}: {
  courses: FeaturedCourseItem[];
}) {
  const { locale, messages, dir } = useLocale();
  const { isDark } = useTheme();
  const isRtl = dir === 'rtl';

  const slides = useMemo(
    () => (courses.length > 0 ? courses : OFFICIAL_FALLBACK_HOMEPAGE.courses),
    [courses],
  );

  const sectionRef = useRef<HTMLElement | null>(null);
  const firstSlideRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragGestureState>({ ...INITIAL_DRAG_STATE });
  const suppressNextClickRef = useRef(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [slideStridePx, setSlideStridePx] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isRevealed, setIsRevealed] = useState(true);
  const [sheenCycle, setSheenCycle] = useState(0);

  useEffect(() => {
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setPrefersReducedMotion(mqMotion.matches);
    syncMotion();
    mqMotion.addEventListener('change', syncMotion);
    return () => mqMotion.removeEventListener('change', syncMotion);
  }, []);

  useEffect(() => {
    const node = firstSlideRef.current;
    if (!node) return;

    const measure = () => {
      const nextWidth = Math.round(node.getBoundingClientRect().width);
      if (nextWidth > 0) {
        setSlideStridePx(nextWidth);
      }
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [slides.length]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const alreadyVisible = rect.top < window.innerHeight * 0.92 && rect.bottom > 0;
    if (alreadyVisible) {
      setIsRevealed(true);
      return;
    }

    setIsRevealed(false);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const safeActiveIndex = clampBoundedIndex(activeIndex, slides.length);

  const goTo = useCallback(
    (nextIndex: number) => {
      setActiveIndex((prev) => {
        const clamped = clampBoundedIndex(nextIndex, slides.length);
        if (clamped !== prev) {
          setSheenCycle((c) => c + 1);
        }
        return clamped;
      });
    },
    [slides.length],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    suppressNextClickRef.current = false;
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: e.timeStamp,
      velocityX: 0,
      rawDeltaX: 0,
      maxDistance: 0,
      axisLocked: 'none',
      active: true,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    state.maxDistance = Math.max(state.maxDistance, Math.hypot(dx, dy));

    if (state.axisLocked === 'none') {
      if (Math.abs(dx) < AXIS_LOCK_THRESHOLD_PX && Math.abs(dy) < AXIS_LOCK_THRESHOLD_PX) {
        return;
      }
      if (Math.abs(dy) > Math.abs(dx)) {
        state.axisLocked = 'y';
        state.active = false;
        return;
      }
      state.axisLocked = 'x';
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore environments without pointer capture support
      }
    }

    if (state.axisLocked !== 'x') return;

    const now = e.timeStamp;
    const dt = Math.max(1, now - state.lastTime);
    const instantVel = (e.clientX - state.lastX) / dt;
    state.velocityX = state.velocityX * 0.35 + instantVel * 0.65;
    state.lastX = e.clientX;
    state.lastTime = now;
    state.rawDeltaX = dx;

    const rubberOffset = applyEdgeRubberBand(dx, safeActiveIndex, slides.length, dir);
    setDragOffsetPx(rubberOffset);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (state.pointerId !== e.pointerId) return;

    const wasHorizontalDrag = state.axisLocked === 'x';
    const movedDistance = state.maxDistance;
    const rawDelta = state.rawDeltaX;
    const velocityX = state.velocityX;

    if (wasHorizontalDrag) {
      suppressNextClickRef.current = !isCleanTap(movedDistance, TAP_GUARD_THRESHOLD_PX);
      const stride = slideStridePx > 0 ? slideStridePx : Math.max(240, e.currentTarget.clientWidth * 0.8);
      const step = resolveVelocitySnapStep(rawDelta, velocityX, stride, dir);
      if (step !== 0) {
        goTo(safeActiveIndex + step);
      }
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors on cancelled synthetic pointers
      }
    }

    dragRef.current = { ...INITIAL_DRAG_STATE };
    setIsDragging(false);
    setDragOffsetPx(0);
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextClickRef.current = false;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goTo(isRtl ? safeActiveIndex + 1 : safeActiveIndex - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goTo(isRtl ? safeActiveIndex - 1 : safeActiveIndex + 1);
    }
  };

  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
  const activeCourse = slides[safeActiveIndex];
  const activeTitle = activeCourse
    ? locale === 'ar'
      ? activeCourse.titleAr
      : activeCourse.titleEn
    : '';
  const progressRatio = slides.length > 0 ? (safeActiveIndex + 1) / slides.length : 1;

  const baseTranslatePx =
    slideStridePx > 0 ? (isRtl ? safeActiveIndex * slideStridePx : -(safeActiveIndex * slideStridePx)) : 0;
  const trackTransform =
    slideStridePx > 0
      ? `translate3d(${baseTranslatePx + dragOffsetPx}px, 0, 0)`
      : `translate3d(${dragOffsetPx}px, 0, 0)`;

  const revealMotionClass = prefersReducedMotion
    ? 'opacity-100 translate-y-0'
    : isRevealed
      ? 'opacity-100 translate-y-0'
      : 'opacity-0 translate-y-4';

  return (
    <section
      ref={sectionRef}
      id="featured-courses"
      aria-roledescription="carousel"
      aria-label={messages.carousel.sectionTitle}
      className={`relative overflow-x-clip border-y py-14 sm:py-16 lg:py-20 ${
        isDark
          ? 'border-line-dark bg-[#050505] text-white'
          : 'border-portal-border bg-portal-bg text-portal-ink'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-1/4 h-72 w-72 rounded-full opacity-20 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(255,106,0,0.42) 0%, rgba(196,72,0,0.12) 55%, transparent 75%)',
        }}
      />

      <div className="relative mx-auto max-w-academy px-4 sm:px-6 lg:px-8">
        <div
          className={`max-w-2xl space-y-2 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${revealMotionClass}`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-copper-amber">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{messages.carousel.kicker}</span>
          </span>
          <h2 className="text-3xl font-bold leading-tight sm:text-4xl">
            {messages.carousel.sectionTitle}
          </h2>
          <p
            className={`text-sm leading-relaxed sm:text-base ${
              isDark ? 'text-ink-secondary' : 'text-portal-secondary'
            }`}
          >
            {messages.carousel.sectionSubtitle}
          </p>
        </div>

        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {`${activeTitle} (${safeActiveIndex + 1} / ${slides.length})`}
        </span>

        <div
          role="region"
          tabIndex={0}
          aria-label={messages.carousel.trackAria}
          onKeyDown={handleKeyDown}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onClickCapture={handleClickCapture}
          data-testid="courses-carousel-viewport"
          data-active-index={safeActiveIndex}
          className={`mt-6 select-none overflow-hidden rounded-card focus-visible:outline-2 focus-visible:outline-gold-cta sm:mt-7 ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          } transition-all duration-500 delay-75 ease-[cubic-bezier(0.22,1,0.36,1)] ${revealMotionClass}`}
          style={{
            touchAction: 'pan-y',
            perspective: '1200px',
          }}
        >
          <div
            className="flex will-change-transform"
            style={{
              transform: trackTransform,
              transitionProperty: 'transform',
              transitionDuration: isDragging || prefersReducedMotion ? '0ms' : '500ms',
              transitionTimingFunction: SNAP_EASING,
              transformStyle: 'preserve-3d',
            }}
          >
            {slides.map((course, idx) => {
              const meta = resolveCourseShowcaseMeta(course);
              const isCurrent = idx === safeActiveIndex;
              const effectiveStride = slideStridePx > 0 ? slideStridePx : 420;
              const depth = computeCardDepthStyle(
                idx,
                safeActiveIndex,
                dragOffsetPx,
                effectiveStride,
                dir,
              );

              const cardScale = prefersReducedMotion ? 1 : depth.scale;
              const cardRotateY = prefersReducedMotion ? 0 : depth.rotateYDeg;
              const cardOpacity = depth.opacity;
              const isFocused = depth.isCenterFocus;

              const title = locale === 'ar' ? course.titleAr : course.titleEn;
              const summary = locale === 'ar' ? course.summaryAr : course.summaryEn;
              const levelLabel = locale === 'ar' ? meta.levelLabelAr : meta.levelLabelEn;
              const trackLabel = locale === 'ar' ? meta.trackLabelAr : meta.trackLabelEn;
              const tierLabel =
                locale === 'ar' ? course.requiredTierLabelAr : course.requiredTierLabelEn;

              const microBase = prefersReducedMotion
                ? ''
                : isCurrent
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-75 translate-y-1.5';

              return (
                <div
                  key={course.id}
                  ref={idx === 0 ? firstSlideRef : undefined}
                  aria-hidden={!isCurrent}
                  className="w-[88%] shrink-0 pe-3.5 sm:w-[82%] sm:pe-5 lg:w-[76%] lg:pe-6"
                >
                  <article
                    data-testid={`carousel-slide-${idx}`}
                    className={`carousel-card-interactive group relative flex h-full flex-col justify-between overflow-hidden rounded-card border p-6 sm:p-8 lg:p-9 ${
                      isDark
                        ? isFocused
                          ? 'border-gold-cta/55 bg-[linear-gradient(135deg,#18110c_0%,#0d0d0d_52%,#090909_100%)] text-white shadow-[0_24px_60px_rgba(0,0,0,0.68),0_0_28px_rgba(245,196,0,0.14)]'
                          : 'border-line-dark bg-[linear-gradient(135deg,#15100b_0%,#0b0b0b_52%,#080808_100%)] text-white shadow-[0_14px_34px_rgba(0,0,0,0.45)]'
                        : isFocused
                          ? 'border-gold-cta/80 bg-[linear-gradient(135deg,#ffffff_0%,#faf7f3_60%,#f3eee7_100%)] text-portal-ink shadow-[0_20px_48px_rgba(17,17,17,0.12),0_0_22px_rgba(245,196,0,0.16)]'
                          : 'border-portal-border bg-[linear-gradient(135deg,#fcfbfa_0%,#f7f4ef_60%,#f1ece5_100%)] text-portal-ink shadow-[0_10px_24px_rgba(17,17,17,0.06)]'
                    }`}
                    style={{
                      transform: `perspective(1200px) rotateY(${cardRotateY}deg) scale(${cardScale})`,
                      opacity: cardOpacity,
                      transformOrigin: 'center center',
                      willChange: 'transform, opacity',
                      transitionProperty: 'transform, opacity, border-color, box-shadow',
                      transitionDuration: isDragging || prefersReducedMotion ? '0ms' : '500ms',
                      transitionTimingFunction: SNAP_EASING,
                    }}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-copper-deep via-copper-glow to-gold-cta"
                      style={{ opacity: isFocused ? 0.95 : 0.45 }}
                    />

                    <div
                      key={isCurrent ? `sheen-${idx}-${sheenCycle}` : `sheen-idle-${idx}`}
                      aria-hidden="true"
                      className={`pointer-events-none absolute -inset-y-8 left-0 w-1/2 ${
                        isRtl ? 'carousel-sheen-rtl' : 'carousel-sheen-ltr'
                      } ${isCurrent && !prefersReducedMotion ? 'carousel-sheen-active' : ''}`}
                      style={{
                        background: isDark
                          ? 'linear-gradient(105deg, transparent 0%, rgba(255, 244, 208, 0.08) 42%, rgba(245, 196, 0, 0.14) 52%, transparent 100%)'
                          : 'linear-gradient(105deg, transparent 0%, rgba(255, 255, 255, 0.45) 42%, rgba(245, 196, 0, 0.18) 52%, transparent 100%)',
                      }}
                    />

                    <div className="relative z-10 space-y-5">
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2.5 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${microBase}`}
                        style={{ transitionDelay: prefersReducedMotion ? '0ms' : '50ms' }}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            data-badge="level"
                            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-bold ${
                              isDark
                                ? 'border-copper-glow/55 bg-copper-deep/35 text-copper-amber'
                                : 'border-copper-core/40 bg-orange-50 text-copper-core'
                            }`}
                          >
                            <span dir="ltr" className="ltr-code font-mono">
                              {course.levelCode}
                            </span>
                            <span>{levelLabel}</span>
                          </span>

                          <span
                            data-badge="track"
                            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-semibold ${
                              isDark
                                ? 'border-gold-cta/45 bg-gold-cta/10 text-gold-cta'
                                : 'border-amber-500/40 bg-amber-50 text-amber-900'
                            }`}
                          >
                            <span>{trackLabel}</span>
                          </span>
                        </div>

                        <span
                          className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${
                            isDark
                              ? 'border-line-dark bg-black/60 text-ink-secondary'
                              : 'border-portal-border bg-white text-portal-secondary'
                          }`}
                        >
                          {tierLabel}
                        </span>
                      </div>

                      <div
                        className={`space-y-2.5 transition-all duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${microBase}`}
                        style={{ transitionDelay: prefersReducedMotion ? '0ms' : '110ms' }}
                      >
                        <h3 className="text-2xl font-bold leading-snug transition-colors group-hover:text-gold-cta sm:text-3xl">
                          {title}
                        </h3>
                        <p
                          className={`line-clamp-2 max-w-2xl text-sm leading-7 sm:text-base ${
                            isDark ? 'text-ink-secondary' : 'text-portal-secondary'
                          }`}
                        >
                          {summary}
                        </p>
                      </div>

                      <div
                        className={`flex flex-wrap items-center gap-2 pt-1 transition-all duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${microBase}`}
                        style={{ transitionDelay: prefersReducedMotion ? '0ms' : '170ms' }}
                      >
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium ${
                            isDark ? 'text-ink-muted' : 'text-portal-muted'
                          }`}
                        >
                          <MonitorSmartphone className="h-3.5 w-3.5 text-copper-amber" aria-hidden="true" />
                          <span>{messages.carousel.platformsLabel}:</span>
                        </span>
                        {meta.platforms.map((platform) => (
                          <span
                            key={platform}
                            dir="ltr"
                            className={`ltr-code rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                              isDark
                                ? 'border-line-dark bg-black/70 text-white/90'
                                : 'border-portal-border bg-white text-portal-ink'
                            }`}
                          >
                            {platform}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div
                      className={`relative z-10 mt-7 flex flex-col gap-4 border-t pt-5 sm:flex-row sm:items-center sm:justify-between transition-all duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${microBase} ${
                        isDark ? 'border-line-dark' : 'border-portal-border'
                      }`}
                      style={{ transitionDelay: prefersReducedMotion ? '0ms' : '220ms' }}
                    >
                      <div
                        className={`flex flex-wrap items-center gap-5 text-xs font-medium ${
                          isDark ? 'text-ink-secondary' : 'text-portal-secondary'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Layers className="h-4 w-4 text-copper-amber" aria-hidden="true" />
                          <span dir="ltr" className="ltr-code font-mono font-bold">
                            {course.lessonsCount}
                          </span>
                          <span>{messages.content.lessonsLabel}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-4 w-4 text-copper-amber" aria-hidden="true" />
                          <span dir="ltr" className="ltr-code font-mono font-bold">
                            {course.durationHours}h
                          </span>
                          <span>{messages.carousel.hoursLabel}</span>
                        </span>
                      </div>

                      <Link
                        href={`/${locale}/courses/${encodeURIComponent(course.slug)}`}
                        prefetch={false}
                        draggable={false}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-cta bg-gold-cta px-6 text-xs font-bold text-ink-onGold shadow-gold-cta transition-colors hover:bg-gold-hover whitespace-nowrap shrink-0"
                      >
                        <span>{messages.carousel.viewCourseCta}</span>
                        <ArrowIcon className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </article>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div
            aria-hidden="true"
            className={`h-[2px] w-full max-w-xs overflow-hidden rounded-full ${
              isDark ? 'bg-white/10' : 'bg-slate-200'
            }`}
          >
            <div
              className="h-full w-full bg-gradient-to-r from-copper-glow via-copper-amber to-gold-cta"
              style={{
                transform: `scaleX(${progressRatio})`,
                transformOrigin: isRtl ? 'right center' : 'left center',
                transitionProperty: 'transform',
                transitionDuration: prefersReducedMotion ? '0ms' : '420ms',
                transitionTimingFunction: SNAP_EASING,
                willChange: 'transform',
              }}
            />
          </div>

          <Link
            href={`/${locale}/courses`}
            prefetch={false}
            className={`inline-flex h-12 items-center justify-center gap-2 rounded-cta border px-6 text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
              isDark
                ? 'border-gold-cta/70 bg-black text-gold-cta hover:bg-gold-cta hover:text-ink-onGold'
                : 'border-copper-core bg-white text-copper-core hover:bg-gold-cta hover:border-gold-cta hover:text-ink-onGold'
            }`}
          >
            <span>{messages.carousel.exploreAllCta}</span>
            <ArrowIcon className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
