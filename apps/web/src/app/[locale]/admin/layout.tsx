'use client';

import { use, useMemo } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  ClipboardCheck,
  FileCode2,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutDashboard,
  Link2,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import { DashboardShell, type DashboardNavItem } from '@/components/dashboard/DashboardShell';
import type { UserRoleCode } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

interface RoleScopedNavItem extends DashboardNavItem {
  allowedRoles: UserRoleCode[];
}

export default function AdminDashboardLayout({
  params,
  children,
}: {
  params: Promise<{ locale: string }>;
  children: React.ReactNode;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();
  const { user } = useAuth();

  const allNavItems: RoleScopedNavItem[] = useMemo(
    () => [
      {
        href: `/${locale}/admin`,
        label: messages.admin.navOverview,
        icon: LayoutDashboard,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'SUPPORT_AGENT'],
      },
      {
        href: `/${locale}/admin/users`,
        label: messages.admin.navUsers,
        icon: Users,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
      {
        href: `/${locale}/admin/roles`,
        label: messages.admin.navRoles,
        icon: KeyRound,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        href: `/${locale}/admin/audit-logs`,
        label: messages.admin.navAuditLogs,
        icon: Activity,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        href: `/${locale}/admin/account-tiers`,
        label: messages.admin.navTiers,
        icon: SlidersHorizontal,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
      {
        href: `/${locale}/admin/instructors`,
        label: messages.admin.navInstructors,
        icon: UserCheck,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
      {
        href: `/${locale}/admin/clients`,
        label: messages.admin.navClients,
        icon: Wallet,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT'],
      },
      {
        href: `/${locale}/admin/courses`,
        label: messages.admin.navCourses,
        icon: GraduationCap,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/admin/levels`,
        label: messages.admin.navLevels,
        icon: Layers,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/admin/books`,
        label: messages.admin.navBooks,
        icon: BookOpen,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/admin/quizzes`,
        label: messages.admin.navQuizzes,
        icon: ClipboardCheck,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/admin/live-sessions`,
        label: messages.admin.navLive,
        icon: Radio,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/admin/certificates`,
        label: messages.admin.navCertificates,
        icon: Award,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT'],
      },
      {
        href: `/${locale}/admin/video-security`,
        label: messages.admin.navVideoSecurity,
        icon: ShieldCheck,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
      {
        href: `/${locale}/admin/cms`,
        label: messages.admin.navCms,
        icon: FileCode2,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/admin/integrations/fxbo`,
        label: messages.admin.navFxbo,
        icon: Link2,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
    ],
    [locale, messages],
  );

  const visibleNav = useMemo(() => {
    if (!user) return allNavItems.slice(0, 1);
    return allNavItems.filter((item) => item.allowedRoles.includes(user.roleCode));
  }, [allNavItems, user]);

  return (
    <DashboardShell locale={locale} title={messages.admin.dashboardTitle} navItems={visibleNav}>
      <DashboardRoleGuard
        locale={locale}
        allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'SUPPORT_AGENT']}
        enforceAdminMfa
      >
        {children}
      </DashboardRoleGuard>
    </DashboardShell>
  );
}
