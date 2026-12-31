'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  ClipboardCheck,
  Clock,
  Hourglass,
  Loader2,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  CertificateBadgeReveal,
  CertificateBadgeStaggerGroup,
  CERT_BADGE_SPRING,
} from '@/components/certificates/CertificateBadgeReveal';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { ProblemAlert, StatusBadge } from '@/components/ui/StateBlocks';
import { clientsApi } from '@/portals/clients/api';
import type {
  ClientQuizStartResponse,
  ClientQuizSubmitResponse,
} from '@/portals/clients/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

function formatRemaining(ms: number): string {
  if (ms <= 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function ClientQuizRunnerPage() {
  const params = useParams<{ locale: string; id: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const quizId = params?.id ?? '';
  const isAr = locale === 'ar';
  const { dir } = useLocale();
  const shouldReduceMotion = Boolean(useReducedMotion());

  const [attempt, setAttempt] = useState<ClientQuizStartResponse | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});
  const [essayAnswers, setEssayAnswers] = useState<Record<string, string>>({});
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [result, setResult] = useState<ClientQuizSubmitResponse | null>(null);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const draftStorageKey = `infx_quiz_draft_${quizId}`;

  // Warn user before leaving page while an attempt is actively in progress.
  useEffect(() => {
    if (!attempt || result) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [attempt, result]);

  // Save temporary draft answers locally (non-sensitive answers only, cleared upon submission).
  useEffect(() => {
    if (!attempt || result) return;
    try {
      window.sessionStorage.setItem(
        draftStorageKey,
        JSON.stringify({ attemptId: attempt.attemptId, selectedOptions, essayAnswers }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [attempt, result, selectedOptions, essayAnswers, draftStorageKey]);

  // Server-clock synced countdown timer based on `deadlineAt`.
  useEffect(() => {
    if (!attempt || result) return;
    const deadlineMs = Date.parse(attempt.deadlineAt);
    const tick = () => {
      setRemainingMs(Math.max(0, deadlineMs - Date.now()));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, result]);

  const handleStart = async () => {
    if (!quizId) return;
    setError(null);
    setResult(null);
    setStarting(true);
    try {
      const started = await clientsApi.startQuiz(quizId);
      setAttempt(started);
      setSelectedOptions({});
      setEssayAnswers({});
      try {
        const raw = window.sessionStorage.getItem(draftStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            attemptId?: string;
            selectedOptions?: Record<string, string[]>;
            essayAnswers?: Record<string, string>;
          };
          if (parsed.attemptId === started.attemptId) {
            setSelectedOptions(parsed.selectedOptions ?? {});
            setEssayAnswers(parsed.essayAnswers ?? {});
          }
        }
      } catch {
        // Ignore malformed draft
      }
    } catch (err) {
      setError(err);
    } finally {
      setStarting(false);
    }
  };

  const toggleOption = (questionId: string, optionId: string, multi: boolean) => {
    setSelectedOptions((prev) => {
      const current = prev[questionId] ?? [];
      if (!multi) {
        return { ...prev, [questionId]: [optionId] };
      }
      const next = current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId];
      return { ...prev, [questionId]: next };
    });
  };

  const handleSubmit = useCallback(async () => {
    if (!attempt || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const answers = attempt.questions.map((q) => {
        if (q.questionType === 'ESSAY') {
          return {
            questionId: q.id,
            essayResponse: (essayAnswers[q.id] ?? '').trim(),
          };
        }
        return {
          questionId: q.id,
          selectedOptionIds: selectedOptions[q.id] ?? [],
        };
      });

      const submitted = await clientsApi.submitQuiz(attempt.attemptId, { answers });
      setResult(submitted);
      try {
        window.sessionStorage.removeItem(draftStorageKey);
      } catch {
        // Ignore cleanup errors
      }
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }, [attempt, essayAnswers, selectedOptions, submitting, draftStorageKey]);

  const urgentTime = attempt && !result && remainingMs > 0 && remainingMs < 120_000;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/${locale}/clients/quizzes`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold-cta hover:underline"
        >
          <ArrowRight className={`h-3.5 w-3.5 ${dir === 'ltr' ? 'rotate-180' : ''}`} />
          <span>{isAr ? 'العودة إلى قائمة الاختبارات' : 'Back to Quizzes'}</span>
        </Link>

        {attempt && !result ? (
          <div
            className={`inline-flex items-center gap-2 rounded-cta border px-3.5 py-2 text-xs font-bold ${
              urgentTime
                ? 'border-copper-glow bg-portal-accentSurface text-copper-amber animate-pulse'
                : 'border-portal-border bg-portal-card text-gold-cta'
            }`}
          >
            <Clock className="h-4 w-4" />
            <span dir="ltr" className="font-mono text-sm tabular-nums">
              {formatRemaining(remainingMs)}
            </span>
          </div>
        ) : null}
      </div>

      <ProblemAlert error={error} />

      {/* Pre-Start Screen */}
      {!attempt && !result ? (
        <section className="rounded-card border border-portal-border bg-portal-card p-8 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-copper-core/50 bg-portal-accentSurface text-gold-cta">
            <ClipboardCheck className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-portal-ink">
              {isAr ? 'جاهز لبدء الاختبار المعتمد؟' : 'Ready to Start This Exam?'}
            </h1>
            <p className="mx-auto max-w-lg text-xs leading-relaxed text-portal-secondary">
              {isAr
                ? 'عند الضغط على "بدء المحاولة"، سيتم تثبيت وقت الانتهاء (deadlineAt) من ساعة الخادم ولا يمكن إيقافه. يتم حفظ مسودة إجاباتك مؤقتاً، وعند وجود أسئلة مقالية (ESSAY) ستدخل المحاولة حالة انتظار التقييم اليدوي من المحاضر.'
                : 'Starting locks a server-enforced deadlineAt timer. Draft answers auto-save locally. Exams with ESSAY questions enter manual instructor review before issuing any final pass/fail or certificate.'}
            </p>
          </div>
          <button
            type="button"
            disabled={starting}
            onClick={() => void handleStart()}
            className="inline-flex h-11 items-center gap-2 rounded-cta bg-gold-cta px-8 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
          >
            {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            <span>{isAr ? 'بدء المحاولة الآن' : 'Start Attempt Now'}</span>
          </button>
        </section>
      ) : null}

      {/* Result Screen — STRICT PENDING_MANUAL_REVIEW Handling */}
      {result ? (
        <section className="rounded-card border border-portal-border bg-portal-card p-8 space-y-6">
          {result.status === 'PENDING_MANUAL_REVIEW' || result.awaitingManualReview ? (
            <div className="text-center space-y-4">
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.65 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING}
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-gold-cta/50 bg-gold-cta/15 text-gold-cta"
              >
                <Hourglass className="h-7 w-7" />
              </motion.div>
              <CertificateBadgeReveal delay={0.1} sheen>
                <StatusBadge
                  status="PENDING"
                  label={isAr ? 'بانتظار التصحيح اليدوي للمحاضر' : 'PENDING_MANUAL_REVIEW'}
                />
              </CertificateBadgeReveal>
              <motion.h2
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  shouldReduceMotion ? { duration: 0 } : { ...CERT_BADGE_SPRING, delay: 0.16 }
                }
                className="text-xl font-bold text-portal-ink"
              >
                {isAr
                  ? 'تم استلام إجاباتك بنجاح وتخضع لمراجعة المحاضر'
                  : 'Your answers have been submitted for instructor review'}
              </motion.h2>
              <p className="mx-auto max-w-lg text-xs leading-relaxed text-portal-secondary">
                {isAr
                  ? 'يحتوي هذا الاختبار على أسئلة مقالية (ESSAY). لا يتم عرض نتيجة نجاح أو رسوب ولا تُصدر الشهادة إلا بعد اعتماد المحاضر لتقييم الأسئلة المقالية.'
                  : 'This quiz includes ESSAY questions. Final pass/fail status and certificates are withheld until the instructor completes manual grading.'}
              </p>
              <Link
                href={`/${locale}/clients/courses`}
                className="inline-flex h-10 items-center rounded-cta bg-gold-cta px-6 text-xs font-bold text-ink-onGold"
              >
                {isAr ? 'العودة إلى الكورسات' : 'Back to Courses'}
              </Link>
            </div>
          ) : (
            <div className="text-center space-y-4">
              <motion.div
                initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.55 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING}
                className={`relative mx-auto flex h-14 w-14 items-center justify-center rounded-full border ${
                  result.passed
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-400'
                    : 'border-copper-glow/60 bg-portal-accentSurface text-copper-amber'
                }`}
              >
                {result.passed && !shouldReduceMotion ? (
                  <motion.span
                    aria-hidden="true"
                    initial={{ scale: 0.85, opacity: 0.7 }}
                    animate={{ scale: 1.85, opacity: 0 }}
                    transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                    className="pointer-events-none absolute inset-0 rounded-full border border-emerald-400/70"
                  />
                ) : null}
                {result.passed ? (
                  <Award className="h-7 w-7" />
                ) : (
                  <AlertTriangle className="h-7 w-7" />
                )}
              </motion.div>
              <CertificateBadgeReveal
                delay={0.1}
                sheen={Boolean(result.passed)}
                glow={Boolean(result.passed)}
              >
                <StatusBadge status={result.passed ? 'PASSED' : 'FAILED'} />
              </CertificateBadgeReveal>
              <motion.h2
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  shouldReduceMotion ? { duration: 0 } : { ...CERT_BADGE_SPRING, delay: 0.16 }
                }
                className="text-xl font-bold text-portal-ink"
              >
                {result.passed
                  ? isAr
                    ? 'تهانينا! لقد اجتزت الاختبار بنجاح'
                    : 'Congratulations! You Passed'
                  : isAr
                    ? 'لم يتم اجتياز درجة النجاح في هذه المحاولة'
                    : 'Passing score not reached on this attempt'}
              </motion.h2>
              <motion.p
                initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={
                  shouldReduceMotion ? { duration: 0 } : { ...CERT_BADGE_SPRING, delay: 0.22 }
                }
                dir="ltr"
                className="font-mono text-2xl font-bold text-gold-cta"
              >
                {result.scorePercent ?? 0}% ({result.earnedPoints}/{result.totalPoints})
              </motion.p>

              {result.certificate ? (
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 14, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : { ...CERT_BADGE_SPRING, delay: 0.28 }
                  }
                  className="relative mx-auto max-w-md overflow-hidden rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs space-y-2"
                >
                  {!shouldReduceMotion ? (
                    <motion.span
                      aria-hidden="true"
                      initial={{ x: '-120%', opacity: 0 }}
                      animate={{ x: '220%', opacity: [0, 0.5, 0] }}
                      transition={{ duration: 0.9, delay: 0.44, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-gold-cta/30 to-transparent"
                    />
                  ) : null}
                  <p className="font-bold text-emerald-400 flex items-center justify-center gap-1.5">
                    <AnimatedCheckmark completed pulse delay={0.34} className="h-4 w-4" />
                    <span>{isAr ? 'تم إصدار شهادتك المعتمدة!' : 'Certificate Issued!'}</span>
                  </p>
                  <p dir="ltr" className="font-mono text-portal-ink">
                    {result.certificate.serialCode}
                  </p>
                  <Link
                    href={`/${locale}/clients/certificates`}
                    className="inline-flex h-9 items-center rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
                  >
                    {isAr ? 'عرض وتحميل الشهادة' : 'View Certificate'}
                  </Link>
                </motion.div>
              ) : null}

              {result.explanations && result.explanations.length > 0 ? (
                <CertificateBadgeStaggerGroup
                  className="mt-6 space-y-2.5 text-start border-t border-portal-border pt-5"
                  staggerStep={0.055}
                  delayChildren={0.28}
                >
                  <h3 className="text-xs font-bold text-portal-ink">
                    {isAr ? 'الشروح وملاحظات المحاضر' : 'Explanations & Instructor Feedback'}
                  </h3>
                  {result.explanations.map((exp, idx) => (
                    <motion.div
                      key={exp.questionId}
                      variants={{
                        hidden: { opacity: 0, y: 10, scale: 0.99 },
                        visible: {
                          opacity: 1,
                          y: 0,
                          scale: 1,
                          transition: shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING,
                        },
                      }}
                      className="rounded-lg border border-portal-border bg-portal-elevated p-3 text-xs space-y-1"
                    >
                      <p className="font-semibold text-gold-cta">#{idx + 1}</p>
                      <p className="text-portal-secondary">
                        {isAr ? exp.explanationAr : exp.explanationEn}
                      </p>
                      {exp.instructorFeedback ? (
                        <p className="text-emerald-400 pt-1">
                          {isAr ? 'ملاحظة المحاضر: ' : 'Instructor Feedback: '}
                          {exp.instructorFeedback}
                        </p>
                      ) : null}
                    </motion.div>
                  ))}
                </CertificateBadgeStaggerGroup>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      {/* Active Questions Form */}
      {attempt && !result ? (
        <div className="space-y-5">
          <div className="rounded-card border border-copper-core/40 bg-portal-accentSurface px-4 py-3 text-xs text-portal-ink flex flex-wrap items-center justify-between gap-2">
            <span>
              {isAr
                ? `المحاولة رقم #${attempt.attemptNumber} • درجة النجاح المطلوبة: ${attempt.passScorePercent}%`
                : `Attempt #${attempt.attemptNumber} • Passing score: ${attempt.passScorePercent}%`}
            </span>
            <span className="text-portal-muted">
              {isAr ? 'يتم حفظ المسودة محلياً تلقائياً' : 'Draft auto-saved locally'}
            </span>
          </div>

          {attempt.questions.map((q, idx) => {
            const isMulti = q.questionType === 'MULTIPLE_CHOICE';
            const isEssay = q.questionType === 'ESSAY';
            const chosen = selectedOptions[q.id] ?? [];

            return (
              <section
                key={q.id}
                className="rounded-card border border-portal-border bg-portal-card p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span dir="ltr" className="font-mono text-[11px] font-bold text-copper-amber">
                      Q{idx + 1} • {q.questionType}
                    </span>
                    <h3 className="text-sm font-bold text-portal-ink leading-relaxed">
                      {isAr ? q.promptAr : q.promptEn}
                    </h3>
                  </div>
                  <span dir="ltr" className="shrink-0 rounded border border-portal-border bg-portal-elevated px-2 py-0.5 font-mono text-[10px] font-semibold text-gold-cta">
                    {q.points} pt
                  </span>
                </div>

                {isEssay ? (
                  <div className="space-y-1.5">
                    <textarea
                      rows={5}
                      maxLength={10000}
                      value={essayAnswers[q.id] ?? ''}
                      onChange={(e) =>
                        setEssayAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder={
                        isAr
                          ? 'اكتب إجابتك المقالية بوضوح وتفصيل (سيقوم المحاضر بمراجعتها يدوياً)...'
                          : 'Write your detailed essay response (graded manually by the instructor)...'
                      }
                      className="w-full resize-y rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none leading-relaxed"
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    {q.options.map((opt) => {
                      const active = chosen.includes(opt.id);
                      return (
                        <label
                          key={opt.id}
                          className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-xs transition-colors ${
                            active
                              ? 'border-gold-cta bg-portal-accentSurface text-portal-ink font-semibold'
                              : 'border-portal-border bg-portal-elevated text-portal-secondary hover:border-copper-core/60'
                          }`}
                        >
                          <input
                            type={isMulti ? 'checkbox' : 'radio'}
                            name={`q-${q.id}`}
                            checked={active}
                            onChange={() => toggleOption(q.id, opt.id, isMulti)}
                            className="h-4 w-4 accent-[#F5C400]"
                          />
                          <span>{isAr ? opt.labelAr : opt.labelEn}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="inline-flex h-11 items-center gap-2 rounded-cta bg-gold-cta px-8 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{isAr ? 'تسليم الإجابات نهائياً' : 'Submit Attempt'}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
