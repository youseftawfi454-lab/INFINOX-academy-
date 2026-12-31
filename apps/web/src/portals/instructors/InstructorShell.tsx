'use client';

import { useCallback, useMemo, useState } from 'react';
import {
  Bell,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  LifeBuoy,
  MessageSquare,
  Radio,
  Star,
  UserCog,
  Users,
} from 'lucide-react';
import { NotificationPopUpListener } from '@/components/notifications/NotificationPopUpListener';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { PortalShellFrame, type PortalNavItem } from '@/portals/shared/PortalAuthCore';
import { instructorsApi } from './api';
import { useInstructorAuth } from './auth-context';

export function InstructorShell({
  locale,
  children,
}: {
  locale: SupportedLocale;
  children: React.ReactNode;
}) {
  const { messages } = useLocale();
  const auth = useInstructorAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnread = useCallback(
    () => instructorsApi.listNotifications({ filter: 'UNREAD', page: 1, limit: 20 }),
    [],
  );
  const markNotificationRead = useCallback((id: string) => instructorsApi.markNotificationRead(id), []);

  const navItems: PortalNavItem[] = useMemo(
    () => [
      {
        href: `/${locale}/instructors`,
        label: messages.admin?.navOverview || 'لوحة القيادة والنظرة العامة',
        icon: LayoutDashboard,
      },
      {
        href: `/${locale}/instructors/notifications`,
        label: messages.inbox?.title || 'الإشعارات وطلبات الإجراء',
        icon: Bell,
        badgeCount: unreadCount > 0 ? unreadCount : undefined,
      },
      {
        href: `/${locale}/instructors/courses`,
        label: messages.admin?.navCourses || 'إدارة الكورسات والدروس',
        icon: GraduationCap,
      },
      {
        href: `/${locale}/instructors/quizzes`,
        label: messages.admin?.navQuizzes || 'الاختبارات والتصحيح المقالي',
        icon: ClipboardCheck,
      },
      {
        href: `/${locale}/instructors/live-sessions`,
        label: messages.admin?.navLive || 'المحاضرات المباشرة والجلسات',
        icon: Radio,
      },
      {
        href: `/${locale}/instructors/qa`,
        label: 'أسئلة الطلاب (Q&A)',
        icon: MessageSquare,
      },
      {
        href: `/${locale}/instructors/reviews`,
        label: 'التقييمات والأداء',
        icon: Star,
      },
      {
        href: `/${locale}/instructors/students`,
        label: 'تقارير الطلاب',
        icon: Users,
      },
      {
        href: `/${locale}/instructors/support`,
        label: messages.admin?.navSupport || 'الدعم الفني',
        icon: LifeBuoy,
      },
      {
        href: `/${locale}/instructors/security`,
        label: messages.admin?.navSecurity || 'أمان الحساب والملف الشخصي',
        icon: UserCog,
      },
    ],
    [locale, messages, unreadCount],
  );

  return (
    <PortalShellFrame
      portalType="INSTRUCTORS"
      locale={locale}
      title="بوابة المحاضرين — INFINOX Trading Academy"
      badgeLabel={messages.portals?.instructorsPortal || 'بوابة المحاضرين'}
      navItems={navItems}
      auth={auth}
      mfaHref={`/${locale}/instructors/security`}
      notificationsHref={`/${locale}/instructors/notifications`}
      unreadCount={unreadCount}
      rootPath={`/${locale}/instructors`}
    >
      {children}
      {auth.user?.id ? (
        <NotificationPopUpListener
          userId={auth.user.id}
          locale={locale}
          inboxHref={`/${locale}/instructors/notifications`}
          fetchUnread={fetchUnread}
          markRead={markNotificationRead}
          onUnreadCountChange={setUnreadCount}
        />
      ) : null}
    </PortalShellFrame>
  );
}
