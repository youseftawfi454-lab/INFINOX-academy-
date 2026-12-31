'use client';

import { useCallback } from 'react';
import { PortalInboxPanel } from '@/components/notifications/PortalInboxPanel';
import { PushOptInCard } from '@/components/notifications/PushOptInCard';
import { instructorsApi } from '@/portals/instructors/api';

export default function InstructorNotificationsPage() {
  const fetchNotifications = useCallback(
    (filter: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION') =>
      instructorsApi.listNotifications({ filter, page: 1, limit: 50 }),
    [],
  );

  const markRead = useCallback((id: string) => instructorsApi.markNotificationRead(id), []);
  const markAllRead = useCallback(() => instructorsApi.markAllNotificationsRead(), []);
  const getPublicKey = useCallback(() => instructorsApi.getPushPublicKey(), []);
  const getStatus = useCallback(() => instructorsApi.getPushStatus(), []);
  const subscribe = useCallback(
    (payload: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
      instructorsApi.subscribePush(payload),
    [],
  );
  const unsubscribe = useCallback((endpoint: string) => instructorsApi.unsubscribePush(endpoint), []);

  return (
    <div className="space-y-6">
      <PortalInboxPanel
        fetchNotifications={fetchNotifications}
        markRead={markRead}
        markAllRead={markAllRead}
        headerExtra={
          <PushOptInCard
            getPublicKey={getPublicKey}
            getStatus={getStatus}
            subscribe={subscribe}
            unsubscribe={unsubscribe}
          />
        }
      />
    </div>
  );
}
