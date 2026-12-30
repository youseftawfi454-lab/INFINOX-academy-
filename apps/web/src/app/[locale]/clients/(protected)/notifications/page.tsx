'use client';

import { useCallback } from 'react';
import { PortalInboxPanel } from '@/components/notifications/PortalInboxPanel';
import { clientsApi } from '@/portals/clients/api';

export default function ClientNotificationsPage() {
  const fetchNotifications = useCallback(
    (filter: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION') =>
      clientsApi.listNotifications({ filter, page: 1, limit: 50 }),
    [],
  );

  const markRead = useCallback((id: string) => clientsApi.markNotificationRead(id), []);
  const markAllRead = useCallback(() => clientsApi.markAllNotificationsRead(), []);

  return (
    <div className="space-y-6">
      <PortalInboxPanel
        fetchNotifications={fetchNotifications}
        markRead={markRead}
        markAllRead={markAllRead}
      />
    </div>
  );
}
