'use client';

import { use } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  Radio,
  Users,
} from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import { DashboardShell, type DashboardNavItem } from '@/components/dashboard/DashboardShell';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function InstructorDashboardLayout({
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
    { href: `/${locale}/dashboard/instructor`, label: messages.instructor.navOverview, icon: LayoutDashboard },
    { href: `/${locale}/dashboard/instructor/courses`, label: messages.instructor.navCourses, icon: GraduationCap },
    { href: `/${locale}/dashboard/instructor/books`, label: messages.instructor.navBooks, icon: BookOpen },
    { href: `/${locale}/dashboard/instructor/quizzes`, label: messages.instructor.navQuizzes, icon: ClipboardCheck },
    { href: `/${locale}/dashboard/instructor/live-sessions`, label: messages.instructor.navLive, icon: Radio },
    { href: `/${locale}/dashboard/instructor/students`, label: messages.instructor.navStudents, icon: Users },
  ];

  return (
    <DashboardShell locale={locale} title={messages.instructor.dashboardTitle} navItems={navItems}>
      <DashboardRoleGuard
        locale={locale}
        allowedRoles={['INSTRUCTOR', 'SUPER_ADMIN', 'ACADEMY_MANAGER']}
      >
        {children}
      </DashboardRoleGuard>
    </DashboardShell>
  );
}
