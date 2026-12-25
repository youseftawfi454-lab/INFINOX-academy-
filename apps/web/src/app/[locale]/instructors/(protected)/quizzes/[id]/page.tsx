'q-disable-ssr';
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { instructorsApi } from '@/portals/instructors/api';
import type {
  InstructorQuizDetailRecord,
  InstructorQuizQuestionRecord,
} from '@/portals/instructors/types';
import {
  ActionButton,
  StatusBadge,
  PortalCard,
  PortalInput,
  PortalModal,
} from '@/components/ui/StateBlocks';
import {
  ClipboardCheck,
  Plus,
  ArrowRight,
  HelpCircle,
  CheckCircle2,
  Trash2,
  Settings2,
  Sliders,
  Check,
  FileEdit,
  AlertCircle,
} from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';

export default function InstructorQuizDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { locale } = useLocale();
  const quizId = params?.id as string;

  const [quiz, setQuiz] = useState<InstructorQuizDetailRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Settings Edit Modal
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [passingScorePct, setPassingScorePct] = useState(70);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleChoices, setShuffleChoices] = useState(true);
  const [isPendingSettings, startSettingsTransition] = useTransition();

  // Add Question Modal
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [questionType, setQuestionType] = useState<
    'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'ESSAY'
  >('SINGLE_CHOICE');
  const [questionAr, setQuestionAr] = useState('');
  const [questionEn, setQuestionEn] = useState('');
  const [maxScore, setMaxScore] = useState(10);
  const [options, setOptions] = useState<
    Array<{ id: string; textAr: string; textEn: string; isCorrect: boolean }>
  >([
    { id: 'opt-1', textAr: '', textEn: '', isCorrect: true },
    { id: 'opt-2', textAr: '', textEn: '', isCorrect: false },
    { id: 'opt-3', textAr: '', textEn: '', isCorrect: false },
    { id: 'opt-4', textAr: '', textEn: '', isCorrect: false },
  ]);
  const [isPendingQuestion, startQuestionTransition] = useTransition();

  const fetchQuiz = () => {
    if (!quizId) return;
    instructorsApi
      .getQuizDetail(quizId)
      .then((res) => {
        setQuiz(res);
        if (res) {
          setDurationMinutes(res.durationMinutes || 30);
          setPassingScorePct(res.passingScorePct || 70);
          setMaxAttempts(res.maxAttempts || 3);
          setShuffleQuestions(res.shuffleQuestions ?? true);
          setShuffleChoices(res.shuffleChoices ?? true);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات بنك أسئلة الاختبار.');
      });
  };

  useEffect(() => {
    fetchQuiz();
  }, [quizId]);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    startSettingsTransition(async () => {
      try {
        await instructorsApi.updateQuiz(quizId, {
          durationMinutes,
          passingScorePct,
          maxAttempts,
          shuffleQuestions,
          shuffleChoices,
        });
        setSettingsModalOpen(false);
        setSuccessMessage('تم تحديث إعدادات ومعايير الاختبار بنجاح.');
        fetchQuiz();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل حفظ إعدادات الاختبار.');
      }
    });
  };

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionAr.trim() || !questionEn.trim()) return;

    let finalOptions: any = undefined;
    if (questionType === 'SINGLE_CHOICE' || questionType === 'MULTIPLE_CHOICE') {
      const validOptions = options.filter(
        (o) => o.textAr.trim().length > 0 && o.textEn.trim().length > 0,
      );
      if (validOptions.length < 2) {
        setError('يرجى إضافة خيارين على الأقل للأسئلة متعددة الخيارات.');
        return;
      }
      if (!validOptions.some((o) => o.isCorrect)) {
        setError('يجب تحديد خيار صحيح واحد على الأقل.');
        return;
      }
      finalOptions = validOptions;
    } else if (questionType === 'TRUE_FALSE') {
      finalOptions = options.slice(0, 2);
    }

    startQuestionTransition(async () => {
      try {
        await instructorsApi.addQuizQuestion(quizId, {
          type: questionType,
          questionAr: questionAr.trim(),
          questionEn: questionEn.trim(),
          maxScore,
          optionsJson: finalOptions,
          orderIndex: (quiz?.questions?.length || 0) + 1,
        });

        setQuestionModalOpen(false);
        setQuestionAr('');
        setQuestionEn('');
        setMaxScore(10);
        setOptions([
          { id: 'opt-1', textAr: '', textEn: '', isCorrect: true },
          { id: 'opt-2', textAr: '', textEn: '', isCorrect: false },
          { id: 'opt-3', textAr: '', textEn: '', isCorrect: false },
          { id: 'opt-4', textAr: '', textEn: '', isCorrect: false },
        ]);
        setSuccessMessage('تمت إضافة السؤال بنجاح إلى بنك أسئلة الاختبار.');
        fetchQuiz();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل إضافة السؤال.');
      }
    });
  };

  const handleDeleteQuestion = async (questionId: string) => {
    if (!confirm('هل أنت متأكد من حذف هذا السؤال من الاختبار؟')) return;
    try {
      await instructorsApi.deleteQuizQuestion(quizId, questionId);
      setSuccessMessage('تم حذف السؤال بنجاح.');
      fetchQuiz();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل حذف السؤال.');
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <button
            onClick={() => router.push(`/${locale}/instructors/quizzes`)}
            className="text-xs text-portal-muted hover:text-portal-text flex items-center gap-1 mb-2 transition-colors"
          >
            <ArrowRight className="w-3.5 h-3.5" /> العودة لإدارة الاختبارات
          </button>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-amber-500" />
            {quiz?.titleAr || 'منشئ وبنك أسئلة الاختبار الأكاديمي'}
          </h1>
          <p className="text-sm text-portal-muted mt-1 ltr-code">
            {quiz?.titleEn || 'Quiz Questions & Rubric Builder'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ActionButton variant="secondary" onClick={() => setSettingsModalOpen(true)}>
            <Settings2 className="w-4 h-4 ml-1" />
            إعدادات الاختبار
          </ActionButton>
          <ActionButton variant="gold" onClick={() => setQuestionModalOpen(true)}>
            <Plus className="w-4 h-4 ml-1" />
            إضافة سؤال جديد
          </ActionButton>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-xs font-bold text-red-400">
            إغلاق
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4" /> {successMessage}
          </span>
          <button onClick={() => setSuccessMessage(null)} className="text-xs font-bold text-emerald-400">
            إغلاق
          </button>
        </div>
      )}

      {/* Quiz Metrics Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <PortalCard className="p-4 space-y-1">
          <span className="text-xs text-portal-muted font-medium">المدة المحددة</span>
          <p className="text-lg font-bold text-portal-text ltr-code">
            {quiz?.durationMinutes ?? durationMinutes} min
          </p>
        </PortalCard>
        <PortalCard className="p-4 space-y-1">
          <span className="text-xs text-portal-muted font-medium">نسبة النجاح</span>
          <p className="text-lg font-bold text-amber-400 ltr-code">
            {quiz?.passingScorePct ?? passingScorePct}%
          </p>
        </PortalCard>
        <PortalCard className="p-4 space-y-1">
          <span className="text-xs text-portal-muted font-medium">المحاولات المسموحة</span>
          <p className="text-lg font-bold text-portal-text ltr-code">
            {quiz?.maxAttempts ?? maxAttempts}
          </p>
        </PortalCard>
        <PortalCard className="p-4 space-y-1">
          <span className="text-xs text-portal-muted font-medium">إجمالي الأسئلة</span>
          <p className="text-lg font-bold text-emerald-400 ltr-code">
            {quiz?.questions?.length || 0}
          </p>
        </PortalCard>
      </div>

      {/* Questions List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-amber-500" />
            بنك الأسئلة المعتمدة في هذا الاختبار
          </h2>
          <span className="text-xs text-portal-muted">
            الدرجة الكلية:{' '}
            <strong className="text-portal-text ltr-code">
              {quiz?.questions?.reduce((acc, q) => acc + (q.maxScore || 0), 0) || 0}
            </strong>
          </span>
        </div>

        {(!quiz?.questions || quiz.questions.length === 0) ? (
          <PortalCard className="p-8 text-center text-portal-muted">
            <HelpCircle className="w-8 h-8 text-amber-500 mx-auto mb-2 opacity-60" />
            <p className="text-sm font-semibold text-portal-text">لا توجد أسئلة مضافة في هذا الاختبار بعد.</p>
            <p className="text-xs mt-1">ابدأ بإضافة أسئلة اختيار من متعدد، صح وخطأ، أو أسئلة مقالية تحليلية.</p>
            <div className="mt-4">
              <ActionButton variant="gold" onClick={() => setQuestionModalOpen(true)}>
                <Plus className="w-4 h-4 ml-1" /> إضافة أول سؤال
              </ActionButton>
            </div>
          </PortalCard>
        ) : (
          quiz.questions.map((question, qIdx) => (
            <PortalCard key={question.id} className="p-5 space-y-3 border-portal-border/60">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-portal-border pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-amber-500 ltr-code">Q{qIdx + 1}</span>
                    <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-portal-elevated text-portal-muted">
                      {question.type === 'SINGLE_CHOICE'
                        ? 'اختيار فردي'
                        : question.type === 'MULTIPLE_CHOICE'
                          ? 'اختيار متعدد'
                          : question.type === 'TRUE_FALSE'
                            ? 'صح أو خطأ'
                            : 'سؤال مقالي (تصحيح يدوي)'}
                    </span>
                    <span className="text-xs text-portal-muted ltr-code">
                      [{question.maxScore} درجات]
                    </span>
                  </div>
                  <h3 className="font-bold text-portal-text text-sm mt-1">{question.questionAr}</h3>
                  <p className="text-xs text-portal-muted ltr-code">{question.questionEn}</p>
                </div>
                <button
                  onClick={() => handleDeleteQuestion(question.id)}
                  className="p-1.5 text-portal-muted hover:text-red-400 transition-colors self-end sm:self-start"
                  title="حذف السؤال"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Options display */}
              {question.optionsJson && question.optionsJson.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {question.optionsJson.map((opt, optIdx) => (
                    <div
                      key={opt.id || optIdx}
                      className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                        opt.isCorrect
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                          : 'bg-portal-card border-portal-border text-portal-text'
                      }`}
                    >
                      <div className="min-w-0 pr-1">
                        <div className="font-semibold">{opt.textAr}</div>
                        <div className="text-[11px] text-portal-muted ltr-code">{opt.textEn}</div>
                      </div>
                      {opt.isCorrect && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 ml-2" />
                      )}
                    </div>
                  ))}
                </div>
              )}

              {question.type === 'ESSAY' && (
                <div className="p-3 rounded-lg bg-portal-card border border-amber-500/20 text-xs text-amber-300 flex items-center gap-2">
                  <FileEdit className="w-4 h-4 shrink-0" />
                  <span>
                    هذا سؤال مقالي حر. ستصل إجابة الطالب مباشرة إلى صفحة التصحيح المقالي للمراجعة ورصد الدرجات وإطلاق الشهادة.
                  </span>
                </div>
              )}
            </PortalCard>
          ))
        )}
      </div>

      {/* Settings Modal */}
      <PortalModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        title="تعديل معايير وإعدادات الاختبار"
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                المدة الزمنية (بالدقائق)
              </label>
              <PortalInput
                type="number"
                min={5}
                max={240}
                required
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                نسبة النجاح المطلوبة (%)
              </label>
              <PortalInput
                type="number"
                min={50}
                max={100}
                required
                value={passingScorePct}
                onChange={(e) => setPassingScorePct(Number(e.target.value))}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              الحد الأقصى للمحاولات
            </label>
            <PortalInput
              type="number"
              min={1}
              max={10}
              required
              value={maxAttempts}
              onChange={(e) => setMaxAttempts(Number(e.target.value))}
            />
          </div>
          <div className="space-y-2 pt-2 border-t border-portal-border">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-portal-text">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="w-4 h-4 accent-amber-500 rounded"
              />
              خلط ترتيب الأسئلة عشوائياً لكل طالب
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-xs text-portal-text">
              <input
                type="checkbox"
                checked={shuffleChoices}
                onChange={(e) => setShuffleChoices(e.target.checked)}
                className="w-4 h-4 accent-amber-500 rounded"
              />
              خلط خيارات الإجابات عشوائياً لكل محاولة
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-3">
            <ActionButton variant="secondary" onClick={() => setSettingsModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPendingSettings}>
              {isPendingSettings ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>

      {/* Add Question Modal */}
      <PortalModal
        isOpen={questionModalOpen}
        onClose={() => setQuestionModalOpen(false)}
        title="إضافة سؤال جديد إلى بنك الاختبار"
      >
        <form onSubmit={handleAddQuestion} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">نوع السؤال</label>
              <select
                value={questionType}
                onChange={(e) => {
                  const t = e.target.value as any;
                  setQuestionType(t);
                  if (t === 'TRUE_FALSE') {
                    setOptions([
                      { id: 'tf-1', textAr: 'صحيح', textEn: 'True', isCorrect: true },
                      { id: 'tf-2', textAr: 'خطأ', textEn: 'False', isCorrect: false },
                    ]);
                  } else if (t === 'SINGLE_CHOICE' || t === 'MULTIPLE_CHOICE') {
                    setOptions([
                      { id: 'opt-1', textAr: '', textEn: '', isCorrect: true },
                      { id: 'opt-2', textAr: '', textEn: '', isCorrect: false },
                      { id: 'opt-3', textAr: '', textEn: '', isCorrect: false },
                      { id: 'opt-4', textAr: '', textEn: '', isCorrect: false },
                    ]);
                  }
                }}
                className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="SINGLE_CHOICE">اختيار من متعدد (إجابة واحدة صحيحة)</option>
                <option value="MULTIPLE_CHOICE">اختيار متعدد (عدة إجابات صحيحة)</option>
                <option value="TRUE_FALSE">صح أو خطأ (True / False)</option>
                <option value="ESSAY">سؤال مقالي تحليلي (Essay Grading)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                الدرجة المخصصة للسؤال
              </label>
              <PortalInput
                type="number"
                min={1}
                max={100}
                required
                value={maxScore}
                onChange={(e) => setMaxScore(Number(e.target.value))}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">نص السؤال (عربي)</label>
            <PortalInput
              required
              value={questionAr}
              onChange={(e) => setQuestionAr(e.target.value)}
              placeholder="مثال: ما هو نموذج الابتلاع البيعي ومتى يتأكد دخوله؟"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">نص السؤال (إنجليزي)</label>
            <PortalInput
              required
              value={questionEn}
              onChange={(e) => setQuestionEn(e.target.value)}
              placeholder="e.g. What defines a Bearish Engulfing pattern and when is entry confirmed?"
            />
          </div>

          {/* Options for Choice Questions */}
          {(questionType === 'SINGLE_CHOICE' || questionType === 'MULTIPLE_CHOICE') && (
            <div className="space-y-3 pt-2 border-t border-portal-border">
              <label className="block text-xs font-bold text-portal-text">خيارات الإجابة:</label>
              {options.map((opt, idx) => (
                <div
                  key={opt.id}
                  className="p-3 rounded-lg border border-portal-border bg-portal-card space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-portal-muted">الخيار {idx + 1}</span>
                    <label className="flex items-center gap-1.5 text-xs text-emerald-400 font-bold cursor-pointer">
                      <input
                        type={questionType === 'SINGLE_CHOICE' ? 'radio' : 'checkbox'}
                        name="correct-option-group"
                        checked={opt.isCorrect}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setOptions((prev) =>
                            prev.map((o, i) => {
                              if (questionType === 'SINGLE_CHOICE') {
                                return { ...o, isCorrect: i === idx };
                              }
                              return i === idx ? { ...o, isCorrect: checked } : o;
                            }),
                          );
                        }}
                        className="w-4 h-4 accent-emerald-500"
                      />
                      إجابة صحيحة
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <PortalInput
                      required
                      placeholder="نص الخيار بالعربية..."
                      value={opt.textAr}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOptions((prev) =>
                          prev.map((o, i) => (i === idx ? { ...o, textAr: val } : o)),
                        );
                      }}
                    />
                    <PortalInput
                      required
                      placeholder="Option text in English..."
                      value={opt.textEn}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOptions((prev) =>
                          prev.map((o, i) => (i === idx ? { ...o, textEn: val } : o)),
                        );
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Options for True/False */}
          {questionType === 'TRUE_FALSE' && (
            <div className="space-y-2 pt-2 border-t border-portal-border">
              <label className="block text-xs font-bold text-portal-text">الإجابة الصحيحة:</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setOptions([
                      { id: 'tf-1', textAr: 'صحيح', textEn: 'True', isCorrect: true },
                      { id: 'tf-2', textAr: 'خطأ', textEn: 'False', isCorrect: false },
                    ])
                  }
                  className={`p-3 rounded-lg border text-xs font-bold transition-colors ${
                    options[0]?.isCorrect
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                      : 'border-portal-border text-portal-muted'
                  }`}
                >
                  صحيح (True)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setOptions([
                      { id: 'tf-1', textAr: 'صحيح', textEn: 'True', isCorrect: false },
                      { id: 'tf-2', textAr: 'خطأ', textEn: 'False', isCorrect: true },
                    ])
                  }
                  className={`p-3 rounded-lg border text-xs font-bold transition-colors ${
                    options[1]?.isCorrect
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                      : 'border-portal-border text-portal-muted'
                  }`}
                >
                  خطأ (False)
                </button>
              </div>
            </div>
          )}

          {questionType === 'ESSAY' && (
            <div className="p-3 rounded-lg bg-portal-card border border-portal-border text-xs text-portal-muted">
              يتيح السؤال المقالي للطالب كتابة تحليل متكامل لاستراتيجية التداول وسيقوم المحاضر بتصحيحه يدوياً وإضافة التغذية الراجعة.
            </div>
          )}

          <div className="flex justify-end gap-3 pt-3">
            <ActionButton variant="secondary" onClick={() => setQuestionModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPendingQuestion}>
              {isPendingQuestion ? 'جاري الإضافة...' : 'إضافة السؤال'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
