'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  Globe,
  GraduationCap,
  Layers,
  Loader2,
  LogOut,
  Menu,
  Radio,
  Shield,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { InfinoxWordmark } from './FloatingHeader';
import { FloatingSupportAndFooter } from './FloatingSupportAndFooter';
import { ViewTransition } from './ViewTransition';
import { getTabIndicatorTransition } from './view-transition-motion';
import { ENFORCE_MANDATORY_MFA } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { PortalThemeToggle } from '@/portals/shared/PortalThemeToggle';

export function AcademyShell({
  locale,
  children,
}: {
  locale: SupportedLocale;
  children: React.ReactNode;
}) {
  const { messages, setLocale, dir } = useLocale();
  const { isDark } = useTheme();
  const { user, logout, mfaSetupRequired } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const navIndicatorTransition = getTabIndicatorTransition(shouldReduceMotion);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const prefetchedRef = useRef<Set<string>>(new Set());

  const normalizePath = (p: string) => p.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  const handleWarmLink = useCallback(
    (href: string) => {
      const target = normalizePath(href);
      const current = normalizePath(pathname || '/');
      if (target === current || prefetchedRef.current.has(target)) return;
      prefetchedRef.current.add(target);
      router.prefetch(href);
    },
    [pathname, router],
  );

  const handleLinkClick = useCallback(
    (href: string) => {
      setDrawerOpen(false);
      const target = normalizePath(href);
      const current = normalizePath(pathname || '/');
      if (target !== current) {
        setIsNavigating(true);
      }
    },
    [pathname],
  );

  // Fallback close and progress reset when route changes externally
  useEffect(() => {
    setDrawerOpen(false);
    setIsNavigating(false);
  }, [pathname]);

  // Safety reset so the top progress bar never sticks on aborted navigation
  useEffect(() => {
    if (!isNavigating) return;
    const timer = window.setTimeout(() => setIsNavigating(false), 15000);
    return () => window.clearTimeout(timer);
  }, [isNavigating]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen]);

  const nextLocale: SupportedLocale = locale === 'ar' ? 'en' : 'ar';

  const handleToggleLocale = () => {
    setLocale(nextLocale);
    if (pathname?.startsWith(`/${locale}`)) {
      const updated = pathname.replace(new RegExp(`^/${locale}(?=/|$)`), `/${nextLocale}`);
      router.push(updated);
    } else {
      router.push(`/${nextLocale}/courses`);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push(`/${locale}/clients/login`);
  };

  const navLinks = [
    { href: `/${locale}/levels`, label: messages.nav.levels, icon: Layers },
    { href: `/${locale}/courses`, label: messages.nav.courses, icon: GraduationCap },
    { href: `/${locale}/library`, label: messages.nav.library, icon: BookOpen },
    { href: `/${locale}/live-sessions`, label: messages.nav.live, icon: Radio },
    { href: `/${locale}/verify`, label: messages.nav.verify, icon: ShieldCheck },
  ];

  const isPortalRoute = Boolean(
    pathname && /^\/(ar|en)\/(administration|instructors|clients|dashboard|admin)(\/|$)/.test(pathname),
  );
  const isLocaleHomeRoute = Boolean(pathname && /^\/(ar|en)\/?$/.test(pathname));

  if (isPortalRoute || isLocaleHomeRoute) {
    return <>{children}</>;
  }

  const closedTransform =
    dir === 'rtl' ? 'translate3d(100%, 0, 0)' : 'translate3d(-100%, 0, 0)';

  return (
    <div className="flex min-h-screen flex-col bg-portal-bg text-portal-ink">
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed top-0 left-0 right-0 z-[120] h-[3px] overflow-hidden bg-gold-cta/25 transition-opacity duration-100 ${
          isNavigating ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          className="nav-progress-shimmer h-full w-[42%] rounded-full bg-gold-cta"
          style={{ boxShadow: '0 0 12px rgba(245, 196, 0, 0.9)' }}
        />
      </div>

      {isNavigating ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-[78px] left-1/2 z-[120] -translate-x-1/2 rounded-full border border-gold-cta/45 bg-[#0A0A0A]/90 p-2 shadow-lg"
        >
          <Loader2 className="h-4 w-4 animate-spin text-gold-cta" />
        </div>
      ) : null}

      <header className="sticky top-0 z-40 border-b border-portal-border bg-portal-sidebar sm:bg-portal-header sm:backdrop-blur">
        <div className="mx-auto flex h-[70px] max-w-academy items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href={`/${locale}`}
            prefetch={false}
            onPointerEnter={() => handleWarmLink(`/${locale}`)}
            onTouchStart={() => handleWarmLink(`/${locale}`)}
            onClick={() => handleLinkClick(`/${locale}`)}
            className="shrink-0"
            aria-label={messages.brand.academyName}
          >
            <InfinoxWordmark dark={!isDark} />
          </Link>

          <nav className="hidden items-center gap-6 lg:flex" aria-label="Academy navigation">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  onPointerEnter={() => handleWarmLink(item.href)}
                  onTouchStart={() => handleWarmLink(item.href)}
                  onClick={() => handleLinkClick(item.href)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative inline-flex items-center gap-1.5 whitespace-nowrap py-1 text-sm transition-colors ${
                    active ? 'font-bold text-gold-cta' : 'font-medium text-portal-secondary hover:text-gold-cta'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                  {active ? (
                    <motion.span
                      layoutId="academy-nav-active-bar"
                      transition={navIndicatorTransition}
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[22px] h-[2px] rounded-full bg-gold-cta"
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PortalThemeToggle syncApi={Boolean(user)} />

            <button
              type="button"
              onClick={handleToggleLocale}
              className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border bg-portal-card px-3 text-xs font-semibold text-portal-ink transition-colors hover:border-gold-cta hover:text-gold-cta whitespace-nowrap"
              aria-label={messages.nav.switchLangAria}
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span dir="ltr">{locale === 'ar' ? 'EN' : 'AR'}</span>
            </button>

            {user ? (
              <div className="hidden items-center gap-2 sm:flex">
                <Link
                  href={`/${locale}/mfa`}
                  onClick={() => handleLinkClick(`/${locale}/mfa`)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-cta border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    mfaSetupRequired
                      ? 'border-copper-glow bg-portal-accentSurface text-gold-cta'
                      : 'border-portal-border bg-portal-card text-portal-ink hover:border-gold-cta'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{messages.auth.mfaShortLabel}</span>
                </Link>
                <span className="hidden max-w-[140px] truncate text-xs text-portal-secondary xl:inline-flex items-center gap-1">
                  <User className="h-3.5 w-3.5 text-copper-core shrink-0" aria-hidden="true" />
                  {user.fullName}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label={messages.auth.logoutButton}
                  className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border bg-portal-card px-3 text-xs font-semibold text-portal-secondary transition-colors hover:border-copper-glow hover:text-portal-ink whitespace-nowrap"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{messages.auth.logoutButton}</span>
                </button>
              </div>
            ) : (
              <Link
                href={`/${locale}/clients/login`}
                prefetch={false}
                onPointerEnter={() => handleWarmLink(`/${locale}/clients/login`)}
                onTouchStart={() => handleWarmLink(`/${locale}/clients/login`)}
                onClick={() => handleLinkClick(`/${locale}/clients/login`)}
                className="hidden sm:inline-flex h-9 items-center justify-center rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover whitespace-nowrap"
              >
                {messages.nav.login}
              </Link>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={messages.nav.openMenu}
              aria-expanded={drawerOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-cta border border-portal-border text-portal-ink hover:border-gold-cta lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {ENFORCE_MANDATORY_MFA && mfaSetupRequired && pathname && !pathname.includes('/mfa') ? (
          <div className="border-t border-copper-glow/50 bg-portal-accentSurface px-4 py-2 text-center text-xs text-portal-ink">
            {messages.auth.mfaMandatoryBanner}{' '}
            <Link
              href={`/${locale}/mfa?setup=required`}
              onClick={() => handleLinkClick(`/${locale}/mfa?setup=required`)}
              className="font-bold text-copper-core underline"
            >
              {messages.auth.mfaSetupNow}
            </Link>
          </div>
        ) : null}
      </header>

      <main
        className={`flex-1 transition-opacity duration-150 ${
          isNavigating ? 'opacity-60 pointer-events-none' : 'opacity-100'
        }`}
      >
        <ViewTransition variant="public">{children}</ViewTransition>
      </main>

      <FloatingSupportAndFooter />

      <div
        style={{
          visibility: drawerOpen ? 'visible' : 'hidden',
          transition: drawerOpen
            ? 'visibility 0ms linear 0ms'
            : 'visibility 0ms linear 190ms',
        }}
        className={`fixed inset-0 z-50 lg:hidden ${
          drawerOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        role="dialog"
        aria-modal={drawerOpen}
        aria-hidden={!drawerOpen}
      >
        <div
          onClick={closeDrawer}
          className={`absolute inset-0 bg-black/80 transition-opacity duration-[180ms] ease-out ${
            drawerOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <aside
          style={{
            transform: drawerOpen ? 'translate3d(0, 0, 0)' : closedTransform,
            transition: 'transform 190ms cubic-bezier(0.22, 1, 0.36, 1)',
            willChange: drawerOpen ? 'transform' : 'auto',
          }}
          className={`absolute inset-y-0 flex w-[82vw] max-w-xs flex-col justify-between bg-portal-sidebar p-6 border-portal-border ${
            dir === 'rtl' ? 'right-0 border-l' : 'left-0 border-r'
          }`}
        >
          <div className="overflow-y-auto">
            <div className="flex items-center justify-between border-b border-portal-border pb-4">
              <InfinoxWordmark dark={!isDark} />
              <div className="flex items-center gap-2">
                <PortalThemeToggle />
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label={messages.nav.closeMenu}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-cta border border-portal-border text-portal-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="mt-5 flex flex-col gap-1">
              {navLinks.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    aria-current={active ? 'page' : undefined}
                    onPointerEnter={() => handleWarmLink(item.href)}
                    onTouchStart={() => handleWarmLink(item.href)}
                    onClick={() => handleLinkClick(item.href)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition-colors duration-100 ${
                      active
                        ? 'bg-portal-hover font-bold text-gold-cta'
                        : 'font-medium text-portal-ink hover:bg-portal-hover hover:text-gold-cta'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-copper-core" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              {user ? (
                <Link
                  href={`/${locale}/mfa`}
                  onClick={() => handleLinkClick(`/${locale}/mfa`)}
                  className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-portal-ink hover:bg-portal-hover hover:text-gold-cta"
                >
                  <Shield className="h-4 w-4 text-gold-cta" aria-hidden="true" />
                  <span>{messages.auth.mfaShortLabel}</span>
                </Link>
              ) : null}
            </div>
          </div>

          <div className="border-t border-portal-border pt-4">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                  void handleLogout();
                }}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-cta border border-copper-glow text-sm font-semibold text-portal-ink"
              >
                <LogOut className="h-4 w-4" />
                <span>{messages.auth.logoutButton}</span>
              </button>
            ) : (
              <Link
                href={`/${locale}/clients/login`}
                prefetch={false}
                onPointerEnter={() => handleWarmLink(`/${locale}/clients/login`)}
                onTouchStart={() => handleWarmLink(`/${locale}/clients/login`)}
                onClick={() => handleLinkClick(`/${locale}/clients/login`)}
                className="flex h-11 w-full items-center justify-center rounded-cta bg-gold-cta text-sm font-bold text-ink-onGold"
              >
                {messages.nav.login}
              </Link>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
