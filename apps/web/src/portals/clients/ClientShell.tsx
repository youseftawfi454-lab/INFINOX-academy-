'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Calculator,
  ClipboardCheck,
  GraduationCap,
  Laptop,
  LayoutDashboard,
  LifeBuoy,
  LineChart,
  NotebookPen,
  Radio,
  Settings,
  ShieldCheck,
  Star,
  Trophy,
} from 'lucide-react';
import { NotificationPopUpListener } from '@/components/notifications/NotificationPopUpListener';
import { PortalShellFrame, type PortalNavItem } from '@/portals/shared/PortalAuthCore';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { clientsApi } from './api';
import { useClientAuth } from './auth-context';

export function ClientShell({
  locale,
  children,
}: {
  locale: SupportedLocale;
  children: React.ReactNode;
}) {
  const auth = useClientAuth();
  const isAr = locale === 'ar';
  const [announcementsCount, setAnnouncementsCount] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnread = useCallback(
    () => clientsApi.listNotifications({ filter: 'UNREAD', page: 1, limit: 20 }),
    [],
  );
  const markNotificationRead = useCallback((id: string) => clientsApi.markNotificationRead(id), []);

  useEffect(() => {
    let active = true;
    if (!auth.user) return;
    clientsApi
      .listAnnouncements()
      .then((list) => {
        if (active && Array.isArray(list)) {
          setAnnouncementsCount(list.length);
        }
      })
      .catch(() => {
        // Non-critical notification badge fetch
      });
    return () => {
      active = false;
    };
  }, [auth.user]);

  const base = `/${locale}/clients`;

  const navItems: PortalNavItem[] = [
    {
      href: base,
      label: isAr ? 'نظرة عامة' : 'Overview',
      icon: LayoutDashboard,
      badgeCount: announcementsCount > 0 ? announcementsCount : undefined,
    },
    {
      href: `${base}/notifications`,
      label: isAr ? 'الإشعارات وطلبات الإجراء' : 'Inbox & Actions',
      icon: Bell,
      badgeCount: unreadCount > 0 ? unreadCount : undefined,
    },
    {
      href: `${base}/courses`,
      label: isAr ? 'الكورسات والمسارات' : 'Courses & Tracks',
      icon: GraduationCap,
    },
    {
      href: `${base}/library`,
      label: isAr ? 'المكتبة الرقمية' : 'Digital Library',
      icon: BookOpen,
    },
    {
      href: `${base}/quizzes`,
      label: isAr ? 'الاختبارات والتقييمات' : 'Quizzes & Exams',
      icon: ClipboardCheck,
    },
    {
      href: `${base}/certificates`,
      label: isAr ? 'الشهادات المعتمدة' : 'Certificates',
      icon: Award,
    },
    {
      href: `${base}/live-sessions`,
      label: isAr ? 'الجلسات المباشرة' : 'Live Sessions',
      icon: Radio,
    },
    {
      href: `${base}/notes`,
      label: isAr ? 'ملاحظات الدروس' : 'Lesson Notes',
      icon: NotebookPen,
    },
    {
      href: `${base}/kyc-trading`,
      label: isAr ? 'التحقق وحساب التداول' : 'KYC & Trading Tier',
      icon: ShieldCheck,
    },
    {
      href: `${base}/tools`,
      label: isAr ? 'حاسبات التداول التعليمية' : 'Trading Calculators',
      icon: Calculator,
    },
    {
      href: `${base}/insights`,
      label: isAr ? 'رؤى وأخبار السوق' : 'Market Insights',
      icon: LineChart,
    },
    {
      href: `${base}/reviews`,
      label: isAr ? 'التقييمات والمراجعات' : 'Reviews & Ratings',
      icon: Star,
    },
    {
      href: `${base}/support`,
      label: isAr ? 'الدعم الفني والتذاكر' : 'Support Tickets',
      icon: LifeBuoy,
    },
    {
      href: `${base}/loyalty`,
      label: isAr ? 'نقاط الولاء والشارات' : 'Loyalty & Badges',
      icon: Trophy,
    },
    {
      href: `${base}/devices`,
      label: isAr ? 'أجهزة تشغيل الفيديو' : 'Active Video Devices',
      icon: Laptop,
    },
    {
      href: `${base}/settings`,
      label: isAr ? 'الإعدادات والأمان' : 'Settings & 2FA',
      icon: Settings,
    },
  ];

  return (
    <PortalShellFrame
      portalType="CLIENTS"
      locale={locale}
      title={isAr ? 'بوابة الطلاب — أكاديمية INFINOX' : 'INFINOX Academy — Student Portal'}
      badgeLabel={isAr ? 'بوابة الطلاب' : 'STUDENT PORTAL'}
      navItems={navItems}
      auth={auth}
      mfaHref={`${base}/settings`}
      notificationsHref={`${base}/notifications`}
      unreadCount={unreadCount}
      rootPath={base}
    >
      {children}
      {auth.user?.id ? (
        <NotificationPopUpListener
          userId={auth.user.id}
          locale={locale}
          inboxHref={`${base}/notifications`}
          fetchUnread={fetchUnread}
          markRead={markNotificationRead}
          onUnreadCountChange={setUnreadCount}
        />
      ) : null}
    </PortalShellFrame>
  );
}
