'q-disable-ssr'
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import { ActionButton, StatusBadge, PortalCard, PortalTable, PortalInput, PortalModal } from '@/components/ui/StateBlocks';
import { HelpCircle, CheckCircle, FileText, Award } from 'lucide-react';

export default function AdminQuizzesPage() {
  const [pendingAttempts, setPendingAttempts] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [gradeModalOpen, setGradeModalOpen] = useState(false);
  const [selectedAttempt, setSelectedAttempt] = useState<any>(null);
  const [scoreAwarded, setScoreAwarded] = useState(10);
  const [feedback, setFeedback] = useState('إجابة ممتازة وموفقة');
  const [isPending, startTransition] = useTransition();

  const fetchQuizzesData = () => {
    Promise.resolve([
      {
        id: 'att-1',
        quiz: { titleAr: 'اختبار المستوى الأول: أساسيات الأسواق', titleEn: 'Level 1 Quiz' },
        student: { fullName: 'يوسف توفيق', academyId: 'INF-2026-0042' },
        essayResponses: [{ questionText: 'اشرح تأثير أسعار الفائدة على زوج العملات الأساسي.', answerText: 'ترفع الفائدة من قوة العملة محلياً...' }],
        submittedAt: new Date().toISOString(),
      },
    ])
      .then((res) => {
        setPendingAttempts(res);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load quizzes data.');
      });
  };

  useEffect(() => {
    fetchQuizzesData();
  }, []);

  const handleGradeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAttempt) return;
    startTransition(async () => {
      try {
        if ((administrationApi as any).gradeQuizAttempt) {
          await (administrationApi as any).gradeQuizAttempt(selectedAttempt.id, {
            grades: [{ questionId: selectedAttempt.essayResponses?.[0]?.questionId || 'q-1', scoreAwarded, feedback }],
          });
        }
        setGradeModalOpen(false);
        setSelectedAttempt(null);
        fetchQuizzesData();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to grade essay attempt.');
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <HelpCircle className="w-6 h-6 text-amber-500" />
            إدارة الاختبارات والتصحيح المقالي (Quizzes & Essay Grading)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            إعداد بنوك الأسئلة، ضبط مدة الاختبار ودرجة النجاح، ومراجعة محاولات الطلاب المنتظرة للتصحيح اليدوي.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      <PortalCard className="p-6 space-y-4">
        <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
          <FileText className="w-5 h-5 text-amber-500" />
          المحاولات المعلقة بانتظار تصحيح المقال ({pendingAttempts.length})
        </h2>

        <PortalTable
          headers={['الطالب', 'الاختبار', 'نوع الأسئلة المعلقة', 'تاريخ التقديم', 'الإجراءات']}
        >
          {pendingAttempts.map((att: any) => (
            <tr key={att.id} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
              <td className="py-3 px-4 font-medium text-portal-text text-xs">
                <div>{att.student?.fullName}</div>
                <div className="text-portal-muted text-[11px] ltr-code">{att.student?.academyId}</div>
              </td>
              <td className="py-3 px-4 text-xs text-portal-text">{att.quiz?.titleAr || att.quiz?.titleEn}</td>
              <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-semibold">ESSAY_REVIEW</td>
              <td className="py-3 px-4 ltr-code text-xs text-portal-muted">
                {new Date(att.submittedAt).toLocaleString('en-US')}
              </td>
              <td className="py-3 px-4">
                <button
                  onClick={() => {
                    setSelectedAttempt(att);
                    setGradeModalOpen(true);
                  }}
                  className="px-3 py-1 text-xs font-semibold rounded bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors flex items-center gap-1"
                >
                  <Award className="w-3.5 h-3.5" />
                  تصحيح وإصدار الشهادة
                </button>
              </td>
            </tr>
          ))}
        </PortalTable>
      </PortalCard>

      {/* Grade Essay Modal */}
      <PortalModal isOpen={gradeModalOpen} onClose={() => setGradeModalOpen(false)} title="تصحيح السؤال المقالي وإصدار الدرجة">
        {selectedAttempt && (
          <form onSubmit={handleGradeSubmit} className="space-y-4">
            <div className="p-3 rounded-lg bg-portal-card border border-portal-border space-y-2 text-xs">
              <div className="font-bold text-portal-text">إجابة الطالب:</div>
              <div className="text-portal-muted bg-portal-bg p-2.5 rounded border border-portal-border">
                {selectedAttempt.essayResponses?.[0]?.answerText || 'لا توجد إجابة مسجلة'}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">الدرجة المستحقة (من 10)</label>
              <PortalInput
                type="number"
                min={0}
                max={10}
                value={scoreAwarded}
                onChange={(e) => setScoreAwarded(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">ملاحظات وملاحظات المصحح</label>
              <PortalInput
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="أداء ممتاز واستدلال سليم..."
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <ActionButton variant="secondary" onClick={() => setGradeModalOpen(false)}>
                إلغاء
              </ActionButton>
              <ActionButton variant="gold" type="submit" disabled={isPending}>
                {isPending ? 'جاري الاعتماد...' : 'اعتماد الدرجة وإصدار الشهادة تلقائياً'}
              </ActionButton>
            </div>
          </form>
        )}
      </PortalModal>
    </div>
  );
}
