'use client';

import React, { useCallback, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { administrationApi } from '@/portals/administration/api';
import { useLocale } from '@/lib/i18n/locale-context';
import {
  ActionButton,
  EmptyState,
  ListSkeleton,
  PortalCard,
  PortalInput,
  PortalModal,
  PortalTable,
  ProblemAlert,
} from '@/components/ui/StateBlocks';
import { Award, FileText, HelpCircle, RefreshCw } from 'lucide-react';

interface PendingQuizAttemptRow {
  id: string;
  attemptNumber: number;
  status: string;
  submittedAt: string | null;
  totalPoints: number;
  user: { id: string; academyId: string; shortName: string };
  quiz: {
    id: string;
    titleAr: string;
    titleEn: string;
    passScorePercent: number;
    course: { id: string; slug: string; titleAr: string; titleEn: string };
  };
}

interface ReviewEssayItem {
  questionId: string;
  questionType: 'MCQ' | 'MULTI_SELECT' | 'TRUE_FALSE' | 'ESSAY';
  promptAr: string;
  promptEn: string;
  maxPoints: number;
  essayResponse: string | null;
  awardedPoints: number;
  instructorFeedback: string | null;
}

interface AttemptReviewDetail {
  attemptId: string;
  status: string;
  submittedAt: string | null;
  student: { id: string; academyId: string; fullName: string; shortName: string };
  quiz: { id: string; titleAr: string; titleEn: string; passScorePercent: number };
  items: ReviewEssayItem[];
}

export default function AdminQuizzesPage() {
  const { locale } = useLocale();
  const [pendingAttempts, setPendingAttempts] = useState<PendingQuizAttemptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [gradeModalOpen, setGradeModalOpen] = useState(false);
  const [reviewDetail, setReviewDetail] = useState<AttemptReviewDetail | null>(null);
  const [loadingReview, setLoadingReview] = useState(false);
  const [gradesByQuestion, setGradesByQuestion] = useState<
    Record<string, { awardedPoints: number; instructorFeedback: string }>
  >({});
  const [isPending, startTransition] = useTransition();

  const fetchQuizzesData = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await administrationApi.listPendingQuizReviews({ page: 1, limit: 25 });
      setPendingAttempts(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      setError(err);
      setPendingAttempts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchQuizzesData();
  }, [fetchQuizzesData]);

  const handleOpenGradeModal = async (attemptId: string) => {
    setError(null);
    setReviewDetail(null);
    setGradesByQuestion({});
    setGradeModalOpen(true);
    setLoadingReview(true);
    try {
      const detail = await administrationApi.getQuizAttemptReview(attemptId);
      setReviewDetail(detail);
      const initialGrades: Record<string, { awardedPoints: number; instructorFeedback: string }> = {};
      for (const item of detail.items.filter((q) => q.questionType === 'ESSAY')) {
        initialGrades[item.questionId] = {
          awardedPoints: item.awardedPoints ?? item.maxPoints,
          instructorFeedback: item.instructorFeedback ?? '',
        };
      }
      setGradesByQuestion(initialGrades);
    } catch (err) {
      setError(err);
      setGradeModalOpen(false);
    } finally {
      setLoadingReview(false);
    }
  };

  const handleGradeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewDetail) return;
    const essayItems = reviewDetail.items.filter((q) => q.questionType === 'ESSAY');
    if (essayItems.length === 0) return;

    startTransition(async () => {
      try {
        await administrationApi.gradeQuizAttempt(reviewDetail.attemptId, {
          grades: essayItems.map((item) => {
            const entry = gradesByQuestion[item.questionId];
            const clampedPoints = Math.max(
              0,
              Math.min(item.maxPoints, Math.round(entry?.awardedPoints ?? 0)),
            );
            return {
              questionId: item.questionId,
              awardedPoints: clampedPoints,
              ...(entry?.instructorFeedback.trim()
                ? { instructorFeedback: entry.instructorFeedback.trim() }
                : {}),
            };
          }),
        });
        setGradeModalOpen(false);
        setReviewDetail(null);
        await fetchQuizzesData();
      } catch (err) {
        setError(err);
      }
    });
  };

  const essayItems = reviewDetail?.items.filter((item) => item.questionType === 'ESSAY') ?? [];

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-ink flex items-center gap-2">
            <HelpCircle className="w-6 h-6 text-amber-500" />
            إدارة الاختبارات والتصحيح المقالي (Quizzes &amp; Essay Grading)
          </h1>
          <p className="text-sm text-portal-secondary mt-1">
            مراجعة واعتماد محاولات الطلاب المنتظرة للتصحيح اليدوي وإصدار الشهادات تلقائياً عند اجتياز درجة النجاح.
          </p>
        </div>

        <ActionButton variant="secondary" onClick={() => void fetchQuizzesData()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 me-1.5 ${loading ? 'animate-spin' : ''}`} />
          تحديث القائمة
        </ActionButton>
      </div>

      {error ? <ProblemAlert error={error} onRetry={() => void fetchQuizzesData()} /> : null}

      <PortalCard className="p-6 space-y-4">
        <h2 className="text-lg font-bold text-portal-ink flex items-center gap-2">
          <FileText className="w-5 h-5 text-amber-500" />
          المحاولات المعلقة بانتظار تصحيح المقال ({pendingAttempts.length})
        </h2>

        {loading ? (
          <ListSkeleton rows={3} />
        ) : pendingAttempts.length === 0 ? (
          <EmptyState
            title="لا توجد محاولات مقالية معلقة"
            description="جميع محاولات الاختبارات الحالية تم تصحيحها أو لا توجد إجابات مقالية بانتظار المراجعة."
          />
        ) : (
          <PortalTable
            headers={['الطالب', 'الاختبار', 'الكورس', 'تاريخ التقديم', 'الإجراءات']}
          >
            {pendingAttempts.map((att) => (
              <tr key={att.id} className="border-b border-portal-border hover:bg-portal-elevated/60 transition-colors">
                <td className="py-3 px-4 font-medium text-portal-ink text-xs">
                  {att.user?.id ? (
                    <Link
                      href={`/${locale}/administration/users/${att.user.id}`}
                      className="hover:text-gold-cta hover:underline"
                    >
                      {att.user?.shortName || '—'}
                    </Link>
                  ) : (
                    <div>{att.user?.shortName || '—'}</div>
                  )}
                  <div dir="ltr" className="text-portal-muted text-[11px] font-mono">
                    {att.user?.academyId}
                  </div>
                </td>
                <td className="py-3 px-4 text-xs text-portal-ink">
                  {att.quiz?.titleAr || att.quiz?.titleEn}
                </td>
                <td className="py-3 px-4 text-xs text-portal-secondary">
                  {att.quiz?.course?.titleAr || att.quiz?.course?.titleEn}
                </td>
                <td dir="ltr" className="py-3 px-4 font-mono text-xs text-portal-muted">
                  {att.submittedAt ? new Date(att.submittedAt).toLocaleString('en-US') : '—'}
                </td>
                <td className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => void handleOpenGradeModal(att.id)}
                    className="px-3 py-1 text-xs font-semibold rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors flex items-center gap-1"
                  >
                    <Award className="w-3.5 h-3.5" />
                    تصحيح وإصدار الشهادة
                  </button>
                </td>
              </tr>
            ))}
          </PortalTable>
        )}
      </PortalCard>

      <PortalModal
        isOpen={gradeModalOpen}
        onClose={() => setGradeModalOpen(false)}
        title="تصحيح الأسئلة المقالية واعتماد الدرجة"
        maxWidthClass="max-w-2xl"
      >
        {loadingReview ? (
          <ListSkeleton rows={2} />
        ) : reviewDetail ? (
          <form onSubmit={handleGradeSubmit} className="space-y-4">
            <div className="rounded-lg border border-portal-border bg-portal-elevated p-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-portal-ink">
                الطالب:{' '}
                {reviewDetail.student.id ? (
                  <Link
                    href={`/${locale}/administration/users/${reviewDetail.student.id}`}
                    className="hover:text-gold-cta hover:underline"
                  >
                    {reviewDetail.student.fullName}
                  </Link>
                ) : (
                  reviewDetail.student.fullName
                )}
              </span>
              <span dir="ltr" className="font-mono text-portal-muted">
                {reviewDetail.student.academyId}
              </span>
            </div>

            {essayItems.length === 0 ? (
              <EmptyState
                title="لا توجد أسئلة مقالية"
                description="لم يتم العثور على أسئلة مقالية داخل هذه المحاولة."
              />
            ) : (
              <div className="space-y-4">
                {essayItems.map((item, idx) => {
                  const current = gradesByQuestion[item.questionId] ?? {
                    awardedPoints: item.maxPoints,
                    instructorFeedback: '',
                  };
                  return (
                    <div
                      key={item.questionId}
                      className="rounded-lg border border-portal-border bg-portal-elevated/50 p-3.5 space-y-3 text-xs"
                    >
                      <div className="font-bold text-portal-ink">
                        سؤال {idx + 1}: {item.promptAr || item.promptEn}
                      </div>
                      <div className="text-portal-secondary bg-portal-card p-2.5 rounded border border-portal-border whitespace-pre-wrap">
                        {item.essayResponse || 'لا توجد إجابة مسجلة'}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-portal-muted mb-1">
                            الدرجة المستحقة (من {item.maxPoints})
                          </label>
                          <PortalInput
                            type="number"
                            min={0}
                            max={item.maxPoints}
                            value={current.awardedPoints}
                            onChange={(e) =>
                              setGradesByQuestion((prev) => ({
                                ...prev,
                                [item.questionId]: {
                                  ...current,
                                  awardedPoints: Number(e.target.value),
                                },
                              }))
                            }
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-portal-muted mb-1">
                            ملاحظات المصحح
                          </label>
                          <PortalInput
                            value={current.instructorFeedback}
                            onChange={(e) =>
                              setGradesByQuestion((prev) => ({
                                ...prev,
                                [item.questionId]: {
                                  ...current,
                                  instructorFeedback: e.target.value,
                                },
                              }))
                            }
                            placeholder="أداء ممتاز واستدلال سليم..."
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <ActionButton variant="secondary" onClick={() => setGradeModalOpen(false)}>
                إلغاء
              </ActionButton>
              <ActionButton
                variant="gold"
                type="submit"
                disabled={isPending || essayItems.length === 0}
              >
                {isPending ? 'جاري الاعتماد...' : 'اعتماد الدرجة وإصدار الشهادة تلقائياً'}
              </ActionButton>
            </div>
          </form>
        ) : null}
      </PortalModal>
    </div>
  );
}
