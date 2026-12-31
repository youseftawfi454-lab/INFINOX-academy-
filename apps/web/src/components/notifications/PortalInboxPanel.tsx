'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';
import {
  isSafeInternalActionPath,
  normalizeNotificationsEnvelope,
} from '@/lib/notifications/popup-dedupe';

export interface PortalNotificationItem {
  id: string;
  kind: 'NOTIFICATION' | 'ACTION_REQUEST';
  type: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  actionPath: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface PortalNotificationsResponse {
  items: PortalNotificationItem[];
  unreadCount: number;
  pendingActionCount: number;
}

interface PortalInboxPanelProps {
  compact?: boolean;
  viewAllHref?: string;
  headerExtra?: React.ReactNode;
  fetchNotifications: (
    filter: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION',
  ) => Promise<PortalNotificationsResponse>;
  markRead: (id: string) => Promise<unknown>;
  markAllRead: () => Promise<unknown>;
  onUnreadCountChange?: (unreadCount: number) => void;
}

export function PortalInboxPanel({
  compact = false,
  viewAllHref,
  headerExtra,
  fetchNotifications,
  markRead,
  markAllRead,
  onUnreadCountChange,
}: PortalInboxPanelProps) {
  const { locale, messages } = useLocale();
  const inboxText = messages.inbox;
  const loadErrorRef = useRef(inboxText.loadError);
  useEffect(() => {
    loadErrorRef.current = inboxText.loadError;
  }, [inboxText.loadError]);

  const [filter, setFilter] = useState<'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION'>('ALL');
  const [items, setItems] = useState<PortalNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingActionCount, setPendingActionCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const requestIdRef = useRef(0);

  const load = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const raw = await fetchNotifications(filter);
      if (reqId !== requestIdRef.current) return;
      const normalized = normalizeNotificationsEnvelope<PortalNotificationItem>(raw);
      setItems(compact ? normalized.items.slice(0, 5) : normalized.items);
      setUnreadCount(normalized.unreadCount);
      setPendingActionCount(normalized.pendingActionCount);
      onUnreadCountChange?.(normalized.unreadCount);
    } catch {
      if (reqId !== requestIdRef.current) return;
      setError(loadErrorRef.current);
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [compact, fetchNotifications, filter, onUnreadCountChange]);

  useEffect(() => {
    void load();
    return () => {
      // Invalidate any in-flight request when unmounting or switching filters
      requestIdRef.current += 1;
    };
  }, [load]);

  const handleMarkRead = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await markRead(id);
      await load();
    } catch {
      setError(loadErrorRef.current);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAll = async () => {
    setMarkingAll(true);
    setError(null);
    try {
      await markAllRead();
      await load();
    } catch {
      setError(loadErrorRef.current);
    } finally {
      setMarkingAll(false);
    }
  };

  const tabs: Array<{ key: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION'; label: string }> = [
    { key: 'ALL', label: inboxText.filterAll },
    { key: 'UNREAD', label: `${inboxText.filterUnread} (${unreadCount})` },
    { key: 'ACTION_REQUEST', label: `${inboxText.filterActions} (${pendingActionCount})` },
    { key: 'NOTIFICATION', label: inboxText.filterNotifications },
  ];

  return (
    <section className="rounded-3xl border border-[var(--infx-border-subtle)] bg-[var(--infx-bg-surface)] p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F5C400]/25 bg-[#F5C400]/10 text-[#F5C400]">
            <Bell className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-[var(--infx-text-primary)]">{inboxText.title}</h2>
            <p className="mt-0.5 text-xs text-[var(--infx-text-secondary)]">{inboxText.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            title={locale === 'ar' ? 'تحديث' : 'Refresh'}
            aria-label={locale === 'ar' ? 'تحديث' : 'Refresh'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--infx-border-strong)] bg-[var(--infx-bg-elevated)] text-[var(--infx-text-secondary)] transition hover:border-[#F5C400]/50 hover:text-[var(--infx-text-primary)] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAll()}
              disabled={markingAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--infx-border-strong)] bg-[var(--infx-bg-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--infx-text-primary)] transition hover:border-[#F5C400]/50 disabled:opacity-60"
            >
              {markingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}
              <span>{inboxText.markAllRead}</span>
            </button>
          )}
          {compact && viewAllHref && (
            <Link
              href={viewAllHref}
              className="inline-flex items-center gap-1 rounded-xl border border-[#F5C400]/30 bg-[#F5C400]/10 px-3 py-1.5 text-xs font-bold text-[#F5C400] hover:bg-[#F5C400]/20"
            >
              <span>{inboxText.viewAll}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {headerExtra ? <div className="mt-4">{headerExtra}</div> : null}

      {!compact && (
        <div className="mt-4 flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                filter === tab.key
                  ? 'bg-[#F5C400] text-black'
                  : 'border border-[var(--infx-border-subtle)] bg-[var(--infx-bg-elevated)] text-[var(--infx-text-secondary)] hover:text-[var(--infx-text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-400">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 px-2.5 py-1 text-[11px] font-bold text-red-300 hover:bg-red-500/15"
          >
            <RefreshCw className="h-3 w-3" />
            <span>{locale === 'ar' ? 'إعادة المحاولة' : 'Retry'}</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="mt-6 flex items-center justify-center py-8 text-xs text-[var(--infx-text-muted)]">
          <Loader2 className="me-2 h-4 w-4 animate-spin text-[#F5C400]" />
          <span>{inboxText.loading}</span>
        </div>
      ) : items.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-[var(--infx-border-subtle)] px-4 py-10 text-center">
          <Bell className="mx-auto h-7 w-7 text-[var(--infx-text-muted)]" />
          <p className="mt-2 text-sm font-bold text-[var(--infx-text-primary)]">{inboxText.emptyTitle}</p>
          <p className="mt-1 text-xs text-[var(--infx-text-muted)]">{inboxText.emptyBody}</p>
        </div>
      ) : (
        <ul className="mt-5 grid gap-3">
          {items.map((item) => {
            const isAction = item.kind === 'ACTION_REQUEST';
            const unread = !item.readAt;
            const title = locale === 'ar' ? item.titleAr : item.titleEn;
            const body = locale === 'ar' ? item.bodyAr : item.bodyEn;
            return (
              <li
                key={item.id}
                className={`rounded-2xl border p-4 transition ${
                  isAction
                    ? unread
                      ? 'border-[#F5C400]/50 bg-[#F5C400]/5'
                      : 'border-[#F5C400]/25 bg-[var(--infx-bg-elevated)]'
                    : unread
                      ? 'border-orange-500/35 bg-orange-500/5'
                      : 'border-[var(--infx-border-subtle)] bg-[var(--infx-bg-elevated)]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                        isAction
                          ? 'bg-[#F5C400] text-black'
                          : 'border border-[var(--infx-border-strong)] bg-[var(--infx-bg-surface)] text-[var(--infx-text-secondary)]'
                      }`}
                    >
                      {isAction ? (
                        <ClipboardCheck className="h-3 w-3" />
                      ) : (
                        <Bell className="h-3 w-3" />
                      )}
                      {isAction ? inboxText.badgeActionRequest : inboxText.badgeNotification}
                    </span>
                    {unread && (
                      <span className="h-2 w-2 rounded-full bg-[#FF6B00]" aria-label={inboxText.unread} />
                    )}
                    <h3 className="text-sm font-extrabold text-[var(--infx-text-primary)]">{title}</h3>
                  </div>
                  <span dir="ltr" className="text-[11px] text-[var(--infx-text-muted)]">
                    {new Date(item.createdAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[var(--infx-text-secondary)]">{body}</p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {isAction && isSafeInternalActionPath(item.actionPath) && (
                    <Link
                      href={`/${locale}${item.actionPath}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#F5C400] px-3 py-1.5 text-xs font-black text-black hover:bg-[#ffcf1a]"
                    >
                      <span>{inboxText.openAction}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                  {unread ? (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleMarkRead(item.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--infx-border-strong)] bg-[var(--infx-bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--infx-text-primary)] hover:border-emerald-500/40 disabled:opacity-60"
                    >
                      {busyId === item.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      )}
                      <span>{inboxText.markRead}</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{inboxText.read}</span>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
