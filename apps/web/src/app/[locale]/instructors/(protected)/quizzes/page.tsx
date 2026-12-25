'q-disable-ssr';
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { instructorsApi } from '@/portals/instructors/api';
import type {
  InstructorCourseRecord,
  InstructorQuizDetailRecord,
} from '@/portals/instructors/types';
import {
  ActionButton,
  StatusBadge,
  PortalCard,
  PortalTable,
  PortalInput,
  PortalModal,
} from '@/components/ui/StateBlocks';
import {
  ClipboardCheck,
  Award,
  FileText,
  Plus,
  HelpCircle,
  Sliders,
  BookOpen,
} from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';

export default function InstructorQuizzesPage() {
  const { locale } = useLocale();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<'essays' | 'quizzes'>('essays');
  const [pendingAttempts, setPendingAttempts] = useState<any[]>([]);
  const [quizzes, setQuizzes] = useState<InstructorQuizDetailRecord[]>([]);
  const [courses, setCourses] = useState<InstructorCourseRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Grade Modal
  const [gradeModalOpen, setGradeModalOpen] = useState(false);
  const [selectedAttempt, setSelectedAttempt] = useState<any | null>(null);
  const [scoreAwarded, setScoreAwarded] = useState(10);
  const [feedback, setFeedback] = useState('إجابة مقالية ممتازة ومستدلة بشكل علمي سليم.');
  const [isPendingGrade, startGradeTransition] = useTransition();

  // Create Quiz Modal
  const [createQuizModalOpen, setCreateQuizModalOpen] = useState(false);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [quizTitleAr, setQuizTitleAr] = useState('');
  const [quizTitleEn, setQuizTitleEn] = useState('');
  const [quizDuration, setQuizDuration] = useState(30);
  const [quizPassingPct, setQuizPassingPct] = useState(70);
  const [quizMaxAttempts, setQuizMaxAttempts] = useState(3);
  const [isPendingCreate, startCreateTransition] = useTransition();

  const fetchAttempts = () => {
    instructorsApi
      .listPendingEssayReviews({ page: 1, limit: 25 })
      .then((res) => {
        setPendingAttempts(res?.items || []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'فشل تحميل المحاولات المقالية المعلقة.');
      });
  };

  const fetchQuizzesAndCourses = () => {
    Promise.all([
      instructorsApi.listMyQuizzes ? instructorsApi.listMyQuizzes() : Promise.resolve([]),
      instructorsApi.listMyCourses ? instructorsApi.listMyCourses() : Promise.resolve([]),
    ])
      .then(([qList, cList]) => {
        setQuizzes(qList || []);
        setCourses(cList || []);
        if (cList && cList.length > 0 && !selectedCourseId) {
          setSelectedCourseId(cList[0].id);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'فشل تحميل بيانات الاختبارات والكورسات.');
      });
  };

  useEffect(() => {
    fetchAttempts();
    fetchQuizzesAndCourses();
  }, []);

  const handleGradeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAttempt) return;
    startGradeTransition(async () => {
      try {
        await instructorsApi.gradeQuizAttempt(selectedAttempt.id, {
          grades: [
            {
              questionId: selectedAttempt.essayResponses?.[0]?.questionId || 'q-1',
              scoreAwarded,
              feedback,
            },
          ],
        });
        setGradeModalOpen(false);
        setSelectedAttempt(null);
        fetchAttempts();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل اعتماد درجة السؤال المقالي.');
      }
    });
  };

  const handleCreateQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !quizTitleAr.trim() || !quizTitleEn.trim()) return;

    startCreateTransition(async () => {
      try {
        const created = await instructorsApi.createQuiz({
          courseId: selectedCourseId,
          titleAr: quizTitleAr.trim(),
          titleEn: quizTitleEn.trim(),
          durationMinutes: quizDuration,
          passingScorePct: quizPassingPct,
          maxAttempts: quizMaxAttempts,
          shuffleQuestions: true,
          shuffleChoices: true,
        });
        setCreateQuizModalOpen(false);
        setQuizTitleAr('');
        setQuizTitleEn('');
        if (created?.id) {
          router.push(`/${locale}/instructors/quizzes/${created.id}`);
        } else {
          fetchQuizzesAndCourses();
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل إنشاء الاختبار الأكاديمي.');
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-amber-500" />
            الاختبارات وبنك الأسئلة والتصحيح المقالي (Quizzes & Essay Grading)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            إدارة بنوك أسئلة الكورسات، بناء نماذج الاختبارات، وتصحيح المقالات التحليلية المعلقة وإصدار الشهادات.
          </p>
        </div>
        {activeTab === 'quizzes' && (
          <ActionButton variant="gold" onClick={() => setCreateQuizModalOpen(true)}>
            <Plus className="w-4 h-4 ml-1" />
            إنشاء اختبار جديد
          </ActionButton>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-xs font-bold text-red-400">
            إغلاق
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-portal-border gap-2">
        <button
          onClick={() => setActiveTab('essays')}
          className={`pb-3 px-4 text-xs font-bold transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === 'essays'
              ? 'border-amber-500 text-amber-400'
              : 'border-transparent text-portal-muted hover:text-portal-text'
          }`}
        >
          <Award className="w-4 h-4" />
          المحاولات المقالية بانتظار التصحيح
          {pendingAttempts.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-500/20 text-amber-300 font-bold">
              {pendingAttempts.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('quizzes')}
          className={`pb-3 px-4 text-xs font-bold transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === 'quizzes'
              ? 'border-amber-500 text-amber-400'
              : 'border-transparent text-portal-muted hover:text-portal-text'
          }`}
        >
          <HelpCircle className="w-4 h-4" />
          بنك الاختبارات والأسئلة (Quiz Builder)
          <span className="px-2 py-0.5 rounded-full text-[10px] bg-portal-elevated text-portal-muted font-bold">
            {quizzes.length}
          </span>
        </button>
      </div>

      {/* Tab 1: Pending Essay Reviews */}
      {activeTab === 'essays' && (
        <PortalCard className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-500" />
            قائمة المحاولات بانتظار التصحيح المقالي (PENDING_MANUAL_REVIEW)
          </h2>

          {pendingAttempts.length === 0 ? (
            <div className="py-12 text-center text-portal-muted">
              <Award className="w-8 h-8 text-amber-500 mx-auto mb-2 opacity-50" />
              <p className="text-sm font-semibold text-portal-text">لا توجد محاولات مقالية معلقة حالياً.</p>
              <p className="text-xs mt-1">تم تصحيح كافة إجابات الطلاب بنجاح وإطلاق الشهادات للمجتازين.</p>
            </div>
          ) : (
            <PortalTable
              headers={['الطالب', 'الاختبار', 'الحالة', 'تاريخ التقديم', 'إجراءات التصحيح']}
            >
              {pendingAttempts.map((att) => (
                <tr
                  key={att.id}
                  className="border-b border-portal-border hover:bg-portal-card-hover transition-colors"
                >
                  <td className="py-3 px-4 font-medium text-portal-text text-xs">
                    <div>{att.student?.fullName}</div>
                    <div className="text-portal-muted text-[11px] ltr-code">
                      {att.student?.academyId}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-portal-text">
                    {att.quiz?.titleAr || att.quiz?.titleEn}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status="PENDING" label="بانتظار المراجعة" />
                  </td>
                  <td className="py-3 px-4 ltr-code text-xs text-portal-muted">
                    {new Date(att.submittedAt).toLocaleString('en-US')}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      onClick={() => {
                        setSelectedAttempt(att);
                        setGradeModalOpen(true);
                      }}
                      className="px-3 py-1.5 text-xs font-semibold rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors flex items-center gap-1"
                    >
                      <Award className="w-3.5 h-3.5" /> تصحيح المقال واعتماد الدرجة
                    </button>
                  </td>
                </tr>
              ))}
            </PortalTable>
          )}
        </PortalCard>
      )}

      {/* Tab 2: Quizzes List & Question Builder */}
      {activeTab === 'quizzes' && (
        <PortalCard className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-amber-500" />
              قائمة الاختبارات الأكاديمية التابعة لكورساتك
            </h2>
          </div>

          {quizzes.length === 0 ? (
            <div className="py-12 text-center text-portal-muted">
              <ClipboardCheck className="w-8 h-8 text-amber-500 mx-auto mb-2 opacity-50" />
              <p className="text-sm font-semibold text-portal-text">لم تقم بإنشاء أي اختبارات بعد.</p>
              <p className="text-xs mt-1">ابدأ بإنشاء اختبار أكاديمي وربطه بأحد كورساتك لإضافة بنك الأسئلة.</p>
              <div className="mt-4">
                <ActionButton variant="gold" onClick={() => setCreateQuizModalOpen(true)}>
                  <Plus className="w-4 h-4 ml-1" /> إنشاء أول اختبار
                </ActionButton>
              </div>
            </div>
          ) : (
            <PortalTable
              headers={[
                'عنوان الاختبار',
                'الكورس التابع له',
                'المدة ونسبة النجاح',
                'المحاولات المسموحة',
                'عدد الأسئلة',
                'إجراءات بنك الأسئلة',
              ]}
            >
              {quizzes.map((q) => {
                const c = courses.find((course) => course.id === q.courseId);
                return (
                  <tr
                    key={q.id}
                    className="border-b border-portal-border hover:bg-portal-card-hover transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-portal-text text-xs">
                      <div className="font-bold">{q.titleAr}</div>
                      <div className="text-[11px] text-portal-muted ltr-code">{q.titleEn}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-portal-text">
                      {c ? c.titleAr : q.courseId}
                    </td>
                    <td className="py-3 px-4 text-xs ltr-code">
                      <span className="text-portal-text font-bold">{q.durationMinutes} min</span>
                      <span className="text-portal-muted mx-1.5">•</span>
                      <span className="text-amber-400 font-bold">{q.passingScorePct}%</span>
                    </td>
                    <td className="py-3 px-4 text-xs ltr-code text-portal-muted">
                      {q.maxAttempts} محاولات
                    </td>
                    <td className="py-3 px-4 text-xs ltr-code font-bold text-emerald-400">
                      {q.questions?.length ?? 0} سؤال
                    </td>
                    <td className="py-3 px-4">
                      <button
                        onClick={() => router.push(`/${locale}/instructors/quizzes/${q.id}`)}
                        className="px-3 py-1.5 text-xs font-semibold rounded bg-gold-cta text-ink-onGold hover:bg-gold-hover transition-colors flex items-center gap-1.5 font-bold"
                      >
                        <Sliders className="w-3.5 h-3.5" /> إدارة وبناء الأسئلة
                      </button>
                    </td>
                  </tr>
                );
              })}
            </PortalTable>
          )}
        </PortalCard>
      )}

      {/* Grade Modal */}
      <PortalModal
        isOpen={gradeModalOpen}
        onClose={() => setGradeModalOpen(false)}
        title="تصحيح السؤال المقالي وإصدار النتيجة"
      >
        {selectedAttempt && (
          <form onSubmit={handleGradeSubmit} className="space-y-4">
            <div className="p-3 rounded-lg bg-portal-card border border-portal-border space-y-2 text-xs">
              <div className="font-bold text-portal-text">سؤال الاختبار والإجابة المقدمة من الطالب:</div>
              <div className="text-portal-muted font-semibold">
                {selectedAttempt.essayResponses?.[0]?.questionText}
              </div>
              <div className="text-portal-text bg-portal-bg p-3 rounded border border-portal-border leading-relaxed">
                {selectedAttempt.essayResponses?.[0]?.answerText || 'لا توجد إجابة مسجلة'}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                الدرجة المستحقة (من {selectedAttempt.essayResponses?.[0]?.maxScore || 10})
              </label>
              <PortalInput
                type="number"
                min={0}
                max={selectedAttempt.essayResponses?.[0]?.maxScore || 10}
                value={scoreAwarded}
                onChange={(e) => setScoreAwarded(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                تعقيب وملاحظات المحاضر
              </label>
              <PortalInput
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="إجابة ممتازة وموفقة..."
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <ActionButton variant="secondary" onClick={() => setGradeModalOpen(false)}>
                إلغاء
              </ActionButton>
              <ActionButton variant="gold" type="submit" disabled={isPendingGrade}>
                {isPendingGrade ? 'جاري الاعتماد...' : 'اعتماد الدرجة وإصدار الشهادة تلقائياً'}
              </ActionButton>
            </div>
          </form>
        )}
      </PortalModal>

      {/* Create Quiz Modal */}
      <PortalModal
        isOpen={createQuizModalOpen}
        onClose={() => setCreateQuizModalOpen(false)}
        title="إنشاء اختبار أكاديمي جديد للكورس"
      >
        <form onSubmit={handleCreateQuiz} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-portal-muted mb-1">
              اختر الكورس الأكاديمي التابع له الاختبار
            </label>
            <select
              required
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titleAr} ({c.titleEn})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                عنوان الاختبار (عربي)
              </label>
              <PortalInput
                required
                value={quizTitleAr}
                onChange={(e) => setQuizTitleAr(e.target.value)}
                placeholder="مثال: الاختبار النهائي لاستراتيجيات حركة السعر"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                عنوان الاختبار (إنجليزي)
              </label>
              <PortalInput
                required
                value={quizTitleEn}
                onChange={(e) => setQuizTitleEn(e.target.value)}
                placeholder="Price Action Mastery Final Exam"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                المدة (بالدقائق)
              </label>
              <PortalInput
                type="number"
                min={5}
                max={240}
                required
                value={quizDuration}
                onChange={(e) => setQuizDuration(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                نسبة النجاح (%)
              </label>
              <PortalInput
                type="number"
                min={50}
                max={100}
                required
                value={quizPassingPct}
                onChange={(e) => setQuizPassingPct(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                أقصى محاولات
              </label>
              <PortalInput
                type="number"
                min={1}
                max={10}
                required
                value={quizMaxAttempts}
                onChange={(e) => setQuizMaxAttempts(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3">
            <ActionButton variant="secondary" onClick={() => setCreateQuizModalOpen(false)}>
              إلغاء
            </ActionButton>
            <ActionButton variant="gold" type="submit" disabled={isPendingCreate}>
              {isPendingCreate ? 'جاري الإنشاء...' : 'إنشاء والانتقال لبنك الأسئلة'}
            </ActionButton>
          </div>
        </form>
      </PortalModal>
    </div>
  );
}
