'use client';

import { use } from 'react';
import {
  Award,
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  NotebookPen,
  Radio,
  Settings,
  Wallet,
} from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import { DashboardShell, type DashboardNavItem } from '@/components/dashboard/DashboardShell';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function StudentDashboardLayout({
  params,
  children,
}: {
  params: Promise<{ locale: string }>;
  children: React.ReactNode;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const navItems: DashboardNavItem[] = [
    { href: `/${locale}/dashboard/student`, label: messages.student.navOverview, icon: LayoutDashboard },
    { href: `/${locale}/dashboard/student/courses`, label: messages.student.navCourses, icon: GraduationCap },
    { href: `/${locale}/dashboard/student/notes`, label: messages.student.navNotes, icon: NotebookPen },
    { href: `/${locale}/dashboard/student/library`, label: messages.student.navLibrary, icon: BookOpen },
    { href: `/${locale}/dashboard/student/quizzes`, label: messages.student.navQuizzes, icon: ClipboardCheck },
    { href: `/${locale}/dashboard/student/certificates`, label: messages.student.navCertificates, icon: Award },
    { href: `/${locale}/dashboard/student/live-sessions`, label: messages.student.navLive, icon: Radio },
    { href: `/${locale}/dashboard/student/trading-account`, label: messages.student.navTradingAccount, icon: Wallet },
    { href: `/${locale}/dashboard/student/settings`, label: messages.student.navSettings, icon: Settings },
  ];

  return (
    <DashboardShell locale={locale} title={messages.student.dashboardTitle} navItems={navItems}>
      <DashboardRoleGuard
        locale={locale}
        allowedRoles={['STUDENT', 'SUPER_ADMIN', 'ACADEMY_MANAGER']}
      >
        {children}
      </DashboardRoleGuard>
    </DashboardShell>
  );
}
