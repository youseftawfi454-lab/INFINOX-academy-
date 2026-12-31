'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HelpCircle,
  Loader2,
  Lock,
  MessageSquarePlus,
  NotebookPen,
  Play,
  Send,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  getTabIndicatorTransition,
  getTabPanelTransitionProps,
} from '@/components/layout/view-transition-motion';
import {
  CERT_BADGE_SPRING,
  CertificateBadgeReveal,
  CertificateBadgeStaggerGroup,
} from '@/components/certificates/CertificateBadgeReveal';
import { CourseReviewWidget } from '@/components/reviews/CourseReviewWidget';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { ProtectedVideoPlayer } from '@/components/video/ProtectedVideoPlayer';
import { ProblemAlert, StatusBadge, TierBadge } from '@/components/ui/StateBlocks';
import { PortalCardSkeleton } from '@/portals/shared/PortalLayoutPrimitives';
import { clientsApi } from '@/portals/clients/api';
import { useClientAuth } from '@/portals/clients/auth-context';
import type {
  ClientCourseDetail,
  ClientStudentQuestionRecord,
  LessonNoteItem,
} from '@/portals/clients/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import {
  getTierRank,
  isSafeHttpUrl,
  parseSafeArticleBlocks,
} from '@/lib/security/safe-text';

function SafeArticleRenderer({ content }: { content: string }) {
  const blocks = useMemo(() => parseSafeArticleBlocks(content), [content]);

  if (blocks.length === 0) return null;

  return (
    <div className="space-y-4 text-sm leading-relaxed text-portal-ink">
      {blocks.map((block, idx) => {
        if (block.type === 'h2') {
          return (
            <h3 key={idx} className="pt-2 text-lg font-bold text-gold-cta">
              {block.text}
            </h3>
          );
        }
        if (block.type === 'h3') {
          return (
            <h4 key={idx} className="text-base font-semibold text-portal-ink">
              {block.text}
            </h4>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="list-disc space-y-1.5 ps-6 text-portal-secondary">
              {block.items.map((item, li) => (
                <li key={li}>{item}</li>
              ))}
            </ul>
          );
        }
        if (block.type === 'quote') {
          return (
            <blockquote
              key={idx}
              className="border-s-4 border-gold-cta bg-portal-elevated px-4 py-3 text-xs italic text-portal-secondary"
            >
              {block.text}
            </blockquote>
          );
        }
        return (
          <p key={idx} className="text-portal-secondary">
            {block.text}
          </p>
        );
      })}
    </div>
  );
}

export default function ClientCoursePlayerPage() {
  const params = useParams<{ locale: string; slug: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const slug = params?.slug ?? '';
  const isAr = locale === 'ar';
  const { dir } = useLocale();
  const { user } = useClientAuth();

  const [course, setCourse] = useState<ClientCourseDetail | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [completedMap, setCompletedMap] = useState<Record<string, boolean>>({});
  const [progressPct, setProgressPct] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [enrolling, setEnrolling] = useState(false);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [justCompletedId, setJustCompletedId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Notes state
  const [notes, setNotes] = useState<LessonNoteItem[]>([]);
  const [noteText, setNoteText] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [videoSeconds, setVideoSeconds] = useState(0);

  // Q&A state
  const [questions, setQuestions] = useState<ClientStudentQuestionRecord[]>([]);
  const [questionText, setQuestionText] = useState('');
  const [questionSaving, setQuestionSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'notes' | 'qa' | 'review'>('notes');
  const shouldReduceMotion = Boolean(useReducedMotion());
  const tabPanelMotion = getTabPanelTransitionProps(shouldReduceMotion);
  const tabIndicatorTransition = getTabIndicatorTransition(shouldReduceMotion);

  const allLessons = useMemo(() => {
    if (!course) return [];
    return course.modules.flatMap((m) => m.lessons);
  }, [course]);

  const activeLesson = useMemo(
    () => allLessons.find((l) => l.id === activeLessonId) ?? allLessons[0] ?? null,
    [allLessons, activeLessonId],
  );

  const loadCourse = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const data = await clientsApi.getCourseDetail(slug);
      setCourse(data);
      setProgressPct(Math.round(data.progressPercent ?? 0));
      const initialDone: Record<string, boolean> = {};
      data.modules.forEach((m) =>
        m.lessons.forEach((l) => {
          if (l.completed) initialDone[l.id] = true;
        }),
      );
      setCompletedMap(initialDone);
      const firstLesson = data.modules[0]?.lessons[0]?.id ?? null;
      setActiveLessonId((prev) => prev ?? firstLesson);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    let active = true;
    if (!slug) return;
    clientsApi
      .getCourseDetail(slug)
      .then((data) => {
        if (!active) return;
        setCourse(data);
        setProgressPct(Math.round(data.progressPercent ?? 0));
        const initialDone: Record<string, boolean> = {};
        data.modules.forEach((m) =>
          m.lessons.forEach((l) => {
            if (l.completed) initialDone[l.id] = true;
          }),
        );
        setCompletedMap(initialDone);
        setActiveLessonId(data.modules[0]?.lessons[0]?.id ?? null);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  // Fetch lesson notes & course Q&A
  useEffect(() => {
    let active = true;
    if (!activeLesson?.id || !course?.isEnrolled) return;
    clientsApi
      .listLessonNotes(activeLesson.id)
      .then((list) => {
        if (active) setNotes(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (active) setNotes([]);
      });
    return () => {
      active = false;
    };
  }, [activeLesson?.id, course?.isEnrolled]);

  useEffect(() => {
    let active = true;
    if (!course?.id) return;
    clientsApi
      .listMyQuestions({ courseId: course.id, limit: 20 })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : res.items ?? [];
        setQuestions(list);
      })
      .catch(() => {
        if (active) setQuestions([]);
      });
    return () => {
      active = false;
    };
  }, [course?.id]);

  const handleEnroll = async () => {
    if (!course) return;
    setEnrolling(true);
    setError(null);
    setActionNotice(null);
    try {
      await clientsApi.enrollCourse(course.id);
      setActionNotice(
        isAr ? 'تم تسجيلك في الكورس بنجاح! يمكنك الآن متابعة الدروس.' : 'Successfully enrolled in this course.',
      );
      await loadCourse();
    } catch (err) {
      setError(err);
    } finally {
      setEnrolling(false);
    }
  };

  const handleFxboUpgrade = async () => {
    if (!course) return;
    setError(null);
    try {
      const accountType = course.requiredTier === 'DEMO_TRADER' ? 'DEMO' : 'LIVE';
      const res = await clientsApi.openFxboAccount({
        accountType,
        tradingAccountType: accountType === 'LIVE' ? 'STP' : 'DEMO',
        locale,
      });
      if (res.redirectUrl && isSafeHttpUrl(res.redirectUrl)) {
        window.location.assign(res.redirectUrl);
      }
    } catch (err) {
      setError(err);
    }
  };

  const handleMarkComplete = async () => {
    if (!activeLesson || !course?.isEnrolled) return;
    setMarkingComplete(true);
    setError(null);
    try {
      const dur = activeLesson.durationSeconds ?? 60;
      const res = await clientsApi.updateLessonProgress(activeLesson.id, {
        watchedSeconds: dur,
        lastPositionSeconds: dur,
        completionPercent: 100,
      });
      setCompletedMap((prev) => ({ ...prev, [activeLesson.id]: true }));
      setJustCompletedId(activeLesson.id);
      setProgressPct(Math.round(res.courseProgressPercent ?? progressPct));
      setActionNotice(isAr ? 'تم تسجيل إكمال الدرس وتحديث نسبة إنجازك.' : 'Lesson marked complete.');
    } catch (err) {
      setError(err);
    } finally {
      setMarkingComplete(false);
    }
  };

  const handleProgressTick = (currentSec: number, durationSec: number) => {
    setVideoSeconds(Math.floor(currentSec));
    if (!activeLesson || !course?.isEnrolled || durationSec <= 0) return;
    const pct = Math.min(100, Math.round((currentSec / durationSec) * 100));
    void clientsApi
      .updateLessonProgress(activeLesson.id, {
        watchedSeconds: Math.floor(currentSec),
        lastPositionSeconds: Math.floor(currentSec),
        completionPercent: pct,
      })
      .then((res) => {
        if (res.progress.isCompleted) {
          setCompletedMap((prev) => ({ ...prev, [activeLesson.id]: true }));
          setJustCompletedId((prev) => prev ?? activeLesson.id);
        }
        setProgressPct(Math.round(res.courseProgressPercent));
      })
      .catch(() => {
        // Non-fatal periodic progress sync error
      });
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLesson || !noteText.trim()) return;
    setNoteSaving(true);
    setError(null);
    try {
      const created = await clientsApi.createLessonNote(activeLesson.id, {
        body: noteText.trim(),
        timestampSeconds: videoSeconds,
      });
      setNotes((prev) => [created, ...prev]);
      setNoteText('');
    } catch (err) {
      setError(err);
    } finally {
      setNoteSaving(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    try {
      await clientsApi.deleteLessonNote(noteId);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
    } catch (err) {
      setError(err);
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course || !questionText.trim()) return;
    setQuestionSaving(true);
    setError(null);
    try {
      const created = await clientsApi.askQuestion({
        courseId: course.id,
        lessonId: activeLesson?.id,
        questionText: questionText.trim(),
      });
      setQuestions((prev) => [created, ...prev]);
      setQuestionText('');
      setActionNotice(
        isAr
          ? 'تم إرسال سؤالك إلى محاضر الكورس بنجاح.'
          : 'Your question has been sent to the course instructor.',
      );
    } catch (err) {
      setError(err);
    } finally {
      setQuestionSaving(false);
    }
  };

  const tierLocked = course
    ? getTierRank(course.requiredTier) > getTierRank(user?.accountTierCode ?? 'ACADEMY_FREE')
    : false;
  const lessonLocked = activeLesson
    ? !activeLesson.isPreview && (!course?.isEnrolled || tierLocked)
    : false;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/${locale}/clients/courses`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold-cta hover:underline"
        >
          <ArrowRight className={`h-3.5 w-3.5 ${dir === 'ltr' ? 'rotate-180' : ''}`} />
          <span>{isAr ? 'العودة إلى الكورسات' : 'Back to Courses'}</span>
        </Link>

        {course?.isEnrolled ? (
          <div className="flex items-center gap-2 text-xs text-portal-secondary">
            <span>{isAr ? 'نسبة الإنجاز:' : 'Progress:'}</span>
            <span dir="ltr" className="font-mono font-bold text-gold-cta">
              {progressPct}%
            </span>
          </div>
        ) : null}
      </div>

      <ProblemAlert error={error} />

      <AnimatePresence>
        {actionNotice ? (
          <motion.div
            key={actionNotice}
            initial={{ opacity: 0, y: -6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
            className="flex items-center gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-400"
          >
            <AnimatedCheckmark completed pulse className="h-4 w-4 shrink-0" />
            <span>{actionNotice}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {loading ? (
        <PortalCardSkeleton rows={4} />
      ) : !course ? null : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Main Lesson Area */}
          <div className="space-y-5 lg:col-span-2">
            {/* Course Header */}
            <div className="rounded-card border border-portal-border bg-portal-card p-5 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1 rounded border border-copper-core/40 bg-portal-accentSurface px-2 py-0.5 text-[11px] font-bold text-gold-cta"
                >
                  <span>{isAr ? 'المستوى:' : 'Level:'}</span>
                  <span dir="ltr" className="font-mono">
                    {course.level.code}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 rounded border border-portal-border bg-portal-elevated px-2 py-0.5 text-[11px] font-semibold text-portal-ink">
                  <span className="text-portal-muted">{isAr ? 'المسار:' : 'Track:'}</span>
                  <span>
                    {course.level.code === '01'
                      ? isAr
                        ? 'أساسيات السوق'
                        : 'Market Fundamentals'
                      : course.level.code === '02'
                        ? isAr
                          ? 'فئات الأصول'
                          : 'Asset Classes'
                        : course.level.code === '03'
                          ? isAr
                            ? 'استراتيجيات التداول'
                            : 'Trading Strategies'
                          : course.level.code === '04'
                            ? isAr
                              ? 'إدارة المخاطر'
                              : 'Risk Management'
                            : isAr
                              ? course.level.titleAr
                              : course.level.titleEn}
                  </span>
                </span>
                <TierBadge tier={course.requiredTier} locked={tierLocked} />
                {(course.targetPlatforms ?? []).map((p) => (
                  <span
                    key={p}
                    dir="ltr"
                    className="rounded border border-portal-border bg-portal-elevated px-2 py-0.5 font-mono text-[10px] font-semibold text-portal-secondary"
                  >
                    {p === 'IX_APP' ? 'IX App' : p === 'IX_SOCIAL' ? 'IX Social' : p}
                  </span>
                ))}
              </div>
              <h1 className="text-xl font-bold text-portal-ink">
                {isAr ? course.titleAr : course.titleEn}
              </h1>
              <p className="text-xs leading-relaxed text-portal-secondary">
                {isAr ? course.descriptionAr : course.descriptionEn}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-portal-secondary">
                <span>
                  {isAr ? 'المحاضر: ' : 'Instructor: '}
                  <strong className="text-portal-ink">{course.instructor.user.fullName}</strong>
                </span>
                {(course.instructor.certificatesIssuedCount ?? 0) > 0 ? (
                  <CertificateBadgeReveal
                    sheen
                    glow
                    delay={0.12}
                    className="inline-flex items-center gap-1 rounded border border-gold-cta/40 bg-gold-cta/10 px-2 py-0.5 text-[11px] font-semibold text-gold-cta"
                  >
                    <Award className="h-3 w-3 shrink-0" />
                    <span>
                      {isAr
                        ? `منح ${course.instructor.certificatesIssuedCount} شهادة`
                        : `${course.instructor.certificatesIssuedCount} certs awarded`}
                    </span>
                  </CertificateBadgeReveal>
                ) : null}
                {course.ratingSummary?.averageRating !== null &&
                course.ratingSummary?.averageRating !== undefined ? (
                  <span dir="ltr" className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-gold-cta">
                    <Star className="h-3.5 w-3.5 fill-gold-cta" />
                    {course.ratingSummary.averageRating} ({course.ratingSummary.reviewsCount})
                  </span>
                ) : null}
              </div>

              {!course.isEnrolled ? (
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {tierLocked ? (
                    <button
                      type="button"
                      onClick={() => void handleFxboUpgrade()}
                      className="inline-flex h-10 items-center gap-2 rounded-cta bg-copper-core px-5 text-xs font-bold text-white hover:bg-copper-glow"
                    >
                      <Lock className="h-4 w-4" />
                      <span>
                        {isAr ? 'ترقية الحساب عبر FXBackOffice لفتح الكورس' : 'Upgrade via FXBackOffice to Unlock'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={enrolling}
                      onClick={() => void handleEnroll()}
                      className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                    >
                      {enrolling ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                      <span>{isAr ? 'التسجيل في الكورس وبدء التعلم' : 'Enroll & Start Learning'}</span>
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            {/* Active Lesson Player / Safe Text / Lock */}
            {activeLesson ? (
              <div className="rounded-card border border-portal-border bg-portal-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold text-copper-amber">
                      {isAr ? 'الدرس الحالي' : 'Active Lesson'}
                    </p>
                    <h2 className="text-base font-bold text-portal-ink">
                      {isAr ? activeLesson.titleAr : activeLesson.titleEn}
                    </h2>
                  </div>

                  {course.isEnrolled && !lessonLocked ? (
                    <button
                      type="button"
                      disabled={markingComplete || completedMap[activeLesson.id]}
                      onClick={() => void handleMarkComplete()}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-cta px-4 text-xs font-bold transition-colors ${
                        completedMap[activeLesson.id]
                          ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                          : 'bg-gold-cta text-ink-onGold hover:bg-gold-hover'
                      } disabled:opacity-75`}
                    >
                      <AnimatePresence mode="wait" initial={false}>
                        {markingComplete ? (
                          <Loader2 key="loading" className="h-4 w-4 animate-spin" />
                        ) : completedMap[activeLesson.id] ? (
                          <AnimatedCheckmark
                            key={`done-${activeLesson.id}`}
                            completed
                            pulse={justCompletedId === activeLesson.id}
                            className="h-4 w-4"
                          />
                        ) : (
                          <CheckCircle2 key="idle" className="h-4 w-4" />
                        )}
                      </AnimatePresence>
                      <span>
                        {completedMap[activeLesson.id]
                          ? isAr
                            ? 'مكتمل'
                            : 'Completed'
                          : markingComplete
                            ? isAr
                              ? 'جاري الحفظ...'
                              : 'Saving...'
                            : isAr
                              ? 'وضع علامة كمكتمل'
                              : 'Mark Complete'}
                      </span>
                    </button>
                  ) : null}
                </div>

                {lessonLocked ? (
                  <div className="rounded-card border border-copper-core/50 bg-portal-elevated p-8 text-center space-y-3">
                    <Lock className="mx-auto h-9 w-9 text-copper-amber" />
                    <p className="text-sm font-bold text-portal-ink">
                      {tierLocked
                        ? isAr
                          ? 'هذا الدرس يتطلب ترقية فئة حسابك عبر FXBackOffice'
                          : 'This lesson requires a higher FXBackOffice account tier'
                        : isAr
                          ? 'سجّل في الكورس لمشاهدة هذا الدرس المحمي'
                          : 'Enroll in this course to unlock this protected lesson'}
                    </p>
                    <p className="text-xs text-portal-secondary">
                      {isAr
                        ? 'يُقدّم المحتوى عبر بث HLS/DASH مشفّر مع علامة مائية ديناميكية لحماية حقوق الطلاب والمحاضرين.'
                        : 'Content is delivered via encrypted HLS/DASH streaming with dynamic watermarks.'}
                    </p>
                  </div>
                ) : activeLesson.hasProtectedVideo ? (
                  <ProtectedVideoPlayer
                    lessonId={activeLesson.id}
                    title={isAr ? activeLesson.titleAr : activeLesson.titleEn}
                    onProgressTick={handleProgressTick}
                  />
                ) : null}

                {/* Safe Sanitized Article Content — parsed into React nodes without raw HTML injection */}
                {!lessonLocked && (isAr ? activeLesson.contentAr : activeLesson.contentEn) ? (
                  <div className="rounded-lg border border-portal-border bg-portal-elevated p-5">
                    <SafeArticleRenderer
                      content={(isAr ? activeLesson.contentAr : activeLesson.contentEn) ?? ''}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Notes & Q&A Tabs */}
            {course.isEnrolled ? (
              <section className="rounded-card border border-portal-border bg-portal-card p-5 space-y-4">
                <div className="flex items-center gap-2 border-b border-portal-border pb-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('notes')}
                    className={`relative inline-flex items-center gap-1.5 rounded-cta px-3.5 py-2 text-xs font-bold transition-colors ${
                      activeTab === 'notes'
                        ? 'text-ink-onGold'
                        : 'text-portal-secondary hover:bg-portal-hover'
                    }`}
                  >
                    {activeTab === 'notes' ? (
                      <motion.span
                        layoutId="course-detail-tab-pill"
                        transition={tabIndicatorTransition}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-cta bg-gold-cta"
                      />
                    ) : null}
                    <NotebookPen className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{isAr ? `ملاحظات الدرس (${notes.length})` : `Lesson Notes (${notes.length})`}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('qa')}
                    className={`relative inline-flex items-center gap-1.5 rounded-cta px-3.5 py-2 text-xs font-bold transition-colors ${
                      activeTab === 'qa'
                        ? 'text-ink-onGold'
                        : 'text-portal-secondary hover:bg-portal-hover'
                    }`}
                  >
                    {activeTab === 'qa' ? (
                      <motion.span
                        layoutId="course-detail-tab-pill"
                        transition={tabIndicatorTransition}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-cta bg-gold-cta"
                      />
                    ) : null}
                    <MessageSquarePlus className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{isAr ? `اسأل المحاضر (${questions.length})` : `Ask Instructor (${questions.length})`}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('review')}
                    className={`relative inline-flex items-center gap-1.5 rounded-cta px-3.5 py-2 text-xs font-bold transition-colors ${
                      activeTab === 'review'
                        ? 'text-ink-onGold'
                        : 'text-portal-secondary hover:bg-portal-hover'
                    }`}
                  >
                    {activeTab === 'review' ? (
                      <motion.span
                        layoutId="course-detail-tab-pill"
                        transition={tabIndicatorTransition}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-cta bg-gold-cta"
                      />
                    ) : null}
                    <Star className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">{isAr ? 'تقييم الكورس' : 'Rate Course'}</span>
                  </button>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                {activeTab === 'notes' ? (
                  <motion.div
                    key="course-notes-tab"
                    initial={tabPanelMotion.initial}
                    animate={tabPanelMotion.animate}
                    exit={tabPanelMotion.exit}
                    transition={tabPanelMotion.transition}
                    className="space-y-4"
                  >
                    <form onSubmit={handleSaveNote} className="space-y-2.5">
                      <textarea
                        rows={2}
                        required
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder={
                          isAr
                            ? 'دوّن ملاحظة خاصة بك لهذا الدرس...'
                            : 'Write a private note for this lesson...'
                        }
                        className="w-full resize-none rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                      />
                      <div className="flex items-center justify-between">
                        <span dir="ltr" className="font-mono text-[11px] text-portal-muted">
                          {videoSeconds > 0 ? `@ ${Math.floor(videoSeconds / 60)}:${String(videoSeconds % 60).padStart(2, '0')}` : ''}
                        </span>
                        <button
                          type="submit"
                          disabled={noteSaving || !noteText.trim()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold disabled:opacity-50"
                        >
                          <NotebookPen className="h-3.5 w-3.5" />
                          <span>{isAr ? 'حفظ الملاحظة' : 'Save Note'}</span>
                        </button>
                      </div>
                    </form>

                    {notes.length === 0 ? (
                      <p className="py-3 text-center text-xs text-portal-muted">
                        {isAr ? 'لا توجد ملاحظات محفوظة لهذا الدرس بعد.' : 'No notes saved for this lesson yet.'}
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {notes.map((n) => (
                          <li
                            key={n.id}
                            className="flex items-start justify-between gap-3 rounded-lg border border-portal-border bg-portal-elevated p-3 text-xs"
                          >
                            <div className="space-y-1">
                              <p className="text-portal-ink whitespace-pre-line">{n.body}</p>
                              <p dir="ltr" className="font-mono text-[10px] text-portal-muted">
                                {new Date(n.createdAt).toLocaleString()}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteNote(n.id)}
                              aria-label={isAr ? 'حذف الملاحظة' : 'Delete note'}
                              className="text-portal-muted hover:text-copper-glow shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                ) : activeTab === 'qa' ? (
                  <motion.div
                    key="course-qa-tab"
                    initial={tabPanelMotion.initial}
                    animate={tabPanelMotion.animate}
                    exit={tabPanelMotion.exit}
                    transition={tabPanelMotion.transition}
                    className="space-y-4"
                  >
                    <form onSubmit={handleAskQuestion} className="space-y-2.5">
                      <textarea
                        rows={3}
                        required
                        minLength={5}
                        maxLength={2000}
                        value={questionText}
                        onChange={(e) => setQuestionText(e.target.value)}
                        placeholder={
                          isAr
                            ? 'اكتب سؤالك لمحاضر الكورس وسيتم إشعارك عند الرد...'
                            : 'Ask the course instructor a question...'
                        }
                        className="w-full resize-none rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                      />
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={questionSaving || questionText.trim().length < 5}
                          className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold disabled:opacity-50"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>{isAr ? 'إرسال السؤال' : 'Submit Question'}</span>
                        </button>
                      </div>
                    </form>

                    {questions.length === 0 ? (
                      <p className="py-3 text-center text-xs text-portal-muted">
                        {isAr ? 'لم ترسل أي أسئلة في هذا الكورس بعد.' : 'You have not asked any questions in this course yet.'}
                      </p>
                    ) : (
                      <ul className="space-y-2.5">
                        {questions.map((q) => (
                          <li
                            key={q.id}
                            className="rounded-lg border border-portal-border bg-portal-elevated p-3.5 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 font-semibold text-portal-ink">
                                <HelpCircle className="h-3.5 w-3.5 text-gold-cta" />
                                {isAr ? 'سؤالك' : 'Your Question'}
                              </span>
                              <StatusBadge status={q.status} />
                            </div>
                            <p className="text-portal-secondary">{q.questionText}</p>
                            {q.answerText ? (
                              <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-portal-ink">
                                <p className="text-[11px] font-bold text-emerald-400 mb-1">
                                  {isAr ? 'رد المحاضر:' : 'Instructor Reply:'}
                                </p>
                                <p>{q.answerText}</p>
                              </div>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </motion.div>
                ) : activeTab === 'review' ? (
                  <motion.div
                    key="course-review-tab"
                    initial={tabPanelMotion.initial}
                    animate={tabPanelMotion.animate}
                    exit={tabPanelMotion.exit}
                    transition={tabPanelMotion.transition}
                  >
                    <CourseReviewWidget
                      courseId={course.id}
                      locale={locale}
                      onSaved={() => {
                        void loadCourse();
                      }}
                    />
                  </motion.div>
                ) : null}
                </AnimatePresence>
              </section>
            ) : null}
          </div>

          {/* Syllabus Sidebar */}
          <aside className="space-y-4">
            <div className="rounded-card border border-portal-border bg-portal-card overflow-hidden">
              <div className="border-b border-portal-border bg-portal-elevated px-4 py-3">
                <h3 className="text-sm font-bold text-portal-ink">
                  {isAr ? 'منهج الكورس' : 'Course Syllabus'}
                </h3>
                <p className="text-[11px] text-portal-muted">
                  {isAr
                    ? `${course.modules.length} موديول • ${allLessons.length} درس`
                    : `${course.modules.length} modules • ${allLessons.length} lessons`}
                </p>
              </div>

              <div className="divide-y divide-portal-border max-h-[600px] overflow-y-auto">
                {course.modules.map((mod, modIdx) => {
                  const moduleOffset = course.modules
                    .slice(0, modIdx)
                    .reduce((sum, prev) => sum + prev.lessons.length, 0);
                  return (
                  <div key={mod.id} className="p-3 space-y-1.5">
                    <p className="px-2 text-xs font-bold text-portal-ink">
                      {isAr ? mod.titleAr : mod.titleEn}
                    </p>
                    {mod.lessons.map((lesson, lessonIdx) => {
                      const cumulativeIdx = moduleOffset + lessonIdx;
                      const active = activeLesson?.id === lesson.id;
                      const done = Boolean(completedMap[lesson.id]);
                      const locked = !lesson.isPreview && (!course.isEnrolled || tierLocked);
                      return (
                        <button
                          key={lesson.id}
                          type="button"
                          onClick={() => setActiveLessonId(lesson.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition-colors ${
                            active
                              ? 'border border-copper-core/50 bg-portal-accentSurface text-gold-cta font-semibold'
                              : 'text-portal-secondary hover:bg-portal-hover'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <AnimatePresence mode="wait" initial={false}>
                              {locked ? (
                                <Lock key="locked" className="h-3.5 w-3.5 shrink-0 text-portal-muted" />
                              ) : done ? (
                                <AnimatedCheckmark
                                  key="done"
                                  completed
                                  index={justCompletedId === lesson.id ? 0 : cumulativeIdx}
                                  pulse={justCompletedId === lesson.id}
                                  className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                                />
                              ) : lesson.hasProtectedVideo ? (
                                <Play key="video" className="h-3.5 w-3.5 shrink-0 text-gold-cta" />
                              ) : (
                                <FileText key="text" className="h-3.5 w-3.5 shrink-0 text-copper-amber" />
                              )}
                            </AnimatePresence>
                            <span className="truncate">
                              {isAr ? lesson.titleAr : lesson.titleEn}
                            </span>
                          </div>
                          {lesson.durationSeconds ? (
                            <span dir="ltr" className="shrink-0 font-mono text-[10px] text-portal-muted">
                              {Math.max(1, Math.round(lesson.durationSeconds / 60))}m
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                  );
                })}
              </div>
            </div>

            {course.quizzes && course.quizzes.length > 0 ? (
              <div className="rounded-card border border-portal-border bg-portal-card p-4 space-y-3">
                <h3 className="text-sm font-bold text-portal-ink flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-gold-cta" />
                  <span>{isAr ? 'اختبارات الكورس' : 'Course Quizzes'}</span>
                </h3>
                <CertificateBadgeStaggerGroup
                  className="space-y-2"
                  staggerStep={0.06}
                  delayChildren={0.08}
                >
                  {course.quizzes.map((q, idx) => (
                    <motion.div
                      key={q.id}
                      variants={{
                        hidden: { opacity: 0, y: 8 },
                        visible: {
                          opacity: 1,
                          y: 0,
                          transition: shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING,
                        },
                      }}
                    >
                      <Link
                        href={`/${locale}/clients/quizzes/${q.id}`}
                        className="block rounded-lg border border-portal-border bg-portal-elevated p-3 transition-colors hover:border-gold-cta"
                      >
                        <p className="text-xs font-bold text-portal-ink">
                          {isAr ? q.titleAr : q.titleEn}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-portal-muted">
                          <span dir="ltr" className="font-mono">
                            {q.durationMinutes} min
                          </span>
                          <CertificateBadgeReveal
                            index={idx}
                            delay={Math.min(idx * 0.06, 0.3) + 0.14}
                            sheen
                            className="inline-flex items-center gap-1 rounded border border-copper-core/35 bg-portal-accentSurface px-1.5 py-0.5 font-mono font-semibold text-copper-amber"
                          >
                            <Award className="h-2.5 w-2.5 text-gold-cta shrink-0" />
                            <span dir="ltr">Pass {q.passScorePercent}%</span>
                          </CertificateBadgeReveal>
                        </div>
                      </Link>
                    </motion.div>
                  ))}
                </CertificateBadgeStaggerGroup>
              </div>
            ) : null}
          </aside>
        </div>
      )}
    </div>
  );
}
