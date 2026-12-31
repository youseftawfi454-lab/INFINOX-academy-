'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ExternalLink, NotebookPen, Trash2 } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CERT_BADGE_SPRING,
  CertificateBadgeStaggerGroup,
} from '@/components/certificates/CertificateBadgeReveal';
import { FilterBar, PortalCardSkeleton } from '@/portals/shared/PortalLayoutPrimitives';
import { EmptyState, ProblemAlert } from '@/components/ui/StateBlocks';
import { clientsApi } from '@/portals/clients/api';
import type { ClientLessonNoteWithContext } from '@/portals/clients/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export default function ClientNotesPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const shouldReduceMotion = Boolean(useReducedMotion());

  const [notes, setNotes] = useState<ClientLessonNoteWithContext[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    clientsApi
      .listCourses({ limit: 25 })
      .then(async (res) => {
        const items = res.items ?? [];
        const details = await Promise.all(
          items.map((c) => clientsApi.getCourseDetail(c.slug).catch(() => null)),
        );
        const aggregated: ClientLessonNoteWithContext[] = [];
        const lessonJobs: Array<Promise<void>> = [];

        details.forEach((course) => {
          if (!course || !course.isEnrolled) return;
          course.modules.forEach((mod) => {
            mod.lessons.forEach((lesson) => {
              lessonJobs.push(
                clientsApi
                  .listLessonNotes(lesson.id)
                  .then((list) => {
                    if (!Array.isArray(list)) return;
                    list.forEach((note) => {
                      aggregated.push({
                        ...note,
                        lessonTitle: isAr ? lesson.titleAr : lesson.titleEn,
                        courseTitle: isAr ? course.titleAr : course.titleEn,
                        courseSlug: course.slug,
                      });
                    });
                  })
                  .catch(() => {
                    // Ignore single lesson error
                  }),
              );
            });
          });
        });

        await Promise.all(lessonJobs);
        aggregated.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        if (active) setNotes(aggregated);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAr]);

  const handleDelete = async (noteId: string) => {
    setError(null);
    try {
      await clientsApi.deleteLessonNote(noteId);
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
    } catch (err) {
      setError(err);
    }
  };

  const query = search.trim().toLowerCase();
  const filtered = query
    ? notes.filter(
        (n) =>
          n.body.toLowerCase().includes(query) ||
          (n.courseTitle ?? '').toLowerCase().includes(query) ||
          (n.lessonTitle ?? '').toLowerCase().includes(query),
      )
    : notes;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-portal-ink flex items-center gap-2">
          <NotebookPen className="h-5 w-5 text-gold-cta" />
          <span>{isAr ? 'ملاحظات الدروس الخاصة' : 'Personal Lesson Notes'}</span>
        </h2>
        <p className="text-xs text-portal-secondary">
          {isAr
            ? 'ابحث في جميع ملاحظاتك المحفوظة أثناء مشاهدة الدروس أو احذفها أو انتقل مباشرة إلى الدرس.'
            : 'Search, jump to, or delete your private notes saved across enrolled course lessons.'}
        </p>
      </div>

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={isAr ? 'ابحث في نص الملاحظة أو اسم الكورس...' : 'Search note content or course...'}
      />

      <ProblemAlert error={error} />

      {loading ? (
        <PortalCardSkeleton rows={3} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا توجد ملاحظات محفوظة' : 'No saved notes'}
          description={
            isAr
              ? 'يمكنك تدوين ملاحظاتك مباشرة أسفل كل درس داخل صفحة الكورس.'
              : 'Add private notes inside any enrolled lesson player.'
          }
        />
      ) : (
        <CertificateBadgeStaggerGroup
          className="grid gap-4 md:grid-cols-2"
          staggerStep={0.05}
          delayChildren={0.03}
        >
          {filtered.map((note) => (
            <motion.article
              key={note.id}
              variants={{
                hidden: { opacity: 0, y: 12, scale: 0.99 },
                visible: {
                  opacity: 1,
                  y: 0,
                  scale: 1,
                  transition: shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING,
                },
              }}
              className="flex flex-col justify-between rounded-card border border-portal-border bg-portal-card p-5 space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-copper-amber">
                      {note.courseTitle}
                    </p>
                    <p className="truncate text-xs font-bold text-portal-ink">
                      {note.lessonTitle}
                    </p>
                  </div>
                  {note.timestampSeconds > 0 ? (
                    <span dir="ltr" className="shrink-0 rounded border border-portal-border bg-portal-elevated px-2 py-0.5 font-mono text-[10px] text-gold-cta">
                      {Math.floor(note.timestampSeconds / 60)}:
                      {String(note.timestampSeconds % 60).padStart(2, '0')}
                    </span>
                  ) : null}
                </div>
                <p className="text-xs leading-relaxed text-portal-secondary whitespace-pre-line">
                  {note.body}
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-portal-border pt-3 text-[11px]">
                <span dir="ltr" className="font-mono text-portal-muted">
                  {new Date(note.createdAt).toLocaleString()}
                </span>
                <div className="flex items-center gap-3">
                  {note.courseSlug ? (
                    <Link
                      href={`/${locale}/clients/courses/${note.courseSlug}`}
                      className="inline-flex items-center gap-1 font-semibold text-gold-cta hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{isAr ? 'فتح الدرس' : 'Open Lesson'}</span>
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleDelete(note.id)}
                    aria-label={isAr ? 'حذف الملاحظة' : 'Delete note'}
                    className="inline-flex items-center gap-1 font-semibold text-portal-muted hover:text-copper-glow"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isAr ? 'حذف' : 'Delete'}</span>
                  </button>
                </div>
              </div>
            </motion.article>
          ))}
        </CertificateBadgeStaggerGroup>
      )}
    </div>
  );
}
