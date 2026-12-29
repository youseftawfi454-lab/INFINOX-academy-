'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Clock,
  ExternalLink,
  Loader2,
  PlayCircle,
  Radio,
  User,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  getModalBackdropMotionProps,
  getModalPanelMotionProps,
} from '@/components/dashboard/modal-motion';
import { liveSessionsApi } from '@/lib/api/services';
import { isProblemDetailsError } from '@/lib/api/http-client';
import type { LiveSessionItem } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { isSafeHttpUrl } from '@/lib/security/safe-text';
import { ProtectedVideoPlayer } from '@/components/video/ProtectedVideoPlayer';
import {
  CardGridSkeleton,
  EmptyState,
  ProblemAlert,
  TierBadge,
} from '@/components/ui/StateBlocks';

type SessionTab = 'upcoming' | 'live' | 'ended';

function formatCountdownLabel(targetIso: string, nowMs: number | null): string {
  if (nowMs === null) return '--:--:--';
  const diffSec = Math.floor((Date.parse(targetIso) - nowMs) / 1000);
  if (!Number.isFinite(diffSec) || diffSec <= 0) return '00:00:00';
  const days = Math.floor(diffSec / 86400);
  const hrs = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (days > 0) return `${days}d ${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LiveSessionsClient({
  locale,
  initialItems,
}: {
  locale: SupportedLocale;
  initialItems: LiveSessionItem[];
}) {
  const router = useRouter();
  const { messages } = useLocale();
  const { isDark } = useTheme();
  const { user, hasTierAtLeast } = useAuth();

  const [sessions, setSessions] = useState<LiveSessionItem[]>(initialItems);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [tab, setTab] = useState<SessionTab>('upcoming');
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [bookingMap, setBookingMap] = useState<Record<string, 'CONFIRMED' | 'WAITLISTED' | null>>({});
  const [raceMessage, setRaceMessage] = useState<string | null>(null);
  const [replaySession, setReplaySession] = useState<LiveSessionItem | null>(null);

  const loadSessions = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const list = user
        ? await liveSessionsApi.list()
        : await fetch('/api/public/live-sessions', { cache: 'no-store' }).then(async (r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const data = (await r.json()) as { items: LiveSessionItem[] };
            return data.items;
          });
      setSessions(list);
      const seededBookings: Record<string, 'CONFIRMED' | 'WAITLISTED' | null> = {};
      list.forEach((s) => {
        if (s.myBookingStatus === 'CONFIRMED' || s.myBookingStatus === 'WAITLISTED') {
          seededBookings[s.id] = s.myBookingStatus;
        }
      });
      setBookingMap((prev) => ({ ...seededBookings, ...prev }));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void loadSessions();
    }
  }, [user, loadSessions]);

  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const filtered = useMemo(() => {
    return sessions.filter((s) => {
      if (tab === 'live') return s.status === 'LIVE';
      if (tab === 'ended') return s.status === 'ENDED';
      return s.status === 'SCHEDULED';
    });
  }, [sessions, tab]);

  const groupedByDate = useMemo(() => {
    const groups: Record<string, LiveSessionItem[]> = {};
    for (const session of filtered) {
      const dateKey = new Date(session.startAt).toLocaleDateString(
        locale === 'ar' ? 'ar-AE' : 'en-GB',
        { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' },
      );
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(session);
    }
    return Object.entries(groups);
  }, [filtered, locale]);

  const handleBook = async (session: LiveSessionItem) => {
    if (!user) {
      router.push(
        `/${locale}/clients/login?next=${encodeURIComponent(`/${locale}/live-sessions`)}`,
      );
      return;
    }
    setError(null);
    setRaceMessage(null);
    setBusySessionId(session.id);
    try {
      const res = await liveSessionsApi.bookSeat(session.id);
      setBookingMap((prev) => ({ ...prev, [session.id]: res.status }));
      if (res.status === 'CONFIRMED') {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === session.id ? { ...s, bookedCount: Math.min(s.capacity, s.bookedCount + 1) } : s,
          ),
        );
      } else {
        setRaceMessage(messages.live.waitlistJoinedNote);
      }
    } catch (err) {
      if (isProblemDetailsError(err) && err.status === 409) {
        setRaceMessage(messages.live.seatRaceConflictNote);
        await loadSessions();
      } else {
        setError(err);
      }
    } finally {
      setBusySessionId(null);
    }
  };

  const handleCancel = async (session: LiveSessionItem) => {
    setError(null);
    setBusySessionId(session.id);
    try {
      const prevStatus = bookingMap[session.id];
      await liveSessionsApi.cancelBooking(session.id);
      setBookingMap((prev) => ({ ...prev, [session.id]: null }));
      if (prevStatus === 'CONFIRMED') {
        setSessions((prev) =>
          prev.map((s) => (s.id === session.id ? { ...s, bookedCount: Math.max(0, s.bookedCount - 1) } : s)),
        );
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusySessionId(null);
    }
  };

  const handleJoin = async (sessionId: string) => {
    setError(null);
    setBusySessionId(sessionId);
    try {
      const tokenResp = await liveSessionsApi.getJoinToken(sessionId);
      if (tokenResp.joinUrl && isSafeHttpUrl(tokenResp.joinUrl)) {
        window.location.assign(tokenResp.joinUrl);
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusySessionId(null);
    }
  };

  const tabItems: Array<{ id: SessionTab; label: string }> = [
    { id: 'upcoming', label: messages.live.tabUpcoming },
    { id: 'live', label: messages.live.tabLiveNow },
    { id: 'ended', label: messages.live.tabEnded },
  ];

  return (
    <div className="mx-auto max-w-academy px-4 py-10 sm:px-6 lg:px-8 space-y-8 text-portal-ink">
      <section
        className={`rounded-card border border-portal-border p-6 sm:p-8 space-y-2 ${
          isDark
            ? 'bg-[radial-gradient(circle_at_85%_0%,rgba(255,106,0,0.22),rgba(10,10,10,0.96)_58%)]'
            : 'bg-[radial-gradient(circle_at_85%_0%,rgba(255,106,0,0.12),rgba(255,255,255,0.98)_60%)]'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-copper-amber">
          <Radio className="h-4 w-4" aria-hidden="true" />
          <span>{messages.live.kicker}</span>
        </span>
        <h1 className="text-2xl font-bold text-portal-ink sm:text-3xl">{messages.live.title}</h1>
        <p className="max-w-2xl text-sm text-portal-secondary">{messages.live.subtitle}</p>
      </section>

      <div className="flex flex-wrap items-center gap-2 border-b border-portal-border pb-4">
        {tabItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex h-10 items-center rounded-cta border px-5 text-xs font-bold transition-colors ${
              tab === item.id
                ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                : 'border-portal-border bg-portal-card text-portal-secondary hover:border-copper-core hover:text-portal-ink'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {raceMessage ? (
        <div className="rounded-card border border-gold-cta/50 bg-portal-accentSurface px-4 py-3 text-xs text-copper-core">
          {raceMessage}
        </div>
      ) : null}

      <ProblemAlert error={error} onRetry={() => void loadSessions()} />

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : groupedByDate.length === 0 ? (
        <EmptyState
          title={messages.live.emptyTitle}
          description={messages.live.emptyDesc}
        />
      ) : (
        <div className="space-y-8">
          {groupedByDate.map(([dateHeading, daySessions]) => (
            <div key={dateHeading} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-copper-amber">
                <Calendar className="h-4 w-4" />
                <span>{dateHeading}</span>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                {daySessions.map((session) => {
                  const title = locale === 'ar' ? session.titleAr : session.titleEn;
                  const desc = locale === 'ar' ? session.descriptionAr : session.descriptionEn;
                  const seatsLeft = Math.max(0, session.capacity - session.bookedCount);
                  const occupancyPct = Math.min(
                    100,
                    session.capacity > 0 ? Math.round((session.bookedCount / session.capacity) * 100) : 0,
                  );
                  const myStatus = bookingMap[session.id] ?? null;
                  const busy = busySessionId === session.id;
                  const locked = !hasTierAtLeast(session.requiredTier);
                  const isLiveNow = session.status === 'LIVE';
                  const isEnded = session.status === 'ENDED';

                  return (
                    <article
                      key={session.id}
                      className="flex flex-col rounded-card border border-portal-border bg-portal-card p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 text-[11px] font-bold ${
                            isLiveNow
                              ? 'border-copper-glow bg-portal-accentSurface text-gold-cta'
                              : isEnded
                                ? 'border-portal-border bg-portal-elevated text-portal-muted'
                                : 'border-copper-core/50 bg-portal-accentSurface text-copper-amber'
                          }`}
                        >
                          {isLiveNow ? <Radio className="h-3.5 w-3.5 animate-pulse" /> : <Clock className="h-3.5 w-3.5" />}
                          <span>
                            {isLiveNow
                              ? messages.live.statusLiveNow
                              : isEnded
                                ? messages.live.statusEnded
                                : formatCountdownLabel(session.startAt, nowMs)}
                          </span>
                        </span>
                        <TierBadge tier={session.requiredTier} locked={locked} />
                      </div>

                      <div className="space-y-1.5">
                        <h2 className="text-lg font-bold text-portal-ink">{title}</h2>
                        <p className="text-xs leading-relaxed text-portal-secondary">{desc}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-portal-secondary">
                        <span className="inline-flex items-center gap-1.5">
                          <User className="h-3.5 w-3.5 text-copper-amber" />
                          {session.instructor.user.fullName}
                        </span>
                        <span dir="ltr" className="font-mono text-[11px] text-portal-muted">
                          {new Date(session.startAt).toLocaleTimeString('en-GB', {
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'UTC',
                          })}{' '}
                          ({session.timezone})
                        </span>
                      </div>

                      {!isEnded ? (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="inline-flex items-center gap-1 text-portal-secondary">
                              <Users className="h-3.5 w-3.5" />
                              {messages.live.seatsLeftLabel}: <strong dir="ltr" className="text-portal-ink">{seatsLeft}</strong>
                            </span>
                            <span dir="ltr" className="font-mono text-portal-muted">
                              {session.bookedCount}/{session.capacity}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-portal-elevated">
                            <div
                              className={`h-full transition-all ${
                                seatsLeft === 0 ? 'bg-copper-glow' : 'bg-gradient-to-r from-copper-core to-gold-cta'
                              }`}
                              style={{ width: `${occupancyPct}%` }}
                            />
                          </div>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-2 border-t border-portal-border pt-4">
                        {isEnded ? (
                          session.recordingLessonId ? (
                            <button
                              type="button"
                              onClick={() => setReplaySession(session)}
                              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover"
                            >
                              <PlayCircle className="h-4 w-4" />
                              <span>{messages.live.watchRecordingButton}</span>
                            </button>
                          ) : (
                            <span className="text-xs text-portal-muted">{messages.live.noRecordingYet}</span>
                          )
                        ) : myStatus === 'CONFIRMED' ? (
                          <>
                            {isLiveNow ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleJoin(session.id)}
                                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold"
                              >
                                <ExternalLink className="h-4 w-4" />
                                <span>{messages.live.joinStreamButton}</span>
                              </button>
                            ) : (
                              <span className="inline-flex h-10 flex-1 items-center justify-center rounded-cta border border-emerald-500/40 bg-emerald-950/30 text-xs font-semibold text-emerald-400">
                                {messages.live.confirmedBadge}
                              </span>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCancel(session)}
                              className="inline-flex h-10 items-center rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-secondary hover:border-copper-glow hover:text-portal-ink"
                            >
                              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : messages.live.cancelBookingButton}
                            </button>
                          </>
                        ) : myStatus === 'WAITLISTED' ? (
                          <>
                            <span className="inline-flex h-10 flex-1 items-center justify-center rounded-cta border border-gold-cta/50 bg-gold-cta/10 text-xs font-semibold text-copper-core">
                              {messages.live.waitlistedBadge}
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleCancel(session)}
                              className="inline-flex h-10 items-center rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-secondary hover:border-copper-glow"
                            >
                              {messages.live.leaveWaitlistButton}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={busy || locked}
                            onClick={() => void handleBook(session)}
                            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                          >
                            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                            <span>
                              {seatsLeft === 0
                                ? messages.live.joinWaitlistButton
                                : messages.live.bookSeatButton}
                            </span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Protected Replay Modal for Ended Live Sessions — ZERO raw MP4 URLs */}
      <LiveSessionReplayModal
        replaySession={replaySession}
        locale={locale}
        closeLabel={messages.common.close}
        onClose={() => setReplaySession(null)}
      />
    </div>
  );
}

function LiveSessionReplayModal({
  replaySession,
  locale,
  closeLabel,
  onClose,
}: {
  replaySession: LiveSessionItem | null;
  locale: SupportedLocale;
  closeLabel: string;
  onClose: () => void;
}) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const backdropMotion = getModalBackdropMotionProps(shouldReduceMotion);
  const panelMotion = getModalPanelMotionProps(shouldReduceMotion);

  return (
    <AnimatePresence>
      {replaySession && replaySession.recordingLessonId ? (
        <motion.div
          key={replaySession.id}
          initial={backdropMotion.initial}
          animate={backdropMotion.animate}
          exit={backdropMotion.exit}
          transition={backdropMotion.transition}
          data-modal-backdrop
          className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={panelMotion.initial}
            animate={panelMotion.animate}
            exit={panelMotion.exit}
            transition={panelMotion.transition}
            data-modal-panel
            className="w-full max-w-4xl will-change-transform space-y-3 rounded-card border border-portal-border bg-portal-card p-4 sm:p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="truncate text-base font-bold text-portal-ink">
                {locale === 'ar' ? replaySession.titleAr : replaySession.titleEn}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="inline-flex h-9 w-9 items-center justify-center rounded-cta border border-portal-border text-portal-ink hover:border-gold-cta"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ProtectedVideoPlayer
              lessonId={replaySession.recordingLessonId}
              title={locale === 'ar' ? replaySession.titleAr : replaySession.titleEn}
            />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

