'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { ConfirmActionModal, FilterBar } from '@/components/dashboard/DashboardKit';
import { EmptyState, ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { coursesApi } from '@/lib/api/services';
import type { CourseDetail, CourseListItem, LessonNoteItem } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

interface AggregatedNote extends LessonNoteItem {
  courseSlug: string;
  courseTitle: string;
  lessonTitle: string;
}

export default function StudentNotesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [notes, setNotes] = useState<AggregatedNote[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await coursesApi.list({ page: 1, limit: 12 });
      const items: CourseListItem[] = list.items ?? [];
      const collected: AggregatedNote[] = [];

      const details = await Promise.all(
        items.slice(0, 6).map((c) => coursesApi.detail(c.slug).catch(() => null as CourseDetail | null)),
      );

      for (const detail of details) {
        if (!detail || !detail.isEnrolled) continue;
        const allLessons = detail.modules.flatMap((m) => m.lessons);
        const lessonNotesResults = await Promise.all(
          allLessons.slice(0, 12).map(async (lesson) => {
            const rows = await coursesApi.listNotes(lesson.id).catch(() => [] as LessonNoteItem[]);
            return rows.map((row) => ({
              ...row,
              courseSlug: detail.slug,
              courseTitle: locale === 'ar' ? detail.titleAr : detail.titleEn,
              lessonTitle: locale === 'ar' ? lesson.titleAr : lesson.titleEn,
            }));
          }),
        );
        for (const group of lessonNotesResults) {
          collected.push(...group);
        }
      }

      collected.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setNotes(collected);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  const handleConfirmDelete = async () => {
    if (!pendingDeleteId) return;
    setDeleting(true);
    try {
      await coursesApi.deleteNote(pendingDeleteId);
      setNotes((prev) => prev.filter((n) => n.id !== pendingDeleteId));
      setPendingDeleteId(null);
    } catch (err) {
      setError(err);
    } finally {
      setDeleting(false);
    }
  };

  const filtered = notes.filter((n) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      n.body.toLowerCase().includes(q) ||
      n.courseTitle.toLowerCase().includes(q) ||
      n.lessonTitle.toLowerCase().includes(q)
    );
  });

  const formatTs = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = Math.floor(secs % 60);
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">{messages.student.navNotes}</h2>
        <p className="text-xs text-ink-secondary">{messages.student.notesSubtitle}</p>
      </div>

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={messages.dashboard.searchPlaceholder}
      />

      {error ? <ProblemAlert error={error} onRetry={loadNotes} /> : null}

      {loading ? (
        <ListSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState title={messages.student.emptyNotesTitle} description={messages.student.emptyNotesDesc} />
      ) : (
        <div className="space-y-3">
          {filtered.map((note) => (
            <article
              key={note.id}
              className="rounded-card border border-line-dark bg-[#121212] p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Link
                    href={`/${locale}/courses/${note.courseSlug}`}
                    className="font-bold text-gold-cta hover:underline"
                  >
                    {note.courseTitle}
                  </Link>
                  <span className="text-ink-muted">/</span>
                  <span className="text-ink-secondary">{note.lessonTitle}</span>
                  <span dir="ltr" className="rounded border border-copper-core/40 bg-copper-deep/20 px-1.5 py-0.5 font-mono text-[10px] text-copper-amber">
                    {formatTs(note.timestampSeconds)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDeleteId(note.id)}
                  aria-label={messages.dashboard.deleteAction}
                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-line-dark text-ink-muted hover:border-copper-glow hover:text-copper-amber"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-white/90">{note.body}</p>
            </article>
          ))}
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(pendingDeleteId)}
        title={messages.student.deleteNoteTitle}
        description={messages.student.deleteNoteDesc}
        confirmLabel={messages.dashboard.deleteAction}
        busy={deleting}
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
