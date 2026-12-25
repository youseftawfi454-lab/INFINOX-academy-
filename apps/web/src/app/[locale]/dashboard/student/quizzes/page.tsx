'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, ClipboardCheck, Clock } from 'lucide-react';
import { EmptyState, ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { coursesApi } from '@/lib/api/services';
import type { CourseDetail } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

interface QuizListRow {
  id: string;
  titleAr: string;
  titleEn: string;
  durationMinutes: number;
  passScorePercent: number;
  courseTitle: string;
  courseSlug: string;
  levelCode: string;
}

export default function StudentQuizzesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages, dir } = useLocale();
  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  const [quizzes, setQuizzes] = useState<QuizListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadQuizzes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await coursesApi.list({ page: 1, limit: 15 });
      const details = await Promise.all(
        (list.items ?? []).slice(0, 10).map((c) => coursesApi.detail(c.slug).catch(() => null as CourseDetail | null)),
      );
      const rows: QuizListRow[] = [];
      for (const detail of details) {
        if (!detail || !detail.quizzes) continue;
        for (const q of detail.quizzes) {
          rows.push({
            ...q,
            courseTitle: locale === 'ar' ? detail.titleAr : detail.titleEn,
            courseSlug: detail.slug,
            levelCode: detail.level.code,
          });
        }
      }
      setQuizzes(rows);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">{messages.student.navQuizzes}</h2>
        <p className="text-xs text-ink-secondary">{messages.student.quizzesSubtitle}</p>
      </div>

      {error ? <ProblemAlert error={error} onRetry={loadQuizzes} /> : null}

      {loading ? (
        <ListSkeleton rows={4} />
      ) : quizzes.length === 0 ? (
        <EmptyState title={messages.student.emptyQuizzesTitle} description={messages.student.emptyQuizzesDesc} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {quizzes.map((q) => (
            <div
              key={q.id}
              className="flex flex-col justify-between rounded-card border border-line-dark bg-[#121212] p-5 space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-copper-core/50 bg-copper-deep/25 text-copper-amber">
                    <ClipboardCheck className="h-4 w-4" />
                  </span>
                  <span dir="ltr" className="font-mono text-xs text-ink-muted">
                    {q.levelCode} • {q.passScorePercent}%
                  </span>
                </div>
                <h3 className="text-sm font-bold text-white">
                  {locale === 'ar' ? q.titleAr : q.titleEn}
                </h3>
                <p className="text-xs text-ink-secondary">{q.courseTitle}</p>
              </div>
              <div className="flex items-center justify-between border-t border-line-dark pt-3">
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                  <Clock className="h-3.5 w-3.5" />
                  <span dir="ltr" className="font-mono">
                    {q.durationMinutes} min
                  </span>
                </span>
                <Link
                  href={`/${locale}/quizzes/${q.id}`}
                  className="inline-flex h-8 items-center gap-1 rounded-cta bg-gold-cta px-3 text-[11px] font-bold text-ink-onGold hover:bg-gold-hover"
                >
                  <span>{messages.student.startQuizCta}</span>
                  <ArrowIcon className="h-3 w-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
