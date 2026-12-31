'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Star } from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { clientsApi } from '@/portals/clients/api';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export function CourseReviewWidget({
  courseId,
  locale,
  onSaved,
  compact = false,
}: {
  courseId: string;
  locale: SupportedLocale;
  onSaved?: (rating: number, comment: string | null, status: 'PENDING' | 'APPROVED' | 'HIDDEN') => void;
  compact?: boolean;
}) {
  const isAr = locale === 'ar';
  const [loading, setLoading] = useState(true);
  const [eligible, setEligible] = useState(false);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [existingStatus, setExistingStatus] = useState<'PENDING' | 'APPROVED' | 'HIDDEN' | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    clientsApi
      .getMyCourseReview(courseId)
      .then((res) => {
        if (!active) return;
        setEligible(Boolean(res.eligible));
        if (res.review) {
          setRating(res.review.rating);
          setComment(res.review.comment ?? '');
          setExistingStatus(res.review.status);
        } else {
          setRating(0);
          setComment('');
          setExistingStatus(null);
        }
      })
      .catch(() => {
        if (active) setEligible(false);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [courseId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) return;
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      const updated = await clientsApi.upsertMyCourseReview(courseId, {
        rating,
        comment: comment.trim() || undefined,
      });
      setExistingStatus(updated.status);
      setSavedNotice(
        updated.status === 'HIDDEN'
          ? isAr
            ? 'تم حفظ التحديث (مخفي حاليًا بواسطة الإدارة).'
            : 'Updated (currently hidden by moderation).'
          : isAr
            ? 'تم حفظ تقييمك بنجاح وبانتظار مراجعة الإدارة للنشر.'
            : 'Your review has been saved and submitted for moderation.',
      );
      onSaved?.(updated.rating, updated.comment, updated.status);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="h-14 animate-pulse rounded-card border border-portal-border bg-portal-elevated" />
    );
  }

  if (!eligible) {
    return (
      <div className="rounded-card border border-portal-border bg-portal-elevated/60 p-4 text-xs text-portal-secondary">
        {isAr
          ? 'أكمل درسًا واحدًا على الأقل في هذا الكورس لتتمكن من إضافة تقييمك.'
          : 'Complete at least one lesson in this course to submit your rating.'}
      </div>
    );
  }

  const displayStars = hoverRating || rating;

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className={`rounded-card border border-portal-border bg-portal-card ${compact ? 'p-4 space-y-3' : 'p-5 space-y-4'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-portal-ink">
          {existingStatus
            ? isAr
              ? 'تعديل تقييم الكورس والمحاضر'
              : 'Edit your course review'
            : isAr
              ? 'تقييم الكورس والمحاضر'
              : 'Rate this course & instructor'}
        </h4>
        {existingStatus ? (
          <span
            className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
              existingStatus === 'APPROVED'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                : existingStatus === 'HIDDEN'
                  ? 'border-copper-glow/50 bg-portal-accentSurface text-copper-amber'
                  : 'border-gold-cta/40 bg-gold-cta/10 text-gold-cta'
            }`}
          >
            {existingStatus === 'APPROVED'
              ? isAr
                ? 'منشور'
                : 'Published'
              : existingStatus === 'HIDDEN'
                ? isAr
                  ? 'مخفي'
                  : 'Hidden'
                : isAr
                  ? 'قيد المراجعة'
                  : 'Pending review'}
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5" role="radiogroup" aria-label={isAr ? 'التقييم بالنجوم' : 'Star rating'}>
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            onMouseEnter={() => setHoverRating(value)}
            onMouseLeave={() => setHoverRating(0)}
            onClick={() => setRating(value)}
            aria-label={`${value} / 5`}
            className="rounded p-1 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-cta"
          >
            <Star
              className={`h-6 w-6 ${
                value <= displayStars
                  ? 'fill-gold-cta text-gold-cta'
                  : 'text-portal-muted/60'
              }`}
            />
          </button>
        ))}
        <span dir="ltr" className="ms-2 font-mono text-xs font-bold text-portal-secondary">
          {rating > 0 ? `${rating} / 5` : '—'}
        </span>
      </div>

      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={1000}
        rows={compact ? 2 : 3}
        placeholder={
          isAr
            ? 'اكتب رأيك حول الكورس وطريقة شرح المحاضر (اختياري)...'
            : 'Share your feedback about the course and instructor (optional)...'
        }
        className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink placeholder:text-portal-muted focus:border-gold-cta focus:outline-none"
      />

      <div className="flex items-center justify-between gap-3">
        <span dir="ltr" className="font-mono text-[10px] text-portal-muted">
          {comment.length} / 1000
        </span>
        <button
          type="submit"
          disabled={saving || rating < 1}
          className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          <span>
            {existingStatus
              ? isAr
                ? 'تحديث التقييم'
                : 'Update Review'
              : isAr
                ? 'إرسال التقييم'
                : 'Submit Review'}
          </span>
        </button>
      </div>

      {savedNotice ? (
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{savedNotice}</span>
        </p>
      ) : null}
      <ProblemAlert error={error} />
    </form>
  );
}
