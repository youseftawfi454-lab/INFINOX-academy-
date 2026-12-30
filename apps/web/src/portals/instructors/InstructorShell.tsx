'use client';

import { useMemo } from 'react';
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
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { PortalShellFrame, type PortalNavItem } from '@/portals/shared/PortalAuthCore';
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
    [locale, messages],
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
      rootPath={`/${locale}/instructors`}
    >
      {children}
    </PortalShellFrame>
  );
}
