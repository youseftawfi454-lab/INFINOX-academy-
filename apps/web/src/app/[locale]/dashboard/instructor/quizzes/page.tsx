'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ClipboardCheck, Loader2, Plus } from 'lucide-react';
import { ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { contentAdminApi } from '@/lib/api/dashboard-services';
import { coursesApi } from '@/lib/api/services';
import type { CourseDetail, CourseListItem } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

interface QuizSummary {
  id: string;
  titleAr: string;
  titleEn: string;
  durationMinutes: number;
  passScorePercent: number;
  courseTitle: string;
}

export default function InstructorQuizzesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [courses, setCourses] = useState<CourseListItem[]>([]);
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const [courseId, setCourseId] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [passScorePercent, setPassScorePercent] = useState(70);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await coursesApi.list({ page: 1, limit: 20 });
      const items = list.items ?? [];
      setCourses(items);
      if (items.length > 0 && !courseId) setCourseId(items[0].id);

      const details = await Promise.all(
        items.slice(0, 10).map((c) => coursesApi.detail(c.slug).catch(() => null as CourseDetail | null)),
      );
      const qList: QuizSummary[] = [];
      for (const d of details) {
        if (!d?.quizzes) continue;
        for (const q of d.quizzes) {
          qList.push({
            ...q,
            courseTitle: locale === 'ar' ? d.titleAr : d.titleEn,
          });
        }
      }
      setQuizzes(qList);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [locale, courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await contentAdminApi.createQuiz({
        courseId,
        titleAr: titleAr.trim(),
        titleEn: titleEn.trim(),
        durationMinutes: Number(durationMinutes),
        passScorePercent: Number(passScorePercent),
        shuffleQuestions: true,
        shuffleOptions: true,
        showExplanationsAfter: true,
        publishStatus: 'DRAFT',
      });
      setTitleAr('');
      setTitleEn('');
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">{messages.instructor.navQuizzes}</h2>
        <p className="text-xs text-ink-secondary">{messages.instructor.quizzesSubtitle}</p>
      </div>

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}
      {notice ? (
        <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
          {notice}
        </div>
      ) : null}

      <form onSubmit={handleCreate} className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4">
        <h3 className="text-sm font-bold text-white">{messages.instructor.createQuizTitle}</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {locale === 'ar' ? c.titleAr : c.titleEn}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={5}
              max={180}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
              placeholder={messages.instructor.durationLabel}
            />
            <input
              type="number"
              min={40}
              max={100}
              value={passScorePercent}
              onChange={(e) => setPassScorePercent(Number(e.target.value))}
              className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
              placeholder={messages.instructor.passScoreLabel}
            />
          </div>
          <input
            type="text"
            required
            value={titleAr}
            onChange={(e) => setTitleAr(e.target.value)}
            placeholder={messages.instructor.titleArPlaceholder}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
          <input
            type="text"
            required
            dir="ltr"
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            placeholder={messages.instructor.titleEnPlaceholder}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
        </div>
        <button
          type="submit"
          disabled={saving || !courseId}
          className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          <span>{messages.instructor.createQuizTitle}</span>
        </button>
      </form>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {quizzes.map((q) => (
            <div
              key={q.id}
              className="flex items-center justify-between gap-3 rounded-card border border-line-dark bg-[#121212] p-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <ClipboardCheck className="h-5 w-5 shrink-0 text-copper-amber" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">
                    {locale === 'ar' ? q.titleAr : q.titleEn}
                  </p>
                  <p className="truncate text-[11px] text-ink-muted">{q.courseTitle}</p>
                </div>
              </div>
              <Link
                href={`/${locale}/dashboard/instructor/quizzes/${q.id}`}
                className="inline-flex h-8 shrink-0 items-center rounded-cta border border-gold-cta/60 px-3 text-[11px] font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
              >
                {messages.instructor.addQuestionsCta}
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
