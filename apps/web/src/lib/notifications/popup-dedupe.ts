export interface PopupNotificationCandidate {
  id: string;
  kind: 'NOTIFICATION' | 'ACTION_REQUEST';
  readAt: string | null;
  actionPath: string | null;
  createdAt: string;
}

const MAX_SHOWN_IDS = 100;
const STORAGE_PREFIX = 'infinox_popup_seen_v1:';

export function isSafeInternalActionPath(path: string | null | undefined): path is string {
  return Boolean(path && /^\/(?!\/)[a-zA-Z0-9/_-]{1,250}$/.test(path));
}

export function getPopupStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

export function readShownNotificationIds(userId: string): string[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    const raw = window.localStorage.getItem(getPopupStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string').slice(-MAX_SHOWN_IDS);
  } catch {
    return [];
  }
}

export function saveShownNotificationIds(userId: string, ids: string[]): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const deduped = Array.from(new Set(ids)).slice(-MAX_SHOWN_IDS);
    window.localStorage.setItem(getPopupStorageKey(userId), JSON.stringify(deduped));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/**
 * Selects only newly-arrived unread items that have not been displayed yet.
 * On the very first poll (no baseline in memory/storage), seeds all existing
 * unread IDs without flooding the user with historical pop-ups.
 */
export function selectNewPopupCandidates<T extends PopupNotificationCandidate>(
  items: T[],
  knownIds: string[],
  isInitialBaseline: boolean,
): { nextKnownIds: string[]; newItems: T[] } {
  const knownSet = new Set(knownIds);
  const unreadItems = items.filter((item) => item && typeof item.id === 'string' && !item.readAt);

  if (isInitialBaseline) {
    const seeded = [...knownIds, ...unreadItems.map((i) => i.id)];
    return {
      nextKnownIds: Array.from(new Set(seeded)).slice(-MAX_SHOWN_IDS),
      newItems: [],
    };
  }

  const newItems = unreadItems
    .filter((item) => !knownSet.has(item.id))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const merged = [...knownIds, ...newItems.map((i) => i.id)];
  return {
    nextKnownIds: Array.from(new Set(merged)).slice(-MAX_SHOWN_IDS),
    newItems,
  };
}

/**
 * Safely normalizes either an envelope object or a bare array into PortalNotificationsResponse.
 */
export function normalizeNotificationsEnvelope<T extends { readAt: string | null; kind?: string }>(
  payload: unknown,
): { items: T[]; unreadCount: number; pendingActionCount: number } {
  if (Array.isArray(payload)) {
    const items = payload as T[];
    const unreadCount = items.filter((i) => !i.readAt).length;
    const pendingActionCount = items.filter(
      (i) => !i.readAt && i.kind === 'ACTION_REQUEST',
    ).length;
    return { items, unreadCount, pendingActionCount };
  }

  if (payload && typeof payload === 'object') {
    const rec = payload as {
      items?: unknown;
      unreadCount?: unknown;
      pendingActionCount?: unknown;
    };
    const items = Array.isArray(rec.items) ? (rec.items as T[]) : [];
    const unreadCount =
      typeof rec.unreadCount === 'number' && Number.isFinite(rec.unreadCount)
        ? rec.unreadCount
        : items.filter((i) => !i.readAt).length;
    const pendingActionCount =
      typeof rec.pendingActionCount === 'number' && Number.isFinite(rec.pendingActionCount)
        ? rec.pendingActionCount
        : items.filter((i) => !i.readAt && i.kind === 'ACTION_REQUEST').length;
    return { items, unreadCount, pendingActionCount };
  }

  return { items: [], unreadCount: 0, pendingActionCount: 0 };
}
