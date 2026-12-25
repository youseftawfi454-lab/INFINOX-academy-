'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { CalendarClock, PlayCircle, X } from 'lucide-react';
import { ConfirmActionModal, StatusBadge } from '@/components/dashboard/DashboardKit';
import { ProtectedVideoPlayer } from '@/components/video/ProtectedVideoPlayer';
import { EmptyState, ListSkeleton, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { liveSessionsApi } from '@/lib/api/services';
import type { LiveSessionItem } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function StudentLiveSessionsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [sessions, setSessions] = useState<LiveSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [cancelTarget, setCancelTarget] = useState<LiveSessionItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [replaySession, setReplaySession] = useState<LiveSessionItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await liveSessionsApi.list();
      setSessions(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleBook = async (sessionId: string) => {
    setBusyId(sessionId);
    setError(null);
    try {
      await liveSessionsApi.bookSeat(sessionId);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setBusyId(cancelTarget.id);
    setError(null);
    try {
      await liveSessionsApi.cancelBooking(cancelTarget.id);
      setCancelTarget(null);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  const handleJoin = async (sessionId: string) => {
    setBusyId(sessionId);
    setError(null);
    try {
      const { joinUrl } = await liveSessionsApi.getJoinToken(sessionId);
      if (joinUrl.startsWith('https://') || joinUrl.startsWith('http://')) {
        window.open(joinUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">{messages.student.navLive}</h2>
        <p className="text-xs text-ink-secondary">{messages.student.liveSubtitle}</p>
      </div>

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}

      {replaySession && replaySession.recordingLessonId ? (
        <section className="rounded-card border border-copper-core/60 bg-[#0d0d0d] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">
              {locale === 'ar' ? replaySession.titleAr : replaySession.titleEn}
            </h3>
            <button
              type="button"
              onClick={() => setReplaySession(null)}
              aria-label={messages.common.close}
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-line-dark text-ink-muted hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <ProtectedVideoPlayer
            lessonId={replaySession.recordingLessonId}
            title={locale === 'ar' ? replaySession.titleAr : replaySession.titleEn}
          />
        </section>
      ) : null}

      {loading ? (
        <ListSkeleton rows={4} />
      ) : sessions.length === 0 ? (
        <EmptyState title={messages.live.emptyTitle} description={messages.live.emptyDesc} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {sessions.map((s) => {
            const booked = s.myBookingStatus === 'CONFIRMED' || s.myBookingStatus === 'WAITLISTED';
            return (
              <article
                key={s.id}
                className="flex flex-col justify-between rounded-card border border-line-dark bg-[#121212] p-5 space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={s.status} />
                      {s.myBookingStatus && s.myBookingStatus !== 'CANCELLED' ? (
                        <StatusBadge status={s.myBookingStatus} />
                      ) : null}
                    </div>
                    <TierBadge tier={s.requiredTier} />
                  </div>
                  <h3 className="text-sm font-bold text-white">
                    {locale === 'ar' ? s.titleAr : s.titleEn}
                  </h3>
                  <p className="text-xs text-ink-secondary line-clamp-2">
                    {locale === 'ar' ? s.descriptionAr : s.descriptionEn}
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3.5 w-3.5 text-copper-amber" />
                      <span dir="ltr" className="font-mono">
                        {new Date(s.startAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US')}
                      </span>
                    </span>
                    <span dir="ltr" className="font-mono">
                      {s.bookedCount}/{s.capacity}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-line-dark pt-3">
                  {s.status === 'LIVE' && booked ? (
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => void handleJoin(s.id)}
                      className="inline-flex h-9 items-center rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold"
                    >
                      {messages.live.joinNow}
                    </button>
                  ) : null}

                  {s.status === 'ENDED' && s.recordingLessonId ? (
                    <button
                      type="button"
                      onClick={() => setReplaySession(s)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-gold-cta/60 px-3 text-xs font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
                    >
                      <PlayCircle className="h-4 w-4" />
                      <span>{messages.student.watchReplay}</span>
                    </button>
                  ) : null}

                  {s.status === 'SCHEDULED' && !booked ? (
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => void handleBook(s.id)}
                      className="inline-flex h-9 items-center rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold disabled:opacity-50"
                    >
                      {s.bookedCount >= s.capacity ? messages.live.joinWaitlist : messages.live.bookSeat}
                    </button>
                  ) : null}

                  {s.status === 'SCHEDULED' && booked ? (
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => setCancelTarget(s)}
                      className="inline-flex h-9 items-center rounded-cta border border-copper-glow/60 px-3 text-xs font-semibold text-copper-amber hover:bg-copper-deep/30"
                    >
                      {messages.live.cancelSeat}
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(cancelTarget)}
        title={messages.live.cancelSeat}
        description={messages.student.cancelBookingConfirmDesc}
        confirmLabel={messages.live.cancelSeat}
        busy={Boolean(cancelTarget && busyId === cancelTarget.id)}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => void handleConfirmCancel()}
      />
    </div>
  );
}
