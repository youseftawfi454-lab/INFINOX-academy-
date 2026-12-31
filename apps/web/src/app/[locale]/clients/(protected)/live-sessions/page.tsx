'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  CalendarClock,
  Play,
  Radio,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  getModalBackdropMotionProps,
  getModalPanelMotionProps,
} from '@/components/dashboard/modal-motion';
import {
  CERT_BADGE_SPRING,
  CertificateBadgeReveal,
  CertificateBadgeStaggerGroup,
} from '@/components/certificates/CertificateBadgeReveal';
import { AnimatedCheckmark } from '@/components/ui/AnimatedCheckmark';
import { ProtectedVideoPlayer } from '@/components/video/ProtectedVideoPlayer';
import { PortalCardSkeleton, StatusBadge } from '@/portals/shared/PortalLayoutPrimitives';
import { EmptyState, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { clientsApi } from '@/portals/clients/api';
import { useClientAuth } from '@/portals/clients/auth-context';
import type { LiveSessionItem } from '@/portals/clients/types';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { getTierRank, isSafeHttpUrl } from '@/lib/security/safe-text';
import { isProblemDetailsError } from '@/lib/api/http-client';

function formatCountdown(targetIso: string, nowMs: number, isAr: boolean): string {
  const diff = new Date(targetIso).getTime() - nowMs;
  if (diff <= 0) return isAr ? 'بدأ الآن' : 'Started';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  if (days > 0) return isAr ? `${days}ي ${hours}س` : `${days}d ${hours}h`;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export default function ClientLiveSessionsPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const { user } = useClientAuth();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const backdropMotion = getModalBackdropMotionProps(shouldReduceMotion);
  const panelMotion = getModalPanelMotionProps(shouldReduceMotion);

  const [sessions, setSessions] = useState<LiveSessionItem[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'LIVE' | 'SCHEDULED' | 'ENDED'>('ALL');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [replaySession, setReplaySession] = useState<LiveSessionItem | null>(null);

  const userRank = getTierRank(user?.accountTierCode ?? 'ACADEMY_FREE');

  const refreshSessions = useCallback(async () => {
    try {
      const list = await clientsApi.listLiveSessions();
      setSessions(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    clientsApi
      .listLiveSessions()
      .then((list) => {
        if (active) setSessions(Array.isArray(list) ? list : []);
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
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const handleBook = async (session: LiveSessionItem) => {
    setBusyId(session.id);
    setError(null);
    setNotice(null);
    try {
      const res = await clientsApi.bookLiveSession(session.id);
      setNotice(
        res.status === 'WAITLISTED'
          ? isAr
            ? 'اكتملت المقاعد — تم تسجيلك في قائمة الانتظار تلقائياً.'
            : 'Session full — you were added to the waitlist.'
          : isAr
            ? 'تم تأكيد حجز مقعدك في الجلسة المباشرة.'
            : 'Your seat has been confirmed!',
      );
      await refreshSessions();
    } catch (err) {
      if (isProblemDetailsError(err) && err.status === 409) {
        setError(
          new Error(
            isAr
              ? 'اكتمل عدد المقاعد أو لديك حجز مسبق لهذه الجلسة (HTTP 409).'
              : 'Seat conflict or session full (HTTP 409).',
          ),
        );
      } else {
        setError(err);
      }
      await refreshSessions();
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (sessionId: string) => {
    setBusyId(sessionId);
    setError(null);
    setNotice(null);
    try {
      await clientsApi.cancelLiveSessionBooking(sessionId);
      setNotice(
        isAr ? 'تم إلغاء حجزك وتحرير المقعد لقائمة الانتظار.' : 'Booking cancelled successfully.',
      );
      await refreshSessions();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleJoin = async (session: LiveSessionItem) => {
    setBusyId(session.id);
    setError(null);
    try {
      const tokenRes = await clientsApi.getLiveJoinToken(session.id);
      if (tokenRes.joinUrl && isSafeHttpUrl(tokenRes.joinUrl)) {
        const anchor = document.createElement('a');
        anchor.href = tokenRes.joinUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } else {
        setNotice(
          isAr
            ? 'تم إصدار تصريح الدخول للجلسة بنجاح.'
            : 'Live session join token issued successfully.',
        );
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const filtered = sessions.filter((s) => (filter === 'ALL' ? true : s.status === filter));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-portal-ink flex items-center gap-2">
            <Radio className="h-5 w-5 text-gold-cta" />
            <span>{isAr ? 'الجلسات المباشرة والويبينار' : 'Live Sessions & Webinars'}</span>
          </h2>
          <p className="text-xs text-portal-secondary">
            {isAr
              ? 'حجز ذري للمقاعد مع قائمة انتظار تلقائية. تُشغّل التسجيلات المنتهية حصرياً عبر المشغّل المحمي.'
              : 'Atomic seat booking with automatic waitlist. Replays stream exclusively via ProtectedVideoPlayer.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'LIVE', 'SCHEDULED', 'ENDED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`h-9 rounded-cta border px-3 text-xs font-bold transition-colors ${
                filter === tab
                  ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                  : 'border-portal-border bg-portal-card text-portal-secondary hover:border-copper-core'
              }`}
            >
              {tab === 'ALL'
                ? isAr
                  ? 'الكل'
                  : 'All'
                : tab === 'LIVE'
                  ? isAr
                    ? 'مباشر الآن'
                    : 'Live'
                  : tab === 'SCHEDULED'
                    ? isAr
                      ? 'قادم'
                      : 'Scheduled'
                    : isAr
                      ? 'منتهي'
                      : 'Ended'}
            </button>
          ))}
        </div>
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
        <PortalCardSkeleton rows={3} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا توجد جلسات ضمن هذا التصنيف' : 'No sessions found'}
          description={
            isAr
              ? 'تحقق لاحقاً أو انتقل إلى تبويب الكل لاستعراض الجلسات القادمة.'
              : 'Check back soon or switch to All to view scheduled sessions.'
          }
        />
      ) : (
        <CertificateBadgeStaggerGroup
          className="grid gap-5 md:grid-cols-2"
          staggerStep={0.055}
          delayChildren={0.04}
        >
          {filtered.map((s, idx) => {
            const remainingSeats = Math.max(0, s.capacity - s.bookedCount);
            const locked = getTierRank(s.requiredTier) > userRank;
            const confirmed = s.myBookingStatus === 'CONFIRMED';
            const waitlisted = s.myBookingStatus === 'WAITLISTED';
            const isBusy = busyId === s.id;

            return (
              <motion.article
                key={s.id}
                variants={{
                  hidden: { opacity: 0, y: 12, scale: 0.98 },
                  visible: {
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    transition: shouldReduceMotion ? { duration: 0 } : CERT_BADGE_SPRING,
                  },
                }}
                className="flex flex-col justify-between rounded-card border border-portal-border bg-portal-card p-5 space-y-4 transition-colors hover:border-copper-core/60"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={s.status} />
                      {s.myBookingStatus ? (
                        confirmed ? (
                          <CertificateBadgeReveal
                            index={idx}
                            delay={Math.min(idx * 0.055, 0.3) + 0.1}
                            sheen
                            className="inline-flex items-center gap-1"
                          >
                            <AnimatedCheckmark
                              completed
                              index={idx}
                              className="h-3.5 w-3.5 text-emerald-400"
                            />
                            <StatusBadge status={s.myBookingStatus} />
                          </CertificateBadgeReveal>
                        ) : (
                          <StatusBadge status={s.myBookingStatus} />
                        )
                      ) : null}
                    </div>
                    <TierBadge tier={s.requiredTier} locked={locked} />
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-portal-ink">
                      {isAr ? s.titleAr : s.titleEn}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-portal-secondary line-clamp-2">
                      {isAr ? s.descriptionAr : s.descriptionEn}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-portal-muted">
                    <span dir="ltr" className="inline-flex items-center gap-1 font-mono text-gold-cta">
                      <CalendarClock className="h-3.5 w-3.5" />
                      {s.status === 'ENDED'
                        ? new Date(s.startAt).toLocaleDateString()
                        : formatCountdown(s.startAt, nowMs, isAr)}
                    </span>
                    <span dir="ltr" className="inline-flex items-center gap-1 font-mono">
                      <Users className="h-3.5 w-3.5" />
                      {remainingSeats}/{s.capacity} {isAr ? 'متاح' : 'left'}
                    </span>
                    <span>{s.instructor.user.fullName}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-portal-border pt-4">
                  {s.status === 'ENDED' ? (
                    s.recordingLessonId ? (
                      <button
                        type="button"
                        onClick={() => setReplaySession(s)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>{isAr ? 'مشاهدة الإعادة المحمية' : 'Watch Protected Replay'}</span>
                      </button>
                    ) : (
                      <span className="text-xs text-portal-muted">
                        {isAr ? 'الإعادة قيد التجهيز والتشفير...' : 'Replay encoding in progress...'}
                      </span>
                    )
                  ) : confirmed ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleJoin(s)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                      >
                        <Radio className="h-3.5 w-3.5" />
                        <span>{isAr ? 'دخول البث المباشر' : 'Join Stream'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCancel(s.id)}
                        className="inline-flex h-9 items-center rounded-cta border border-portal-border px-3.5 text-xs font-semibold text-portal-secondary hover:border-copper-glow"
                      >
                        {isAr ? 'إلغاء الحجز' : 'Cancel'}
                      </button>
                    </>
                  ) : waitlisted ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleCancel(s.id)}
                      className="inline-flex h-9 items-center rounded-cta border border-gold-cta/50 px-4 text-xs font-semibold text-gold-cta"
                    >
                      {isAr ? 'إلغاء من قائمة الانتظار' : 'Leave Waitlist'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={locked || isBusy}
                      onClick={() => void handleBook(s)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                    >
                      <span>
                        {locked
                          ? isAr
                            ? 'يتطلب ترقية الفئة'
                            : 'Tier Locked'
                          : remainingSeats === 0
                            ? isAr
                              ? 'انضم لقائمة الانتظار'
                              : 'Join Waitlist'
                            : isAr
                              ? 'حجز مقعد'
                              : 'Book Seat'}
                      </span>
                    </button>
                  )}
                </div>
              </motion.article>
            );
          })}
        </CertificateBadgeStaggerGroup>
      )}

      {/* Protected Replay Modal */}
      <AnimatePresence>
        {replaySession && replaySession.recordingLessonId ? (
          <motion.div
            key={replaySession.id}
            initial={backdropMotion.initial}
            animate={backdropMotion.animate}
            exit={backdropMotion.exit}
            transition={backdropMotion.transition}
            data-modal-backdrop
            className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={panelMotion.initial}
              animate={panelMotion.animate}
              exit={panelMotion.exit}
              transition={panelMotion.transition}
              data-modal-panel
              className="w-full max-w-4xl will-change-transform rounded-card border border-portal-border bg-portal-card p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-portal-ink">
                  {isAr ? replaySession.titleAr : replaySession.titleEn}
                </h3>
                <button
                  type="button"
                  onClick={() => setReplaySession(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-portal-border text-portal-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ProtectedVideoPlayer
                lessonId={replaySession.recordingLessonId}
                title={isAr ? replaySession.titleAr : replaySession.titleEn}
              />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
