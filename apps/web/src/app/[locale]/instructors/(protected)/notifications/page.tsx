'use client';

import { useCallback } from 'react';
import { PortalInboxPanel } from '@/components/notifications/PortalInboxPanel';
import { instructorsApi } from '@/portals/instructors/api';

export default function InstructorNotificationsPage() {
  const fetchNotifications = useCallback(
    (filter: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION') =>
      instructorsApi.listNotifications({ filter, page: 1, limit: 50 }),
    [],
  );

  const markRead = useCallback((id: string) => instructorsApi.markNotificationRead(id), []);
  const markAllRead = useCallback(() => instructorsApi.markAllNotificationsRead(), []);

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
