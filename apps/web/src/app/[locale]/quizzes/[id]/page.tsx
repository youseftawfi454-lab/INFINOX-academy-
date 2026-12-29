'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertTriangle,
  Award,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Play,
  Send,
  XCircle,
} from 'lucide-react';
import { quizzesApi } from '@/lib/api/services';
import type { QuizStartResponse, QuizSubmitResponse } from '@/lib/api/types';
import { useRequireAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { ProblemAlert } from '@/components/ui/StateBlocks';

function formatCountdown(remainingSeconds: number): string {
  const safe = Math.max(0, Math.floor(remainingSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function QuizAttemptPage() {
  const params = useParams<{ locale: string; id: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const quizId = params?.id ?? '';
  const { messages, dir } = useLocale();
  const auth = useRequireAuth({ locale, requireMfaForStaff: false });

  const [stage, setStage] = useState<'intro' | 'active' | 'result'>('intro');
  const [attempt, setAttempt] = useState<QuizStartResponse | null>(null);
  const [result, setResult] = useState<QuizSubmitResponse | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);

  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const autoSubmittedRef = useRef(false);

  const draftStorageKey = attempt ? `infinox_quiz_draft_${attempt.attemptId}` : null;

  const handleSubmit = useCallback(async () => {
    if (!attempt || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const payload = attempt.questions.map((q) => ({
        questionId: q.id,
        selectedOptionIds: answers[q.id] ?? [],
      }));
      const graded = await quizzesApi.submit(attempt.attemptId, payload);
      setResult(graded);
      setStage('result');
      if (draftStorageKey) {
        try {
          window.sessionStorage.removeItem(draftStorageKey);
        } catch {
          // Ignore storage error.
        }
      }
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  }, [attempt, answers, draftStorageKey, submitting]);

  const handleStart = async () => {
    setError(null);
    setStarting(true);
    autoSubmittedRef.current = false;
    try {
      const started = await quizzesApi.start(quizId);
      setAttempt(started);
      setCurrentIndex(0);
      setAnswers({});
      setResult(null);

      try {
        const savedDraft = window.sessionStorage.getItem(`infinox_quiz_draft_${started.attemptId}`);
        if (savedDraft) {
          setAnswers(JSON.parse(savedDraft) as Record<string, string[]>);
        }
      } catch {
        // Ignore corrupt draft.
      }

      const deadlineMs = Date.parse(started.deadlineAt);
      setRemainingSeconds(Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000)));
      setStage('active');
    } catch (err) {
      setError(err);
    } finally {
      setStarting(false);
    }
  };

  // Auto-save draft answers locally during active attempt.
  useEffect(() => {
    if (stage !== 'active' || !draftStorageKey) return;
    try {
      window.sessionStorage.setItem(draftStorageKey, JSON.stringify(answers));
    } catch {
      // Ignore quota errors.
    }
  }, [stage, draftStorageKey, answers]);

  // Warn before accidentally closing/refreshing active attempt.
  useEffect(() => {
    if (stage !== 'active') return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [stage]);

  // Server-synchronized countdown timer with automatic submit on expiry.
  useEffect(() => {
    if (stage !== 'active' || !attempt) return;
    const deadlineMs = Date.parse(attempt.deadlineAt);

    const timer = window.setInterval(() => {
      const diff = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
      setRemainingSeconds(diff);
      if (diff <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        window.clearInterval(timer);
        void handleSubmit();
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [stage, attempt, handleSubmit]);

  const currentQuestion = useMemo(() => {
    if (!attempt) return null;
    return attempt.questions[currentIndex] ?? null;
  }, [attempt, currentIndex]);

  const toggleOption = (questionId: string, optionId: string, isMultiple: boolean) => {
    setAnswers((prev) => {
      const current = prev[questionId] ?? [];
      if (isMultiple) {
        const next = current.includes(optionId)
          ? current.filter((id) => id !== optionId)
          : [...current, optionId];
        return { ...prev, [questionId]: next };
      }
      return { ...prev, [questionId]: [optionId] };
    });
  };

  if (auth.loading || !auth.user) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <div className="h-72 animate-pulse rounded-card border border-line-dark bg-surface-card" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <ProblemAlert error={error} />

      {/* INTRO STAGE */}
      {stage === 'intro' ? (
        <section className="rounded-card border border-line-dark bg-[radial-gradient(circle_at_50%_0%,rgba(255,106,0,0.22),rgba(10,10,10,0.96)_60%)] p-6 sm:p-10 text-center space-y-6">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-gold-cta/50 bg-gold-cta/10 text-gold-cta">
            <Award className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-white sm:text-3xl">{messages.quiz.introTitle}</h1>
            <p className="mx-auto max-w-xl text-sm text-ink-secondary">{messages.quiz.introSubtitle}</p>
          </div>

          <div className="mx-auto grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-line-dark bg-black/70 p-4">
              <p className="text-[11px] text-ink-muted">{messages.quiz.ruleTimerLabel}</p>
              <p className="mt-1 text-sm font-bold text-white">{messages.quiz.ruleTimerValue}</p>
            </div>
            <div className="rounded-lg border border-line-dark bg-black/70 p-4">
              <p className="text-[11px] text-ink-muted">{messages.quiz.rulePassLabel}</p>
              <p className="mt-1 text-sm font-bold text-gold-cta">{messages.quiz.rulePassValue}</p>
            </div>
            <div className="rounded-lg border border-line-dark bg-black/70 p-4">
              <p className="text-[11px] text-ink-muted">{messages.quiz.ruleAttemptsLabel}</p>
              <p className="mt-1 text-sm font-bold text-white">{messages.quiz.ruleAttemptsValue}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={starting}
            onClick={() => void handleStart()}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-cta bg-gold-cta px-8 text-sm font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
          >
            {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span>{messages.quiz.startButton}</span>
          </button>
        </section>
      ) : null}

      {/* ACTIVE STAGE */}
      {stage === 'active' && attempt && currentQuestion ? (
        <div className="space-y-5">
          {/* Timer Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line-dark bg-[#0e0e0e] px-5 py-4">
            <div className="space-y-0.5">
              <p className="text-xs text-ink-muted">
                {messages.quiz.attemptLabel} <span dir="ltr">#{attempt.attemptNumber}</span>
              </p>
              <p className="text-sm font-bold text-white">
                {messages.quiz.questionLabel}{' '}
                <span dir="ltr">
                  {currentIndex + 1} / {attempt.questions.length}
                </span>
              </p>
            </div>

            <div
              dir="ltr"
              className={`inline-flex items-center gap-2 rounded-cta border px-4 py-2 font-mono text-base font-bold ${
                remainingSeconds <= 60
                  ? 'border-copper-glow bg-copper-deep/40 text-copper-amber animate-pulse'
                  : 'border-gold-cta/50 bg-black text-gold-cta'
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatCountdown(remainingSeconds)}</span>
            </div>
          </div>

          {/* Question Navigator Dots */}
          <div className="flex flex-wrap gap-2">
            {attempt.questions.map((q, idx) => {
              const answered = (answers[q.id]?.length ?? 0) > 0;
              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-9 w-9 rounded-cta border font-mono text-xs font-bold transition-colors ${
                    isCurrent
                      ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                      : answered
                        ? 'border-emerald-500/50 bg-emerald-950/30 text-emerald-300'
                        : 'border-line-dark bg-black text-ink-muted hover:border-copper-core'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* Active Question Card */}
          <div className="rounded-card border border-line-dark bg-[#0e0e0e] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold leading-relaxed text-white">
                {locale === 'ar' ? currentQuestion.promptAr : currentQuestion.promptEn}
              </h2>
              <span className="shrink-0 rounded border border-copper-core/50 bg-copper-deep/20 px-2.5 py-0.5 text-[11px] font-semibold text-copper-amber">
                <span dir="ltr">{currentQuestion.points}</span> {messages.quiz.pointsLabel}
              </span>
            </div>

            {currentQuestion.questionType === 'MULTIPLE_CHOICE' ? (
              <p className="text-xs text-gold-cta">{messages.quiz.multiSelectHint}</p>
            ) : null}

            <div className="space-y-2.5">
              {currentQuestion.options.map((opt) => {
                const selected = (answers[currentQuestion.id] ?? []).includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      toggleOption(
                        currentQuestion.id,
                        opt.id,
                        currentQuestion.questionType === 'MULTIPLE_CHOICE',
                      )
                    }
                    className={`flex w-full items-center gap-3 rounded-lg border px-4 py-3.5 text-start text-sm transition-colors ${
                      selected
                        ? 'border-gold-cta bg-gold-cta/12 text-white'
                        : 'border-line-dark bg-black text-ink-secondary hover:border-copper-core hover:text-white'
                    }`}
                  >
                    <span
                      className={`h-4 w-4 shrink-0 rounded-full border-2 ${
                        selected ? 'border-gold-cta bg-gold-cta' : 'border-ink-muted'
                      }`}
                    />
                    <span>{locale === 'ar' ? opt.labelAr : opt.labelEn}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-dark pt-5">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="inline-flex h-10 items-center gap-1 rounded-cta border border-line-dark px-4 text-xs font-semibold text-white disabled:opacity-40 hover:border-gold-cta"
              >
                {dir === 'rtl' ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                <span>{messages.common.previous}</span>
              </button>

              <div className="flex items-center gap-2">
                {currentIndex < attempt.questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIndex((i) => Math.min(attempt.questions.length - 1, i + 1))}
                    className="inline-flex h-10 items-center gap-1 rounded-cta border border-gold-cta px-5 text-xs font-bold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
                  >
                    <span>{messages.common.next}</span>
                    {dir === 'rtl' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSubmit()}
                  className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-6 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  <span>{messages.quiz.submitButton}</span>
                </button>
              </div>
            </div>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-ink-muted">
            <AlertTriangle className="h-3.5 w-3.5 text-copper-amber" />
            <span>{messages.quiz.serverClockNote}</span>
          </p>
        </div>
      ) : null}

      {/* RESULT STAGE */}
      {stage === 'result' && result ? (
        <section className="rounded-card border border-line-dark bg-[#0e0e0e] p-6 sm:p-10 text-center space-y-6">
          {result.passed ? (
            <div className="flex justify-center">
              <AnimatedCheckmark completed pulse className="h-14 w-14 text-emerald-400" strokeWidth={1.8} />
            </div>
          ) : (
            <XCircle className="mx-auto h-14 w-14 text-copper-glow" />
          )}

          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              {result.passed ? messages.quiz.passedTitle : messages.quiz.failedTitle}
            </h1>
            <p className="text-sm text-ink-secondary">
              {result.passed ? messages.quiz.passedDesc : messages.quiz.failedDesc}
            </p>
          </div>

          <div className="mx-auto grid max-w-md grid-cols-2 gap-3">
            <div className="rounded-lg border border-line-dark bg-black p-4">
              <p className="text-[11px] text-ink-muted">{messages.quiz.scoreLabel}</p>
              <p dir="ltr" className="mt-1 font-mono text-2xl font-bold text-gold-cta">
                {result.scorePercent}%
              </p>
            </div>
            <div className="rounded-lg border border-line-dark bg-black p-4">
              <p className="text-[11px] text-ink-muted">{messages.quiz.pointsEarnedLabel}</p>
              <p dir="ltr" className="mt-1 font-mono text-2xl font-bold text-white">
                {result.earnedPoints} / {result.totalPoints}
              </p>
            </div>
          </div>

          {result.certificate ? (
            <div className="mx-auto max-w-md rounded-card border border-gold-cta/50 bg-[linear-gradient(135deg,#2a1400_0%,#0f0b06_100%)] p-5 space-y-3">
              <Award className="mx-auto h-8 w-8 text-gold-cta" />
              <p className="text-sm font-bold text-white">{messages.quiz.certificateIssuedTitle}</p>
              <p dir="ltr" className="font-mono text-xs text-gold-cta">
                {result.certificate.serialCode}
              </p>
              <Link
                href={`/${locale}/verify/${encodeURIComponent(result.certificate.serialCode)}`}
                className="inline-flex h-10 items-center justify-center rounded-cta bg-gold-cta px-6 text-xs font-bold text-ink-onGold"
              >
                {messages.quiz.viewCertificateButton}
              </Link>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {!result.passed ? (
              <button
                type="button"
                onClick={() => {
                  setStage('intro');
                  setResult(null);
                  setAttempt(null);
                }}
                className="inline-flex h-11 items-center rounded-cta bg-gold-cta px-6 text-sm font-bold text-ink-onGold"
              >
                {messages.quiz.retakeButton}
              </button>
            ) : null}
            <Link
              href={`/${locale}/courses`}
              className="inline-flex h-11 items-center rounded-cta border border-line-dark px-6 text-sm font-semibold text-white hover:border-gold-cta"
            >
              {messages.courses.backToCatalog}
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
