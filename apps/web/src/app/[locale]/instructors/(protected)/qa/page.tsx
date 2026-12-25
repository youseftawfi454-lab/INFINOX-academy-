'q-disable-ssr';
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { instructorsApi } from '@/portals/instructors/api';
import type {
  InstructorCourseRecord,
  StudentQuestionRecord,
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
  MessageSquare,
  Search,
  CheckCircle2,
  Clock,
  Send,
  User,
  BookOpen,
  Check,
  CornerDownLeft,
} from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';

export default function InstructorQAPage() {
  const { locale } = useLocale();
  const [questions, setQuestions] = useState<StudentQuestionRecord[]>([]);
  const [courses, setCourses] = useState<InstructorCourseRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  // Reply Modal
  const [replyModalOpen, setReplyModalOpen] = useState(false);
  const [selectedQuestion, setSelectedQuestion] = useState<StudentQuestionRecord | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isPendingReply, startReplyTransition] = useTransition();

  const fetchQuestions = () => {
    instructorsApi
      .listStudentQuestions({
        courseId: selectedCourseId || undefined,
        status: selectedStatus || undefined,
      })
      .then((res) => {
        setQuestions(res || []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'فشل تحميل أسئلة واستفسارات الطلاب.');
      });
  };

  const fetchCourses = () => {
    instructorsApi
      .listMyCourses()
      .then((res) => {
        setCourses(res || []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchCourses();
  }, []);

  useEffect(() => {
    fetchQuestions();
  }, [selectedCourseId, selectedStatus]);

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuestion || !replyText.trim()) return;

    startReplyTransition(async () => {
      try {
        await instructorsApi.replyStudentQuestion(selectedQuestion.id, {
          answerText: replyText.trim(),
        });
        setReplyModalOpen(false);
        setSelectedQuestion(null);
        setReplyText('');
        setSuccessMessage('تم إرسال الرد الأكاديمي إلى الطالب وإشعاره بنجاح.');
        fetchQuestions();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل إرسال الرد على السؤال.');
      }
    });
  };

  const handleResolveQuestion = async (questionId: string) => {
    try {
      await instructorsApi.resolveStudentQuestion(questionId);
      setSuccessMessage('تم تحديد الاستفسار كمكتمل ومغلق بنجاح.');
      fetchQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل تحديث حالة الاستفسار.');
    }
  };

  const filteredQuestions = questions.filter((q) => {
    if (!searchQuery.trim()) return true;
    const qText = q.questionText.toLowerCase();
    const sName = (q.student?.fullName || '').toLowerCase();
    const cTitle = (q.course?.titleAr || q.course?.titleEn || '').toLowerCase();
    const query = searchQuery.toLowerCase();
    return qText.includes(query) || sName.includes(query) || cTitle.includes(query);
  });

  const pendingCount = questions.filter((q) => q.status === 'PENDING').length;

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-amber-500" />
            أسئلة واستفسارات الطلاب (Q&A & Student Mentorship)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            الإجابة على تساؤلات الطلاب في كورساتك الأكاديمية، متابعة الفهم، وتوضيح استراتيجيات التداول.
          </p>
        </div>
        {pendingCount > 0 && (
          <div className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400" />
            <span>لديك {pendingCount} استفسار بانتظار الرد</span>
          </div>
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

      {/* Filter and Search Bar */}
      <PortalCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="absolute right-3 top-2.5 w-4 h-4 text-portal-muted pointer-events-none" />
            <PortalInput
              placeholder="البحث في نص السؤال أو اسم الطالب..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pr-9"
            />
          </div>

          <div>
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="">جميع الكورسات الأكاديمية</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titleAr} ({c.titleEn})
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="">جميع الحالات</option>
              <option value="PENDING">بانتظار الرد (PENDING)</option>
              <option value="REPLIED">تم الرد (REPLIED)</option>
              <option value="RESOLVED">مكتمل ومغلق (RESOLVED)</option>
            </select>
          </div>
        </div>
      </PortalCard>

      {/* Questions Feed */}
      <div className="space-y-4">
        {filteredQuestions.length === 0 ? (
          <PortalCard className="p-12 text-center text-portal-muted">
            <MessageSquare className="w-8 h-8 text-amber-500 mx-auto mb-2 opacity-50" />
            <p className="text-sm font-semibold text-portal-text">لا توجد أسئلة مطابقة للبحث أو الفلتر المختار.</p>
            <p className="text-xs mt-1">عندما يطرح الطلاب استفسارات حول الدروس ستظهر هنا مباشرة لتوجيههم.</p>
          </PortalCard>
        ) : (
          filteredQuestions.map((q) => (
            <PortalCard key={q.id} className="p-5 space-y-4 border-portal-border/60">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-portal-border pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-portal-text text-sm flex items-center gap-1.5">
                      <User className="w-4 h-4 text-amber-500" />
                      {q.student?.fullName || 'طالب الأكاديمية'}
                    </span>
                    <span className="text-[11px] text-portal-muted ltr-code">
                      ({q.student?.academyId})
                    </span>
                    <span className="text-portal-border">•</span>
                    <span className="text-xs text-portal-muted">
                      {new Date(q.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-amber-400">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{q.course?.titleAr || q.course?.titleEn}</span>
                    {q.lesson && (
                      <span className="text-portal-muted">/ {q.lesson.titleAr || q.lesson.titleEn}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-start">
                  <StatusBadge
                    status={q.status}
                    label={
                      q.status === 'PENDING'
                        ? 'بانتظار الرد'
                        : q.status === 'REPLIED'
                          ? 'تم الرد'
                          : 'مكتمل'
                    }
                  />
                  {q.status !== 'RESOLVED' && (
                    <button
                      onClick={() => handleResolveQuestion(q.id)}
                      className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors flex items-center gap-1"
                      title="إغلاق وتحديد كمكتمل"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> إغلاق
                    </button>
                  )}
                </div>
              </div>

              {/* Student Question Text */}
              <div className="p-3.5 rounded-lg bg-portal-card border border-portal-border text-xs text-portal-text leading-relaxed">
                <span className="font-bold text-amber-500 block mb-1">استفسار الطالب:</span>
                {q.questionText}
              </div>

              {/* Instructor Reply (if present) */}
              {q.answerText ? (
                <div className="p-3.5 rounded-lg bg-portal-accentSurface border border-amber-500/30 text-xs text-portal-ink leading-relaxed space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-amber-400 font-bold border-b border-amber-500/20 pb-1">
                    <span className="flex items-center gap-1">
                      <CornerDownLeft className="w-3.5 h-3.5" />
                      رد المحاضر المعتمد:
                    </span>
                    {q.answeredAt && (
                      <span className="ltr-code text-portal-muted font-normal">
                        {new Date(q.answeredAt).toLocaleString('en-US')}
                      </span>
                    )}
                  </div>
                  <p className="pt-1">{q.answerText}</p>
                  <div className="pt-2 flex justify-end">
                    <button
                      onClick={() => {
                        setSelectedQuestion(q);
                        setReplyText(q.answerText || '');
                        setReplyModalOpen(true);
                      }}
                      className="text-[11px] text-amber-400 hover:text-amber-300 font-semibold underline"
                    >
                      تعديل الرد
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end pt-1">
                  <ActionButton
                    variant="gold"
                    onClick={() => {
                      setSelectedQuestion(q);
                      setReplyText('');
                      setReplyModalOpen(true);
                    }}
                  >
                    <Send className="w-3.5 h-3.5 ml-1" />
                    كتابة الرد الأكاديمي
                  </ActionButton>
                </div>
              )}
            </PortalCard>
          ))
        )}
      </div>

      {/* Reply Modal */}
      <PortalModal
        isOpen={replyModalOpen}
        onClose={() => setReplyModalOpen(false)}
        title="كتابة الرد الأكاديمي المعتمد للطالب"
      >
        {selectedQuestion && (
          <form onSubmit={handleSendReply} className="space-y-4">
            <div className="p-3 rounded-lg bg-portal-card border border-portal-border space-y-1 text-xs">
              <div className="font-bold text-portal-text">
                سؤال الطالب: {selectedQuestion.student?.fullName}
              </div>
              <p className="text-portal-muted leading-relaxed">{selectedQuestion.questionText}</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                نص الإجابة والتوضيح العلمي
              </label>
              <textarea
                rows={5}
                required
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="اكتب توضيحك الأكاديمي المفصل مع أمثلة من السوق..."
                className="w-full resize-none rounded-lg border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none leading-relaxed"
              />
              <span className="text-[10px] text-portal-muted mt-1 block">
                سيتم إرسال هذا الرد مباشرة إلى لوحة تحكم الطالب وإشعاره عبر البريد الإلكتروني.
              </span>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <ActionButton variant="secondary" onClick={() => setReplyModalOpen(false)}>
                إلغاء
              </ActionButton>
              <ActionButton variant="gold" type="submit" disabled={isPendingReply}>
                {isPendingReply ? 'جاري الإرسال...' : 'إرسال الرد واعتماده'}
              </ActionButton>
            </div>
          </form>
        )}
      </PortalModal>
    </div>
  );
}
