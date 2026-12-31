'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Loader2, Send, Star } from 'lucide-react';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import {
  PortalCardSkeleton,
  StatusBadge,
} from '@/portals/shared/PortalLayoutPrimitives';
import { clientsApi } from '@/portals/clients/api';
import type {
  ClientCourseListItem,
  ClientCourseReviewRecord,
  LiveSessionItem,
} from '@/portals/clients/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export default function ClientReviewsPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const shouldReduceMotion = Boolean(useReducedMotion());

  const [courses, setCourses] = useState<ClientCourseListItem[]>([]);
  const [sessions, setSessions] = useState<LiveSessionItem[]>([]);
  const [targetType, setTargetType] = useState<'COURSE' | 'INSTRUCTOR'>('COURSE');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [instructorId, setInstructorId] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const [approvedReviews, setApprovedReviews] = useState<ClientCourseReviewRecord[]>([]);
  const [avgRating, setAvgRating] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientsApi.listCourses({ page: 1, limit: 50 }).catch(() => ({ items: [] })),
      clientsApi.listLiveSessions().catch(() => []),
    ])
      .then(([coursesRes, sessionsRes]) => {
        if (!active) return;
        const enrolledOrAll = coursesRes.items ?? [];
        setCourses(enrolledOrAll);
        if (enrolledOrAll[0]) setSelectedCourseId(enrolledOrAll[0].id);
        setSessions(Array.isArray(sessionsRes) ? sessionsRes : []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!selectedCourseId) return;
    clientsApi
      .listPublicCourseReviews(selectedCourseId, 1)
      .then((res) => {
        if (!active) return;
        setApprovedReviews(res.items ?? []);
        setAvgRating(res.averageRating ?? null);
      })
      .catch(() => {
        if (!active) return;
        setApprovedReviews([]);
        setAvgRating(null);
      });
    return () => {
      active = false;
    };
  }, [selectedCourseId]);

  const enrolledCourses = useMemo(
    () => courses.filter((c) => c.isEnrolled),
    [courses],
  );
  const selectableCourses = enrolledCourses.length > 0 ? enrolledCourses : courses;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    setSubmitting(true);
    try {
      if (targetType === 'COURSE') {
        if (!selectedCourseId) {
          throw new Error(isAr ? 'اختر كورسًا لتقييمه.' : 'Select a course to review.');
        }
        await clientsApi.createCourseReview(selectedCourseId, {
          rating,
          ...(comment.trim() ? { comment: comment.trim() } : {}),
        });
        setNotice(
          isAr
            ? 'تم إرسال تقييم الكورس بنجاح وحالته الآن PENDING قيد المراجعة الإدارية.'
            : 'Course review submitted successfully and is now PENDING moderation.',
        );
      } else {
        if (!instructorId.trim()) {
          throw new Error(isAr ? 'أدخل معرّف المحاضر.' : 'Enter the instructor ID.');
        }
        if (!selectedCourseId && !selectedSessionId) {
          throw new Error(
            isAr ? 'يجب ربط تقييم المحاضر بكورس أو جلسة مباشرة.' : 'Link the rating to a course or live session.',
          );
        }
        await clientsApi.createInstructorRating(instructorId.trim(), {
          ...(selectedCourseId ? { courseId: selectedCourseId } : {}),
          ...(selectedSessionId ? { liveSessionId: selectedSessionId } : {}),
          rating,
          ...(comment.trim() ? { comment: comment.trim() } : {}),
        });
        setNotice(
          isAr
            ? 'تم إرسال تقييم المحاضر بنجاح وحالته الآن PENDING قيد المراجعة الإدارية.'
            : 'Instructor rating submitted successfully and is now PENDING moderation.',
        );
      }
      setComment('');
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-portal-ink">
          <Star className="h-6 w-6 text-gold-cta" />
          <span>{isAr ? 'التقييمات والمراجعات' : 'Reviews & Ratings'}</span>
        </h1>
        <p className="text-xs text-portal-secondary">
          {isAr
            ? 'قيّم الكورسات والمحاضرين والجلسات التي التحقت بها (من 1 إلى 5 نجوم، دون تكرار). تخضع التقييمات لحالة المراجعة: PENDING / APPROVED / HIDDEN.'
            : 'Rate enrolled courses, instructors, and attended sessions (1–5 stars, no duplicates). Reviews follow moderation states: PENDING / APPROVED / HIDDEN.'}
        </p>
      </div>

      <ProblemAlert error={error} />

      <AnimatePresence>
        {notice ? (
          <motion.div
            key={notice}
            initial={shouldReduceMotion ? false : { opacity: 0, y: -6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.22 }}
            className="flex items-center gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-400"
          >
            <AnimatedCheckmark completed pulse className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {loading ? (
        <PortalCardSkeleton rows={4} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Submission Form */}
          <form
            onSubmit={(e) => {
              void handleSubmit(e);
            }}
            className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4"
          >
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTargetType('COURSE')}
                className={`rounded-cta border px-4 py-1.5 text-xs font-bold ${
                  targetType === 'COURSE'
                    ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                    : 'border-portal-border bg-portal-elevated text-portal-ink'
                }`}
              >
                {isAr ? 'تقييم كورس' : 'Course Review'}
              </button>
              <button
                type="button"
                onClick={() => setTargetType('INSTRUCTOR')}
                className={`rounded-cta border px-4 py-1.5 text-xs font-bold ${
                  targetType === 'INSTRUCTOR'
                    ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                    : 'border-portal-border bg-portal-elevated text-portal-ink'
                }`}
              >
                {isAr ? 'تقييم محاضر / جلسة' : 'Instructor / Session Rating'}
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'الكورس' : 'Course'}
              </label>
              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="">{isAr ? '— اختر كورسًا —' : '— Select Course —'}</option>
                {selectableCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isAr ? c.titleAr : c.titleEn}
                  </option>
                ))}
              </select>
            </div>

            {targetType === 'INSTRUCTOR' ? (
              <>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-portal-secondary">
                    {isAr ? 'الجلسة المباشرة (اختياري)' : 'Live Session (optional)'}
                  </label>
                  <select
                    value={selectedSessionId}
                    onChange={(e) => setSelectedSessionId(e.target.value)}
                    className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                  >
                    <option value="">{isAr ? '— بدون جلسة محددة —' : '— No specific session —'}</option>
                    {sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {isAr ? s.titleAr : s.titleEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-portal-secondary">
                    {isAr ? 'معرّف المحاضر (UUID)' : 'Instructor ID (UUID)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={instructorId}
                    onChange={(e) => setInstructorId(e.target.value)}
                    placeholder="00000000-0000-4000-8000-000000000000"
                    className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                </div>
              </>
            ) : null}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'التقييم بالنجوم (1–5)' : 'Star Rating (1–5)'}
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(value)}
                    aria-label={`${value} stars`}
                    className="p-1"
                  >
                    <Star
                      className={`h-6 w-6 transition-colors ${
                        value <= rating ? 'fill-gold-cta text-gold-cta' : 'text-portal-muted'
                      }`}
                    />
                  </button>
                ))}
                <span dir="ltr" className="ms-2 font-mono text-xs font-bold text-gold-cta">
                  {rating}/5
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'تعليقك (اختياري)' : 'Comment (optional)'}
              </label>
              <textarea
                rows={4}
                maxLength={2000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={isAr ? 'شارك تجربتك التعليمية بموضوعية...' : 'Share your objective learning feedback...'}
                className="w-full rounded-lg border border-portal-border bg-portal-input p-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>{isAr ? 'إرسال التقييم للمراجعة' : 'Submit Review'}</span>
            </button>
          </form>

          {/* Approved Public Reviews Preview */}
          <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-portal-ink">
                {isAr ? 'المراجعات المعتمدة للكورس المختار' : 'Approved Reviews'}
              </h2>
              {avgRating !== null ? (
                <span dir="ltr" className="inline-flex items-center gap-1 font-mono text-xs font-bold text-gold-cta">
                  <Star className="h-3.5 w-3.5 fill-gold-cta" />
                  {avgRating}
                </span>
              ) : null}
            </div>

            {approvedReviews.length === 0 ? (
              <p className="text-xs text-portal-muted">
                {isAr
                  ? 'لا توجد مراجعات معتمدة لهذا الكورس بعد.'
                  : 'No approved reviews for this course yet.'}
              </p>
            ) : (
              <div className="space-y-3">
                {approvedReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-lg border border-portal-border bg-portal-elevated p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-portal-ink">
                        {rev.student?.shortName ?? rev.student?.fullName ?? (isAr ? 'متدرب الأكاديمية' : 'Academy Learner')}
                      </span>
                      <StatusBadge status={rev.status} />
                    </div>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`h-3.5 w-3.5 ${
                            n <= rev.rating ? 'fill-gold-cta text-gold-cta' : 'text-portal-muted'
                          }`}
                        />
                      ))}
                      <span dir="ltr" className="ms-2 font-mono text-[10px] text-portal-muted">
                        {new Date(rev.createdAt).toLocaleDateString('en-GB')}
                      </span>
                    </div>
                    {rev.comment ? (
                      <p className="text-xs text-portal-secondary leading-relaxed">{rev.comment}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
