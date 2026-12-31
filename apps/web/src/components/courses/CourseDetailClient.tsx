'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  PlayCircle,
  User,
} from 'lucide-react';
import { coursesApi, fxboApi } from '@/lib/api/services';
import type { CourseDetail, CourseLessonItem } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { isSafeHttpUrl } from '@/lib/security/safe-text';
import { ProtectedVideoPlayer } from '@/components/video/ProtectedVideoPlayer';
import { SafeArticleRenderer } from '@/components/courses/SafeArticleRenderer';
import { LessonNotesPanel } from '@/components/courses/LessonNotesPanel';
import { AnimatePresence } from 'framer-motion';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { EmptyState, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';

function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '—';
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${mins}m`;
}

function buildInitialModulesMap(detail: CourseDetail | null): Record<string, boolean> {
  if (!detail) return {};
  const map: Record<string, boolean> = {};
  detail.modules.forEach((mod, idx) => {
    map[mod.id] = idx === 0;
  });
  return map;
}

function buildCompletedSet(detail: CourseDetail | null): Set<string> {
  const preCompleted = new Set<string>();
  detail?.modules.forEach((mod) =>
    mod.lessons.forEach((lesson) => {
      if (lesson.completed) preCompleted.add(lesson.id);
    }),
  );
  return preCompleted;
}

export function CourseDetailClient({
  locale,
  slug,
  initialCourse,
}: {
  locale: SupportedLocale;
  slug: string;
  initialCourse: CourseDetail | null;
}) {
  const router = useRouter();
  const { messages, dir } = useLocale();
  const { isDark } = useTheme();
  const { user, hasTierAtLeast } = useAuth();

  const [course, setCourse] = useState<CourseDetail | null>(initialCourse);
  const [error, setError] = useState<unknown>(null);

  const [openModules, setOpenModules] = useState<Record<string, boolean>>(() =>
    buildInitialModulesMap(initialCourse),
  );
  const [activeLessonId, setActiveLessonId] = useState<string | null>(
    () => initialCourse?.modules[0]?.lessons[0]?.id ?? null,
  );
  const [completedLessonIds, setCompletedLessonIds] = useState<Set<string>>(() =>
    buildCompletedSet(initialCourse),
  );
  const [videoTimestamp, setVideoTimestamp] = useState(0);

  const [enrolling, setEnrolling] = useState(false);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [justCompletedId, setJustCompletedId] = useState<string | null>(null);
  const [progressPercent, setProgressPercent] = useState<number>(
    initialCourse?.progressPercent ?? 0,
  );

  const refreshAuthenticatedCourse = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const detail = await coursesApi.detail(slug);
      setCourse(detail);
      setProgressPercent(detail.progressPercent ?? 0);
      setOpenModules(buildInitialModulesMap(detail));
      setCompletedLessonIds(buildCompletedSet(detail));
      const firstLesson = detail.modules[0]?.lessons[0];
      if (firstLesson) {
        setActiveLessonId((prev) => prev ?? firstLesson.id);
      }
    } catch {
      // Keep SSR course detail silently if backend session endpoint is offline
    }
  }, [slug, user]);

  useEffect(() => {
    if (user) {
      void refreshAuthenticatedCourse();
    }
  }, [user, refreshAuthenticatedCourse]);

  const allLessons = useMemo(() => {
    if (!course) return [];
    return course.modules.flatMap((m) => m.lessons);
  }, [course]);

  const activeLesson: CourseLessonItem | null = useMemo(() => {
    return allLessons.find((l) => l.id === activeLessonId) ?? allLessons[0] ?? null;
  }, [allLessons, activeLessonId]);

  const tierAllowed = course ? hasTierAtLeast(course.requiredTier) : false;

  const canWatchLesson = (lesson: CourseLessonItem): boolean => {
    if (!course) return false;
    if (lesson.isPreview) return true;
    return Boolean(user && course.isEnrolled && tierAllowed);
  };

  const handleEnroll = async () => {
    if (!course) return;
    if (!user) {
      router.push(
        `/${locale}/clients/login?next=${encodeURIComponent(`/${locale}/courses/${slug}`)}`,
      );
      return;
    }
    setError(null);
    setEnrolling(true);
    try {
      await coursesApi.enroll(course.id);
      await refreshAuthenticatedCourse();
    } catch (err) {
      setError(err);
    } finally {
      setEnrolling(false);
    }
  };

  const handleUpgrade = async () => {
    if (!user) {
      router.push(`/${locale}/clients/register`);
      return;
    }
    try {
      const opening = await fxboApi.openTradingAccount({
        accountType: 'LIVE',
        preferredPlatform: 'MT5',
        locale,
      });
      if (opening.redirectUrl && isSafeHttpUrl(opening.redirectUrl)) {
        window.location.assign(opening.redirectUrl);
      }
    } catch (err) {
      setError(err);
    }
  };

  const handleMarkCompleted = async () => {
    if (!activeLesson || !user) return;
    setError(null);
    setMarkingComplete(true);
    try {
      const dur = activeLesson.durationSeconds ?? 60;
      const res = await coursesApi.updateProgress(activeLesson.id, {
        watchedSeconds: dur,
        lastPositionSeconds: dur,
        completionPercent: 100,
      });
      setCompletedLessonIds((prev) => new Set(prev).add(activeLesson.id));
      setJustCompletedId(activeLesson.id);
      if (typeof res.courseProgressPercent === 'number') {
        setProgressPercent(res.courseProgressPercent);
      } else if (allLessons.length > 0) {
        const nextCount = new Set(completedLessonIds).add(activeLesson.id).size;
        setProgressPercent(Math.round((nextCount / allLessons.length) * 100));
      }
    } catch (err) {
      setError(err);
    } finally {
      setMarkingComplete(false);
    }
  };

  const handleVideoProgressTick = useCallback(
    (currentSec: number, durationSec: number) => {
      setVideoTimestamp(currentSec);
      if (!activeLesson || !user || !course?.isEnrolled || durationSec <= 0) return;
      const pct = Math.min(100, Math.round((currentSec / durationSec) * 100));
      void coursesApi
        .updateProgress(activeLesson.id, {
          watchedSeconds: Math.floor(currentSec),
          lastPositionSeconds: Math.floor(currentSec),
          completionPercent: pct,
        })
        .catch(() => {});
    },
    [activeLesson, user, course?.isEnrolled],
  );

  const BackIcon = dir === 'rtl' ? ArrowRight : ArrowLeft;

  if (!course) {
    return (
      <div className="mx-auto max-w-academy px-4 py-14 sm:px-6 lg:px-8 space-y-5 text-portal-ink">
        <EmptyState
          title={messages.courses.emptyTitle}
          description={messages.courses.emptyDescription}
        />
        <Link
          href={`/${locale}/courses`}
          className="inline-flex h-10 items-center gap-2 rounded-cta border border-portal-border bg-portal-card px-4 text-xs font-semibold text-portal-ink hover:border-gold-cta"
        >
          <BackIcon className="h-4 w-4" />
          <span>{messages.courses.backToCatalog}</span>
        </Link>
      </div>
    );
  }

  const courseTitle = locale === 'ar' ? course.titleAr : course.titleEn;
  const courseDesc = locale === 'ar' ? course.descriptionAr : course.descriptionEn;
  const activeTitle = activeLesson
    ? locale === 'ar'
      ? activeLesson.titleAr
      : activeLesson.titleEn
    : '';
  const activeArticle = activeLesson
    ? locale === 'ar'
      ? activeLesson.contentAr
      : activeLesson.contentEn
    : null;
  const isActiveLessonDone = activeLesson ? completedLessonIds.has(activeLesson.id) : false;

  return (
    <div className="mx-auto max-w-academy px-4 py-8 sm:px-6 lg:px-8 space-y-6 text-portal-ink">
      <Link
        href={`/${locale}/courses`}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-portal-secondary hover:text-gold-cta"
      >
        <BackIcon className="h-4 w-4" />
        <span>{messages.courses.backToCatalog}</span>
      </Link>

      {/* Course Overview Header */}
      <section
        className={`rounded-card border border-portal-border p-6 sm:p-8 space-y-5 ${
          isDark
            ? 'bg-[linear-gradient(125deg,#240c00_0%,#0f0b08_55%,#0a0a0a_100%)]'
            : 'bg-[linear-gradient(125deg,#fff5eb_0%,#ffffff_60%,#f8fafc_100%)]'
        }`}
      >
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span
                dir="ltr"
                className={`rounded border px-2.5 py-0.5 font-mono text-xs font-bold ${
                  isDark
                    ? 'border-copper-glow/50 bg-black/60 text-copper-amber'
                    : 'border-copper-core/40 bg-orange-50 text-copper-core'
                }`}
              >
                {course.level.code}
              </span>
              <TierBadge tier={course.requiredTier} locked={!tierAllowed} />
            </div>
            <h1 className="text-2xl font-bold text-portal-ink sm:text-3xl">{courseTitle}</h1>
            <p className="text-sm leading-relaxed text-portal-secondary">{courseDesc}</p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-portal-secondary">
              <span className="inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-copper-amber" />
                {course.instructor.user.fullName}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-copper-amber" />
                <span dir="ltr">{Math.max(1, Math.round((course.estimatedMinutes ?? 120) / 60))}h</span>
              </span>
              {course.prerequisiteCourse ? (
                <Link
                  href={`/${locale}/courses/${encodeURIComponent(course.prerequisiteCourse.slug)}`}
                  className="inline-flex items-center gap-1 text-copper-core hover:underline"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>
                    {messages.courses.prerequisiteLabel}:{' '}
                    {locale === 'ar' ? course.prerequisiteCourse.titleAr : course.prerequisiteCourse.titleEn}
                  </span>
                </Link>
              ) : null}
            </div>
          </div>

          <div className="w-full max-w-xs space-y-3 rounded-lg border border-portal-border bg-portal-card p-4 shrink-0">
            <div className="flex items-center justify-between text-xs">
              <span className="text-portal-secondary">{messages.courses.progressLabel}</span>
              <span dir="ltr" className="font-mono font-bold text-copper-core">
                {progressPercent}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-portal-elevated">
              <div
                className="h-full bg-gradient-to-r from-copper-core to-gold-cta transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
              />
            </div>

            {!tierAllowed ? (
              <button
                type="button"
                onClick={() => void handleUpgrade()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-cta border border-copper-glow bg-portal-accentSurface text-xs font-bold text-copper-core hover:bg-gold-cta hover:text-ink-onGold"
              >
                <Lock className="h-4 w-4" />
                <span>{messages.courses.upgradeTierCta}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            ) : !course.isEnrolled ? (
              <button
                type="button"
                disabled={enrolling}
                onClick={() => void handleEnroll()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-60"
              >
                {enrolling ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>{messages.courses.enrollButton}</span>
              </button>
            ) : (
              <div className="flex items-center justify-center gap-1.5 rounded-cta border border-emerald-500/40 bg-emerald-950/30 py-2.5 text-xs font-semibold text-emerald-400">
                <AnimatedCheckmark completed className="h-4 w-4" />
                <span>{messages.courses.enrolledBadge}</span>
              </div>
            )}

            {course.quizzes && course.quizzes.length > 0 ? (
              <Link
                href={`/${locale}/quizzes/${encodeURIComponent(course.quizzes[0].id)}`}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-cta border border-gold-cta/60 text-xs font-semibold text-copper-core hover:bg-gold-cta hover:text-ink-onGold"
              >
                <Award className="h-4 w-4" />
                <span>{messages.courses.startQuizCta}</span>
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <ProblemAlert
        error={error}
        loginHref={`/${locale}/clients/login?next=${encodeURIComponent(`/${locale}/courses/${slug}`)}`}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {activeLesson ? (
            <>
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-copper-amber">{messages.courses.activeLessonLabel}</p>
                    <h2 className="text-xl font-bold text-portal-ink">{activeTitle}</h2>
                  </div>

                  {user && course.isEnrolled ? (
                    <button
                      type="button"
                      disabled={markingComplete || isActiveLessonDone}
                      onClick={() => void handleMarkCompleted()}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-cta px-4 text-xs font-bold transition-colors ${
                        isActiveLessonDone
                          ? 'border border-emerald-500/40 bg-emerald-950/30 text-emerald-400'
                          : 'bg-gold-cta text-ink-onGold hover:bg-gold-hover'
                      }`}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {markingComplete ? (
                          <Loader2 key="loading" className="h-3.5 w-3.5 animate-spin" />
                        ) : isActiveLessonDone ? (
                          <AnimatedCheckmark
                            key={`done-${activeLesson.id}`}
                            completed
                            pulse={justCompletedId === activeLesson.id}
                            className="h-3.5 w-3.5"
                          />
                        ) : (
                          <CheckCircle2 key="idle" className="h-3.5 w-3.5" />
                        )}
                      </AnimatePresence>
                      <span>
                        {isActiveLessonDone
                          ? messages.courses.completedLabel
                          : messages.courses.markCompleteButton}
                      </span>
                    </button>
                  ) : null}
                </div>

                {!canWatchLesson(activeLesson) ? (
                  <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-card border border-portal-border bg-portal-card p-8 text-center">
                    <Lock className="h-10 w-10 text-copper-amber" />
                    <h3 className="text-base font-bold text-portal-ink">{messages.courses.lessonLockedTitle}</h3>
                    <p className="max-w-md text-xs text-portal-secondary">
                      {!user
                        ? messages.courses.lessonLockedAuthHint
                        : !tierAllowed
                          ? messages.courses.lessonLockedTierHint
                          : messages.courses.lessonLockedEnrollHint}
                    </p>
                    {!user ? (
                      <Link
                        href={`/${locale}/clients/login?next=${encodeURIComponent(`/${locale}/courses/${slug}`)}`}
                        className="mt-2 inline-flex h-10 items-center rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold"
                      >
                        {messages.nav.login}
                      </Link>
                    ) : !tierAllowed ? (
                      <button
                        type="button"
                        onClick={() => void handleUpgrade()}
                        className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold"
                      >
                        <span>{messages.courses.upgradeTierCta}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleEnroll()}
                        className="mt-2 inline-flex h-10 items-center rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold"
                      >
                        {messages.courses.enrollButton}
                      </button>
                    )}
                  </div>
                ) : activeLesson.hasProtectedVideo ? (
                  <ProtectedVideoPlayer
                    lessonId={activeLesson.id}
                    title={activeTitle}
                    onProgressTick={handleVideoProgressTick}
                  />
                ) : null}

                {activeArticle ? (
                  <div className="rounded-card border border-portal-border bg-portal-card p-6">
                    <SafeArticleRenderer content={activeArticle} />
                  </div>
                ) : null}
              </div>

              <LessonNotesPanel
                lessonId={activeLesson.id}
                isAuthenticated={Boolean(user)}
                currentTimestampSeconds={videoTimestamp}
              />
            </>
          ) : null}
        </div>

        {/* Curriculum Accordion */}
        <aside className="space-y-4">
          <div className="rounded-card border border-portal-border bg-portal-card p-5 space-y-4">
            <h2 className="text-sm font-bold text-portal-ink">{messages.courses.curriculumTitle}</h2>
            <div className="space-y-3">
              {course.modules.map((mod) => {
                const expanded = Boolean(openModules[mod.id]);
                const modTitle = locale === 'ar' ? mod.titleAr : mod.titleEn;
                return (
                  <div key={mod.id} className="overflow-hidden rounded-lg border border-portal-border bg-portal-elevated">
                    <button
                      type="button"
                      onClick={() => setOpenModules((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))}
                      aria-expanded={expanded}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-start text-xs font-bold text-portal-ink hover:bg-portal-hover"
                    >
                      <span className="truncate">{modTitle}</span>
                      {expanded ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-copper-amber" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-portal-muted" />
                      )}
                    </button>

                    {expanded ? (
                      <ul className="divide-y divide-portal-border border-t border-portal-border">
                        {mod.lessons.map((lesson, lessonIdx) => {
                          const title = locale === 'ar' ? lesson.titleAr : lesson.titleEn;
                          const isActive = lesson.id === activeLesson?.id;
                          const unlocked = canWatchLesson(lesson);
                          const completed = completedLessonIds.has(lesson.id);

                          return (
                            <li key={lesson.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveLessonId(lesson.id);
                                  setVideoTimestamp(0);
                                }}
                                className={`flex w-full items-start gap-2.5 px-4 py-3 text-start transition-colors ${
                                  isActive
                                    ? 'bg-portal-accentSurface text-copper-core font-semibold'
                                    : 'text-portal-secondary hover:bg-portal-hover hover:text-portal-ink'
                                }`}
                              >
                                <span className="mt-0.5 shrink-0">
                                  <AnimatePresence mode="wait" initial={false}>
                                    {completed ? (
                                      <AnimatedCheckmark
                                        key="completed"
                                        completed
                                        index={justCompletedId === lesson.id ? 0 : lessonIdx}
                                        pulse={justCompletedId === lesson.id}
                                        className="h-4 w-4 text-emerald-400"
                                      />
                                    ) : !unlocked ? (
                                      <Lock key="locked" className="h-4 w-4 text-portal-muted" />
                                    ) : lesson.hasProtectedVideo ? (
                                      <PlayCircle key="video" className="h-4 w-4 text-copper-amber" />
                                    ) : (
                                      <FileText key="text" className="h-4 w-4 text-portal-secondary" />
                                    )}
                                  </AnimatePresence>
                                </span>
                                <div className="min-w-0 flex-1 space-y-1">
                                  <p className="text-xs font-medium leading-snug">{title}</p>
                                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-portal-muted">
                                    <span dir="ltr" className="font-mono">
                                      {formatDuration(lesson.durationSeconds)}
                                    </span>
                                    {lesson.isPreview ? (
                                      <span className="rounded bg-gold-cta/15 px-1.5 py-0.5 text-copper-core">
                                        {messages.courses.previewBadge}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
