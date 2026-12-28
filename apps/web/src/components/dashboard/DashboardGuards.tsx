'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2, ShieldAlert } from 'lucide-react';
import { ENFORCE_MANDATORY_MFA, type UserRoleCode } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { MfaRecommendationBanner } from './DashboardKit';

const MANDATORY_MFA_ROLES: ReadonlySet<UserRoleCode> = new Set(['SUPER_ADMIN', 'ACADEMY_MANAGER']);
const RECOMMENDED_MFA_ROLES: ReadonlySet<UserRoleCode> = new Set([
  'CONTENT_EDITOR',
  'INSTRUCTOR',
  'SUPPORT_AGENT',
]);

export function getHomePathForRole(role: UserRoleCode, locale: SupportedLocale): string {
  switch (role) {
    case 'SUPER_ADMIN':
    case 'ACADEMY_MANAGER':
    case 'CONTENT_EDITOR':
    case 'SUPPORT_AGENT':
      return `/${locale}/admin`;
    case 'INSTRUCTOR':
      return `/${locale}/dashboard/instructor`;
    default:
      return `/${locale}/dashboard/student`;
  }
}

/**
 * Layer 2 client guard: verifies hydrated session, enforces mandatory 2FA for SUPER_ADMIN & ACADEMY_MANAGER,
 * enforces role allowlist (403 denial UI), and surfaces non-intrusive 2FA recommendation banner for editors/instructors/support.
 */
export function DashboardRoleGuard({
  locale,
  allowedRoles,
  enforceAdminMfa = false,
  children,
}: {
  locale: SupportedLocale;
  allowedRoles: UserRoleCode[];
  enforceAdminMfa?: boolean;
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const { messages } = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      const nextParam = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/${locale}/login${nextParam}`);
      return;
    }
    if (
      ENFORCE_MANDATORY_MFA &&
      (enforceAdminMfa || MANDATORY_MFA_ROLES.has(user.roleCode)) &&
      MANDATORY_MFA_ROLES.has(user.roleCode) &&
      !user.mfaEnabled
    ) {
      router.replace(`/${locale}/mfa?setup=required`);
    }
  }, [loading, user, enforceAdminMfa, locale, pathname, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-10 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-gold-cta" />
        <p className="text-xs text-ink-secondary">{messages.common.loading}</p>
      </div>
    );
  }

  if (ENFORCE_MANDATORY_MFA && MANDATORY_MFA_ROLES.has(user.roleCode) && !user.mfaEnabled) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-10 text-center">
        <ShieldAlert className="h-10 w-10 text-gold-cta" />
        <p className="text-sm font-semibold text-white">{messages.auth.mfaMandatoryBanner}</p>
      </div>
    );
  }

  if (!allowedRoles.includes(user.roleCode)) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-copper-glow/60 bg-copper-deep/30 text-copper-amber">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-white">{messages.dashboard.forbiddenTitle}</h1>
        <p className="text-sm text-ink-secondary">{messages.dashboard.forbiddenDesc}</p>
        <p dir="ltr" className="font-mono text-xs text-ink-muted">
          HTTP 403 • {user.roleCode}
        </p>
        <Link
          href={getHomePathForRole(user.roleCode, locale)}
          className="inline-flex h-10 items-center justify-center rounded-cta bg-gold-cta px-6 text-xs font-bold text-ink-onGold"
        >
          {messages.dashboard.goToMyDashboard}
        </Link>
      </div>
    );
  }

  const showMfaRecommend = RECOMMENDED_MFA_ROLES.has(user.roleCode) && !user.mfaEnabled;

  return (
    <div className="space-y-5">
      {showMfaRecommend ? <MfaRecommendationBanner locale={locale} /> : null}
      {children}
    </div>
  );
}
