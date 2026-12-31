'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Bell, CheckCircle2, ClipboardCheck, X } from 'lucide-react';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import {
  isSafeInternalActionPath,
  normalizeNotificationsEnvelope,
  readShownNotificationIds,
  saveShownNotificationIds,
  selectNewPopupCandidates,
} from '@/lib/notifications/popup-dedupe';
import type {
  PortalNotificationItem,
  PortalNotificationsResponse,
} from './PortalInboxPanel';

interface NotificationPopUpListenerProps {
  userId: string;
  locale: SupportedLocale;
  inboxHref: string;
  fetchUnread: () => Promise<PortalNotificationsResponse>;
  markRead: (id: string) => Promise<unknown>;
  onUnreadCountChange?: (count: number) => void;
  pollIntervalMs?: number;
}

export function NotificationPopUpListener({
  userId,
  locale,
  inboxHref,
  fetchUnread,
  markRead,
  onUnreadCountChange,
  pollIntervalMs = 25000,
}: NotificationPopUpListenerProps) {
  const { messages } = useLocale();
  const shouldReduceMotion = Boolean(useReducedMotion());

  const [toastQueue, setToastQueue] = useState<PortalNotificationItem[]>([]);
  const [actionModal, setActionModal] = useState<PortalNotificationItem | null>(null);

  const knownIdsRef = useRef<string[]>([]);
  const baselineSeededRef = useRef(false);
  const stoppedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const pollRef = useRef<() => Promise<void>>(async () => undefined);

  const activeToast = toastQueue[0] ?? null;

  const scheduleNext = useCallback(
    (runFn: () => void) => {
      if (stoppedRef.current) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(runFn, pollIntervalMs);
    },
    [pollIntervalMs],
  );

  const poll = useCallback(async () => {
    if (stoppedRef.current || inFlightRef.current) return;
    if (typeof document !== 'undefined' && document.hidden) {
      scheduleNext(() => {
        void pollRef.current();
      });
      return;
    }

    inFlightRef.current = true;
    try {
      const raw = await fetchUnread();
      if (stoppedRef.current) return;
      const normalized = normalizeNotificationsEnvelope<PortalNotificationItem>(raw);
      onUnreadCountChange?.(normalized.unreadCount);

      const { nextKnownIds, newItems } = selectNewPopupCandidates(
        normalized.items,
        knownIdsRef.current,
        !baselineSeededRef.current,
      );

      baselineSeededRef.current = true;
      knownIdsRef.current = nextKnownIds;
      saveShownNotificationIds(userId, nextKnownIds);

      if (newItems.length > 0) {
        const latestAction = [...newItems]
          .reverse()
          .find((item) => item.kind === 'ACTION_REQUEST' || Boolean(item.actionPath));
        const normalToasts = newItems.filter((item) => item.id !== latestAction?.id);

        if (latestAction) {
          setActionModal(latestAction);
        }
        if (normalToasts.length > 0) {
          setToastQueue((prev) => [...prev, ...normalToasts].slice(-5));
        }
      }
    } catch (err: unknown) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      if (status === 401 || status === 403) {
        stoppedRef.current = true;
        return;
      }
    } finally {
      inFlightRef.current = false;
      if (!stoppedRef.current) {
        scheduleNext(() => {
          void pollRef.current();
        });
      }
    }
  }, [fetchUnread, onUnreadCountChange, scheduleNext, userId]);

  useEffect(() => {
    pollRef.current = poll;
  }, [poll]);

  useEffect(() => {
    if (!userId) return;
    pollRef.current = poll;
    stoppedRef.current = false;
    const stored = readShownNotificationIds(userId);
    knownIdsRef.current = stored;
    baselineSeededRef.current = stored.length > 0;

    void poll();

    const handleVisibility = () => {
      if (!document.hidden && !stoppedRef.current) {
        void poll();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stoppedRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [poll, userId]);

  useEffect(() => {
    if (!activeToast) return;
    const id = setTimeout(() => {
      setToastQueue((prev) => prev.slice(1));
    }, 9000);
    return () => clearTimeout(id);
  }, [activeToast]);

  const handleMarkAndDismiss = async (item: PortalNotificationItem, isModal: boolean) => {
    if (isModal) {
      setActionModal(null);
    } else {
      setToastQueue((prev) => prev.filter((t) => t.id !== item.id));
    }
    try {
      await markRead(item.id);
      const refreshed = await fetchUnread();
      const normalized = normalizeNotificationsEnvelope<PortalNotificationItem>(refreshed);
      onUnreadCountChange?.(normalized.unreadCount);
    } catch {
      // Non-critical
    }
  };

  return (
    <>
      {/* Sleek corner toast for standard one-way notifications */}
      <AnimatePresence>
        {activeToast && !actionModal ? (
          <motion.div
            key={activeToast.id}
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-20 end-4 z-50 w-[min(92vw,360px)] rounded-2xl border border-[#F5C400]/40 bg-[#0A0A0A]/95 p-4 shadow-2xl backdrop-blur-md lg:bottom-6"
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-copper-glow/50 bg-copper-glow/15 text-gold-cta">
                <Bell className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-xs font-extrabold text-white">
                    {locale === 'ar' ? activeToast.titleAr : activeToast.titleEn}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setToastQueue((prev) => prev.slice(1))}
                    aria-label={messages.common.close}
                    className="text-zinc-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="line-clamp-3 text-[11px] leading-relaxed text-zinc-300">
                  {locale === 'ar' ? activeToast.bodyAr : activeToast.bodyEn}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  <Link
                    href={inboxHref}
                    onClick={() => setToastQueue((prev) => prev.slice(1))}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#F5C400] px-2.5 py-1 text-[10px] font-black text-black hover:bg-[#ffcf1a]"
                  >
                    <span>{messages.inbox.viewAll}</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleMarkAndDismiss(activeToast, false)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1 text-[10px] font-bold text-zinc-200 hover:border-emerald-500/50"
                  >
                    <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    <span>{messages.inbox.markRead}</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Prominent one-way Action Request modal */}
      <AnimatePresence>
        {actionModal ? (
          <motion.div
            key={actionModal.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.22 }}
              className="w-full max-w-md rounded-3xl border border-[#F5C400]/50 bg-[#0A0A0A] p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5C400] text-black">
                    <ClipboardCheck className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#F5C400]">
                      {actionModal.kind === 'ACTION_REQUEST'
                        ? messages.inbox.badgeActionRequest
                        : messages.inbox.badgeNotification}
                    </p>
                    <h3 className="text-base font-extrabold text-white">
                      {locale === 'ar' ? actionModal.titleAr : actionModal.titleEn}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  aria-label={messages.common.close}
                  className="text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="text-sm leading-relaxed text-zinc-200">
                {locale === 'ar' ? actionModal.bodyAr : actionModal.bodyEn}
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => void handleMarkAndDismiss(actionModal, true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-cta border border-zinc-700 px-4 text-xs font-bold text-zinc-200 hover:border-emerald-500/50"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>{locale === 'ar' ? 'تم الاطلاع' : 'Acknowledge'}</span>
                </button>
                {isSafeInternalActionPath(actionModal.actionPath) ? (
                  <Link
                    href={`/${locale}${actionModal.actionPath}`}
                    onClick={() => void handleMarkAndDismiss(actionModal, true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-[#F5C400] px-5 text-xs font-black text-black hover:bg-[#ffcf1a]"
                  >
                    <span>{messages.inbox.openAction}</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <Link
                    href={inboxHref}
                    onClick={() => void handleMarkAndDismiss(actionModal, true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-[#F5C400] px-5 text-xs font-black text-black hover:bg-[#ffcf1a]"
                  >
                    <span>{messages.inbox.viewAll}</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                )}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
