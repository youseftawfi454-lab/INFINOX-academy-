'use client';

import { useCallback } from 'react';
import { PortalInboxPanel } from '@/components/notifications/PortalInboxPanel';
import { PushOptInCard } from '@/components/notifications/PushOptInCard';
import { clientsApi } from '@/portals/clients/api';

export default function ClientNotificationsPage() {
  const fetchNotifications = useCallback(
    (filter: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION') =>
      clientsApi.listNotifications({ filter, page: 1, limit: 50 }),
    [],
  );

  const markRead = useCallback((id: string) => clientsApi.markNotificationRead(id), []);
  const markAllRead = useCallback(() => clientsApi.markAllNotificationsRead(), []);
  const getPublicKey = useCallback(() => clientsApi.getPushPublicKey(), []);
  const getStatus = useCallback(() => clientsApi.getPushStatus(), []);
  const subscribe = useCallback(
    (payload: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
      clientsApi.subscribePush(payload),
    [],
  );
  const unsubscribe = useCallback((endpoint: string) => clientsApi.unsubscribePush(endpoint), []);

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
