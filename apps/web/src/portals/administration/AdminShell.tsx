'use client';

import { useMemo } from 'react';
import {
  Activity,
  Award,
  Bell,
  BookOpen,
  ClipboardCheck,
  DatabaseBackup,
  FileCode2,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Link2,
  Megaphone,
  Radio,
  ShieldCheck,
  ShieldPlus,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { PortalShellFrame, type PortalNavItem } from '@/portals/shared/PortalAuthCore';
import type { UserRoleCode } from './types';
import { useAdminAuth } from './auth-context';

interface AdminScopedNavItem extends PortalNavItem {
  allowedRoles: UserRoleCode[];
}

export function AdminShell({
  locale,
  children,
}: {
  locale: SupportedLocale;
  children: React.ReactNode;
}) {
  const { messages } = useLocale();
  const auth = useAdminAuth();

  const allNavItems: AdminScopedNavItem[] = useMemo(
    () => [
      {
        href: `/${locale}/administration`,
        label: messages.admin.navOverview,
        icon: LayoutDashboard,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'SUPPORT_AGENT'],
      },
      {
        href: `/${locale}/administration/users`,
        label: messages.admin.navUsers,
        icon: Users,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
      {
        href: `/${locale}/administration/roles`,
        label: messages.admin.navRoles,
        icon: KeyRound,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        href: `/${locale}/administration/audit-logs`,
        label: messages.admin.navAuditLogs,
        icon: Activity,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        href: `/${locale}/administration/account-tiers`,
        label: messages.admin.navTiers,
        icon: SlidersHorizontal,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
      {
        href: `/${locale}/administration/instructors`,
        label: messages.admin.navInstructors,
        icon: UserCheck,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
      {
        href: `/${locale}/administration/clients`,
        label: messages.admin.navClients,
        icon: Wallet,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT'],
      },
      {
        href: `/${locale}/administration/kyc`,
        label: messages.admin.navKyc,
        icon: ShieldPlus,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT'],
      },
      {
        href: `/${locale}/administration/integrations`,
        label: messages.admin.navFxbo,
        icon: Link2,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
      {
        href: `/${locale}/administration/backups`,
        label: messages.admin.navBackups,
        icon: DatabaseBackup,
        allowedRoles: ['SUPER_ADMIN'],
      },
      {
        href: `/${locale}/administration/courses`,
        label: messages.admin.navCourses,
        icon: GraduationCap,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/administration/levels`,
        label: messages.admin.navLevels,
        icon: Layers,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/administration/books`,
        label: messages.admin.navBooks,
        icon: BookOpen,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/administration/quizzes`,
        label: messages.admin.navQuizzes,
        icon: ClipboardCheck,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/administration/live-sessions`,
        label: messages.admin.navLive,
        icon: Radio,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/administration/certificates`,
        label: messages.admin.navCertificates,
        icon: Award,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT'],
      },
      {
        href: `/${locale}/administration/video-security`,
        label: messages.admin.navVideoSecurity,
        icon: ShieldCheck,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
      {
        href: `/${locale}/administration/support`,
        label: messages.admin.navSupport,
        icon: LifeBuoy,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT'],
      },
      {
        href: `/${locale}/administration/notifications`,
        label: messages.admin.navNotifications,
        icon: Bell,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
      {
        href: `/${locale}/administration/announcements`,
        label: messages.admin.navAnnouncements,
        icon: Megaphone,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/administration/loyalty`,
        label: messages.admin.navLoyalty,
        icon: Sparkles,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
      },
      {
        href: `/${locale}/administration/cms`,
        label: messages.admin.navCms,
        icon: FileCode2,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR'],
      },
      {
        href: `/${locale}/administration/security`,
        label: messages.admin.navSecurity,
        icon: UserCog,
        allowedRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'SUPPORT_AGENT'],
      },
    ],
    [locale, messages],
  );

  const visibleNav = useMemo(() => {
    if (!auth.user) return allNavItems.slice(0, 1);
    const role = auth.user.roleCode;
    return allNavItems.filter((item) => item.allowedRoles.includes(role));
  }, [allNavItems, auth.user]);

  return (
    <PortalShellFrame
      portalType="ADMINISTRATION"
      locale={locale}
      title={messages.admin.dashboardTitle}
      badgeLabel={messages.portals.adminPortal}
      navItems={visibleNav}
      auth={auth}
      mfaHref={`/${locale}/administration/security`}
      rootPath={`/${locale}/administration`}
    >
      {children}
    </PortalShellFrame>
  );
}
