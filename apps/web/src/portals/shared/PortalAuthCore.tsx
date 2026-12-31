'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Globe,
  Loader2,
  LogOut,
  Menu,
  ShieldAlert,
  X,
} from 'lucide-react';
import { InfinoxWordmark } from '@/components/layout/FloatingHeader';
import { ViewTransition } from '@/components/layout/ViewTransition';
import { ProblemAlert, QrCodeCanvas, TierBadge } from '@/components/ui/StateBlocks';
import {
  ENFORCE_MANDATORY_MFA,
  type AuthSessionResponse,
  type AuthUserProfile,
  type LoginResponse,
  type MfaEnableResponse,
  type MfaSetupResponse,
  type UserRoleCode,
} from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { normalizeThemeMode, useTheme, type AcademyThemeMode } from '@/lib/theme/theme-context';
import {
  PORTAL_CONFIG,
  setPortalSessionExpiredListener,
  type PortalHttpClient,
  type PortalType,
} from './portal-http-client';
import { MfaRecommendationBanner } from './PortalLayoutPrimitives';
import { PortalThemeToggle } from './PortalThemeToggle';

export interface PortalUserProfile extends AuthUserProfile {
  preferredTheme?: AcademyThemeMode;
  portalType?: PortalType;
}

export interface PortalNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
}

export interface PortalAuthState {
  portalType: PortalType;
  user: PortalUserProfile | null;
  loading: boolean;
  mfaSetupRequired: boolean;
  recommendMfa: boolean;
  requireMfa: boolean;
  sessionExpiredNotice: boolean;
  refreshSession: () => Promise<PortalUserProfile | null>;
  setAuthenticatedUser: (user: PortalUserProfile | null) => void;
  login: (payload: { email: string; password: string; deviceLabel?: string }) => Promise<LoginResponse>;
  verify2fa: (payload: { challengeToken: string; code: string; isRecoveryCode?: boolean }) => Promise<AuthSessionResponse>;
  setup2fa: () => Promise<MfaSetupResponse>;
  enable2fa: (code: string) => Promise<MfaEnableResponse>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
}

const PORTAL_PUBLIC_ENTRY_PATTERN =
  /^\/(ar|en)\/(clients\/(login|register|auth\/fxbo\/callback)|instructors\/login|administration\/login|auth\/fxbo\/callback)(\/|$)/;

export function usePortalAuthController(
  portalType: PortalType,
  client: PortalHttpClient,
): PortalAuthState {
  const { setTheme } = useTheme();
  const pathname = usePathname();
  const isProtectedPortalRoute = Boolean(pathname && !PORTAL_PUBLIC_ENTRY_PATTERN.test(pathname));
  const [user, setUser] = useState<PortalUserProfile | null>(null);
  const [loading, setLoading] = useState(isProtectedPortalRoute);
  const [mfaSetupRequired, setMfaSetupRequired] = useState(false);
  const [recommendMfa, setRecommendMfa] = useState(false);
  const [requireMfa, setRequireMfa] = useState(false);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);
  const hasAuthenticatedUserRef = useRef(false);

  const authPrefix = PORTAL_CONFIG[portalType].authPrefix;
  const sessionCookieName =
    portalType === 'ADMINISTRATION'
      ? 'infx_admin_session'
      : portalType === 'INSTRUCTORS'
        ? 'infx_instructor_session'
        : 'infx_client_session';

  const setSessionContinuityCookie = useCallback(
    (activeSession: boolean) => {
      if (typeof document === 'undefined') return;
      const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
      if (activeSession) {
        document.cookie = `${sessionCookieName}=1; Path=/; Max-Age=604800; SameSite=Lax${secureFlag}`;
      } else {
        document.cookie = `${sessionCookieName}=; Path=/; Max-Age=0; SameSite=Lax${secureFlag}`;
      }
    },
    [sessionCookieName],
  );

  const applySession = useCallback(
    (session: AuthSessionResponse | PortalUserProfile | null) => {
      const rawObj =
        session && typeof session === 'object' ? (session as unknown as Record<string, unknown>) : null;
      const typedUser =
        rawObj && 'user' in rawObj && rawObj.user && typeof rawObj.user === 'object'
          ? (rawObj.user as PortalUserProfile)
          : rawObj && typeof rawObj.id === 'string' && typeof rawObj.email === 'string'
            ? (rawObj as unknown as PortalUserProfile)
            : null;

      if (!typedUser) {
        hasAuthenticatedUserRef.current = false;
        setUser(null);
        setMfaSetupRequired(false);
        setRecommendMfa(false);
        setRequireMfa(false);
        setSessionContinuityCookie(false);
        return null;
      }

      const typedMeta = rawObj as Partial<AuthSessionResponse> & Partial<PortalUserProfile> & {
        recommendMfa?: boolean;
        requireMfa?: boolean;
      };
      hasAuthenticatedUserRef.current = true;
      setUser(typedUser);
      setMfaSetupRequired(ENFORCE_MANDATORY_MFA && Boolean(typedMeta.mfaSetupRequired));
      setRecommendMfa(Boolean(typedMeta.recommendMfa));
      setRequireMfa(Boolean(typedMeta.requireMfa));
      setSessionExpiredNotice(false);
      setSessionContinuityCookie(true);
      if (typedUser.preferredTheme) {
        setTheme(normalizeThemeMode(typedUser.preferredTheme), { syncApi: false });
      }
      return typedUser;
    },
    [setSessionContinuityCookie, setTheme],
  );

  const refreshSession = useCallback(async (): Promise<PortalUserProfile | null> => {
    try {
      const session = await client.request<AuthSessionResponse>(`${authPrefix}/me`, {
        skipAuthRefresh: false,
      });
      return applySession(session);
    } catch {
      applySession(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [applySession, authPrefix, client]);

  useEffect(() => {
    let active = true;
    setPortalSessionExpiredListener(portalType, () => {
      if (!active) return;
      hasAuthenticatedUserRef.current = false;
      setUser(null);
      setMfaSetupRequired(false);
      setSessionExpiredNotice(true);
      setSessionContinuityCookie(false);
    });
    if (!isProtectedPortalRoute || hasAuthenticatedUserRef.current) {
      setLoading(false);
    } else {
      setLoading(true);
      client
        .request<AuthSessionResponse>(`${authPrefix}/me`, { skipAuthRefresh: false })
        .then((session) => {
          if (active) applySession(session);
        })
        .catch(() => {
          if (active) applySession(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    return () => {
      active = false;
      setPortalSessionExpiredListener(portalType, null);
    };
  }, [applySession, authPrefix, client, isProtectedPortalRoute, portalType, setSessionContinuityCookie]);

  const setAuthenticatedUser = useCallback(
    (nextUser: PortalUserProfile | null) => {
      hasAuthenticatedUserRef.current = Boolean(nextUser);
      setUser(nextUser);
      setSessionContinuityCookie(Boolean(nextUser));
      if (nextUser) {
        setSessionExpiredNotice(false);
      }
    },
    [setSessionContinuityCookie],
  );

  const login = useCallback(
    async (payload: { email: string; password: string; deviceLabel?: string }) => {
      const res = await client.request<LoginResponse>(`${authPrefix}/login`, {
        method: 'POST',
        body: { ...payload, clientMode: 'web' },
        skipAuthRefresh: true,
      });
      if (res.user) {
        applySession(res as AuthSessionResponse);
      }
      return res;
    },
    [applySession, authPrefix, client],
  );

  const verify2fa = useCallback(
    async (payload: { challengeToken: string; code: string; isRecoveryCode?: boolean }) => {
      const res = await client.request<AuthSessionResponse>(`${authPrefix}/2fa/verify`, {
        method: 'POST',
        body: { ...payload, clientMode: 'web' },
        skipAuthRefresh: true,
      });
      applySession(res);
      return res;
    },
    [applySession, authPrefix, client],
  );

  const setup2fa = useCallback(
    () =>
      client.request<MfaSetupResponse>(`${authPrefix}/2fa/setup`, {
        method: 'POST',
      }),
    [authPrefix, client],
  );

  const enable2fa = useCallback(
    async (code: string) => {
      const res = await client.request<MfaEnableResponse>(`${authPrefix}/2fa/enable`, {
        method: 'POST',
        body: { code },
      });
      applySession(res);
      return res;
    },
    [applySession, authPrefix, client],
  );

  const logout = useCallback(async () => {
    try {
      const { bestEffortUnsubscribePush } = await import('@/lib/notifications/push-client');
      await bestEffortUnsubscribePush((endpoint) =>
        client.request<void>('/engagement/push/unsubscribe', {
          method: 'POST',
          body: { endpoint },
          skipAuthRefresh: true,
        }),
      );
      await client.request<void>(`${authPrefix}/logout`, {
        method: 'POST',
        skipAuthRefresh: true,
      });
    } finally {
      applySession(null);
    }
  }, [applySession, authPrefix, client]);

  const logoutAll = useCallback(async () => {
    try {
      await client.request<void>(`${authPrefix}/logout-all`, {
        method: 'POST',
      });
    } finally {
      applySession(null);
    }
  }, [applySession, authPrefix, client]);

  return useMemo(
    () => ({
      portalType,
      user,
      loading,
      mfaSetupRequired,
      recommendMfa,
      requireMfa,
      sessionExpiredNotice,
      refreshSession,
      setAuthenticatedUser,
      login,
      verify2fa,
      setup2fa,
      enable2fa,
      logout,
      logoutAll,
    }),
    [
      portalType,
      user,
      loading,
      mfaSetupRequired,
      recommendMfa,
      requireMfa,
      sessionExpiredNotice,
      refreshSession,
      setAuthenticatedUser,
      login,
      verify2fa,
      setup2fa,
      enable2fa,
      logout,
      logoutAll,
    ],
  );
}

const MANDATORY_ADMIN_MFA_ROLES: ReadonlySet<UserRoleCode> = new Set([
  'SUPER_ADMIN',
  'ACADEMY_MANAGER',
]);

export function PortalGuard({
  portalType,
  locale,
  allowedRoles,
  auth,
  mfaSetupHref,
  children,
}: {
  portalType: PortalType;
  locale: SupportedLocale;
  allowedRoles: UserRoleCode[];
  auth: PortalAuthState;
  mfaSetupHref: string;
  children: React.ReactNode;
}) {
  const { messages } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const meta = PORTAL_CONFIG[portalType];

  useEffect(() => {
    if (auth.loading) return;
    if (!auth.user) {
      const nextParam = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`${meta.loginPath(locale)}${nextParam}`);
    }
  }, [auth.loading, auth.user, locale, meta, pathname, router]);

  if (auth.loading || !auth.user) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-10 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-gold-cta" />
        <p className="text-xs text-portal-secondary">{messages.common.loading}</p>
      </div>
    );
  }

  if (!allowedRoles.includes(auth.user.roleCode)) {
    const correctPortal: PortalType =
      auth.user.roleCode === 'STUDENT'
        ? 'CLIENTS'
        : auth.user.roleCode === 'INSTRUCTOR'
          ? 'INSTRUCTORS'
          : 'ADMINISTRATION';

    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-copper-glow/60 bg-portal-accentSurface text-portal-accentInk">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold text-portal-ink">{messages.portals.wrongPortalTitle}</h1>
        <p className="text-sm text-portal-secondary">{messages.portals.wrongPortalDesc}</p>
        <p dir="ltr" className="font-mono text-xs text-portal-muted">
          HTTP 403 • {auth.user.roleCode} • {portalType}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href={PORTAL_CONFIG[correctPortal].defaultHomePath(locale)}
            className="inline-flex h-10 items-center justify-center rounded-cta bg-gold-cta px-6 text-xs font-bold text-ink-onGold"
          >
            {messages.portals.goToPortalHome}
          </Link>
          <button
            type="button"
            onClick={() => void auth.logout().then(() => router.replace(meta.loginPath(locale)))}
            className="inline-flex h-10 items-center justify-center rounded-cta border border-portal-border bg-portal-card px-5 text-xs font-semibold text-portal-ink"
          >
            {messages.portals.signOutAndSwitch}
          </button>
        </div>
      </div>
    );
  }

  const needsMandatoryMfa =
    ENFORCE_MANDATORY_MFA &&
    portalType === 'ADMINISTRATION' &&
    (MANDATORY_ADMIN_MFA_ROLES.has(auth.user.roleCode) || auth.requireMfa) &&
    !auth.user.mfaEnabled;

  if (needsMandatoryMfa && pathname && !pathname.endsWith('/2fa')) {
    return (
      <MandatoryMfaSetupGate
        auth={auth}
        onCompleted={() => void auth.refreshSession()}
      />
    );
  }

  const showMfaRecommendation = auth.recommendMfa && !auth.user.mfaEnabled;

  return (
    <div className="space-y-5">
      {showMfaRecommendation ? <MfaRecommendationBanner setupHref={mfaSetupHref} /> : null}
      {children}
    </div>
  );
}

function MandatoryMfaSetupGate({
  auth,
  onCompleted,
}: {
  auth: PortalAuthState;
  onCompleted: () => void;
}) {
  const { messages } = useLocale();
  const [setup, setSetup] = useState<MfaSetupResponse | null>(null);
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    auth
      .setup2fa()
      .then((data) => {
        if (active) setSetup(data);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [auth]);

  const handleEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await auth.enable2fa(code.trim());
      setRecoveryCodes(res.recoveryCodes);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (recoveryCodes) {
    return (
      <div className="mx-auto max-w-lg rounded-card border border-portal-border bg-portal-card p-6 space-y-4">
        <h2 className="text-lg font-bold text-portal-ink">{messages.portals.mfaSetupTitle}</h2>
        <p className="text-xs text-portal-secondary">{messages.portals.mfaRecoverySavedNotice}</p>
        <div className="grid grid-cols-2 gap-2 rounded-lg border border-portal-border bg-portal-elevated p-4">
          {recoveryCodes.map((rc) => (
            <code key={rc} dir="ltr" className="ltr-code font-mono text-xs text-portal-ink">
              {rc}
            </code>
          ))}
        </div>
        <button
          type="button"
          onClick={onCompleted}
          className="flex h-11 w-full items-center justify-center rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold"
        >
          {messages.common.save}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg rounded-card border border-copper-core/60 bg-portal-card p-6 space-y-4">
      <div className="flex items-center gap-2.5">
        <ShieldAlert className="h-5 w-5 text-gold-cta shrink-0" />
        <div>
          <h2 className="text-base font-bold text-portal-ink">{messages.portals.mfaSetupTitle}</h2>
          <p className="text-xs text-portal-secondary">{messages.portals.mfaSetupSubtitle}</p>
        </div>
      </div>

      <ProblemAlert error={error} />

      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-gold-cta" />
        </div>
      ) : setup ? (
        <form onSubmit={handleEnable} className="space-y-4">
          {setup.otpauthUrl ? (
            <div className="flex justify-center">
              <QrCodeCanvas value={setup.otpauthUrl} size={176} alt="2FA QR Code" />
            </div>
          ) : null}

          <div className="rounded-lg border border-portal-border bg-portal-elevated p-3 space-y-1">
            <p className="text-[11px] font-medium text-portal-muted">{messages.portals.mfaSecretLabel}</p>
            <p dir="ltr" className="ltr-code font-mono text-xs font-semibold text-portal-ink break-all">
              {setup.secret}
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="mandatory-2fa-code" className="block text-xs font-medium text-portal-secondary">
              {messages.portals.mfaCodeLabel}
            </label>
            <input
              id="mandatory-2fa-code"
              type="text"
              inputMode="numeric"
              maxLength={8}
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="h-11 w-full rounded-cta border border-portal-border bg-portal-input px-3.5 text-sm text-portal-ink focus:border-gold-cta focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || code.trim().length < 6}
            className="flex h-11 w-full items-center justify-center rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold disabled:opacity-50"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : messages.portals.mfaEnableBtn}
          </button>
        </form>
      ) : null}
    </div>
  );
}

export function PortalShellFrame({
  portalType,
  locale,
  title,
  badgeLabel,
  navItems,
  auth,
  mfaHref,
  notificationsHref,
  unreadCount = 0,
  rootPath,
  children,
}: {
  portalType: PortalType;
  locale: SupportedLocale;
  title: string;
  badgeLabel: string;
  navItems: PortalNavItem[];
  auth: PortalAuthState;
  mfaHref?: string;
  notificationsHref?: string;
  unreadCount?: number;
  rootPath: string;
  children: React.ReactNode;
}) {
  const { messages, dir, setLocale } = useLocale();
  const { isDark } = useTheme();
  const pathname = usePathname();
  const router = useRouter();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const nextLocale: SupportedLocale = locale === 'ar' ? 'en' : 'ar';
  const meta = PORTAL_CONFIG[portalType];

  const handleToggleLocale = () => {
    setLocale(nextLocale);
    if (pathname?.startsWith(`/${locale}`)) {
      router.push(pathname.replace(new RegExp(`^/${locale}(?=/|$)`), `/${nextLocale}`));
    }
  };

  const handleLogout = async () => {
    await auth.logout();
    router.push(meta.loginPath(locale));
  };

  const isActiveHref = (href: string) => {
    if (!pathname) return false;
    if (href === rootPath) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const CollapseIcon = dir === 'rtl'
    ? (collapsed ? ChevronLeft : ChevronRight)
    : (collapsed ? ChevronRight : ChevronLeft);

  const mobileQuickItems = navItems.slice(0, 4);

  return (
    <div className="flex min-h-screen bg-portal-bg text-portal-ink">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-portal-border bg-portal-sidebar transition-[width] duration-200 lg:flex ${
          dir === 'rtl' ? 'border-l' : 'border-r'
        } ${collapsed ? 'w-[76px]' : 'w-[264px]'}`}
      >
        <div className="flex h-[68px] items-center justify-between border-b border-portal-border px-4">
          {!collapsed ? (
            <Link href="/" className="overflow-hidden">
              <InfinoxWordmark dark={!isDark} />
            </Link>
          ) : (
            <Link
              href="/"
              aria-label="INFINOX"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border border-copper-core bg-portal-accentSurface font-mono text-sm font-bold text-gold-cta"
            >
              Q
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={messages.dashboard.toggleSidebar}
            className="hidden h-8 w-8 items-center justify-center rounded border border-portal-border text-portal-muted hover:border-gold-cta hover:text-portal-ink lg:inline-flex"
          >
            <CollapseIcon className="h-4 w-4" />
          </button>
        </div>

        {!collapsed ? (
          <div className="px-4 pt-4 pb-2 space-y-1">
            <span className="inline-block rounded border border-copper-core/40 bg-portal-accentSurface px-2 py-0.5 text-[10px] font-bold tracking-wide text-portal-accentInk">
              {badgeLabel}
            </span>
            <p className="text-xs font-bold text-portal-ink truncate">{title}</p>
          </div>
        ) : null}

        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-2" aria-label={title}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActiveHref(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border border-copper-core/50 bg-portal-accentSurface text-gold-cta'
                    : 'border border-transparent text-portal-secondary hover:bg-portal-hover hover:text-portal-ink'
                } ${collapsed ? 'justify-center' : ''}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed ? <span className="truncate flex-1">{item.label}</span> : null}
                {!collapsed && item.badgeCount ? (
                  <span dir="ltr" className="rounded bg-gold-cta px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink-onGold">
                    {item.badgeCount}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-portal-border p-3 space-y-2.5">
          {!collapsed && auth.user ? (
            <div className="rounded-lg border border-portal-border bg-portal-card p-3 space-y-1.5">
              <p className="truncate text-xs font-bold text-portal-ink">{auth.user.fullName}</p>
              <p dir="ltr" className="truncate font-mono text-[10px] text-portal-muted">
                {auth.user.roleCode}
              </p>
              <TierBadge tier={auth.user.accountTierCode} />
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className={`flex h-9 w-full items-center justify-center gap-2 rounded-cta border border-portal-border text-xs font-semibold text-portal-secondary transition-colors hover:border-copper-glow hover:text-portal-ink ${
              collapsed ? 'px-0' : 'px-3'
            }`}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!collapsed ? <span>{messages.auth.logoutButton}</span> : null}
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-3 border-b border-portal-border bg-portal-header px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={messages.nav.openMenu}
              className="inline-flex h-9 w-9 items-center justify-center rounded-cta border border-portal-border text-portal-ink lg:hidden shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-portal-ink sm:text-base">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PortalThemeToggle syncApi={Boolean(auth.user)} portalHeader={portalType} />

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label={messages.dashboard.notificationsLabel}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-cta border border-portal-border bg-portal-card text-portal-secondary hover:border-gold-cta hover:text-gold-cta"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span
                    dir="ltr"
                    className="absolute -top-1 -end-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-copper-glow px-1 font-mono text-[9px] font-black text-white"
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                ) : null}
              </button>
              {notifOpen ? (
                <div className="absolute end-0 z-40 mt-2 w-72 rounded-card border border-portal-border bg-portal-card p-4 shadow-2xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-portal-ink">{messages.dashboard.notificationsLabel}</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-portal-muted hover:text-portal-ink"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {unreadCount > 0 ? (
                    <p className="rounded-lg border border-gold-cta/40 bg-gold-cta/10 p-2.5 text-[11px] font-semibold text-portal-ink">
                      {locale === 'ar'
                        ? `لديك ${unreadCount} إشعار غير مقروء.`
                        : `You have ${unreadCount} unread notification(s).`}
                    </p>
                  ) : (
                    <p className="py-2 text-center text-[11px] text-portal-muted">
                      {messages.dashboard.noNotifications}
                    </p>
                  )}
                  {notificationsHref ? (
                    <Link
                      href={notificationsHref}
                      onClick={() => setNotifOpen(false)}
                      className="block rounded-lg bg-gold-cta px-3 py-2 text-center text-[11px] font-bold text-ink-onGold hover:brightness-105"
                    >
                      {messages.inbox.viewAll}
                    </Link>
                  ) : null}
                  {auth.user && !auth.user.mfaEnabled && mfaHref ? (
                    <Link
                      href={mfaHref}
                      onClick={() => setNotifOpen(false)}
                      className="block rounded-lg border border-copper-core/50 bg-portal-accentSurface p-2.5 text-[11px] text-portal-ink hover:border-gold-cta"
                    >
                      {messages.dashboard.mfaRecommendBanner}
                    </Link>
                  ) : null}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={handleToggleLocale}
              className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border bg-portal-card px-3 text-xs font-semibold text-portal-ink hover:border-gold-cta hover:text-gold-cta"
            >
              <Globe className="h-3.5 w-3.5" />
              <span dir="ltr">{locale === 'ar' ? 'EN' : 'AR'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          <ViewTransition variant="portal">{children}</ViewTransition>
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-portal-border bg-portal-sidebar/95 backdrop-blur lg:hidden"
          aria-label="Mobile quick navigation"
        >
          {mobileQuickItems.map((item) => {
            const Icon = item.icon;
            const active = isActiveHref(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium ${
                  active ? 'text-gold-cta' : 'text-portal-muted'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate max-w-[74px]">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {drawerOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawerOpen(false)}
              className="absolute inset-0 bg-black/75"
            />
            <motion.aside
              initial={{ x: dir === 'rtl' ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: dir === 'rtl' ? '100%' : '-100%' }}
              transition={{ duration: 0.24 }}
              className={`absolute inset-y-0 flex w-[82vw] max-w-xs flex-col justify-between bg-portal-sidebar p-5 border-portal-border ${
                dir === 'rtl' ? 'right-0 border-l' : 'left-0 border-r'
              }`}
            >
              <div className="overflow-y-auto">
                <div className="flex items-center justify-between border-b border-portal-border pb-4">
                  <InfinoxWordmark dark={!isDark} />
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-cta border border-portal-border text-portal-ink"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-4 mb-2 px-2 text-[11px] font-semibold text-portal-accentInk">{title}</p>
                <div className="space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = isActiveHref(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setDrawerOpen(false)}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-semibold ${
                          active
                            ? 'bg-portal-accentSurface text-gold-cta'
                            : 'text-portal-secondary hover:bg-portal-hover'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-portal-border pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    void handleLogout();
                  }}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-cta border border-copper-glow text-xs font-semibold text-portal-ink"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{messages.auth.logoutButton}</span>
                </button>
              </div>
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
