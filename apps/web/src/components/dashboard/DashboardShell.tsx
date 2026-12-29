'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Globe,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { InfinoxWordmark } from '@/components/layout/FloatingHeader';
import { ViewTransition } from '@/components/layout/ViewTransition';
import { TierBadge } from '@/components/ui/StateBlocks';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export interface DashboardNavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
}

export function DashboardShell({
  locale,
  title,
  navItems,
  children,
}: {
  locale: SupportedLocale;
  title: string;
  navItems: DashboardNavItem[];
  children: React.ReactNode;
}) {
  const { messages, dir, setLocale } = useLocale();
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const nextLocale: SupportedLocale = locale === 'ar' ? 'en' : 'ar';

  const handleToggleLocale = () => {
    setLocale(nextLocale);
    if (pathname?.startsWith(`/${locale}`)) {
      router.push(pathname.replace(new RegExp(`^/${locale}(?=/|$)`), `/${nextLocale}`));
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push(`/${locale}/login`);
  };

  const isActiveHref = (href: string) => {
    if (!pathname) return false;
    const isRoot = href.endsWith('/student') || href.endsWith('/instructor') || href.endsWith('/admin');
    if (isRoot) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const CollapseIcon = dir === 'rtl'
    ? (collapsed ? ChevronLeft : ChevronRight)
    : (collapsed ? ChevronRight : ChevronLeft);

  const mobileQuickItems = navItems.slice(0, 4);

  return (
    <div className="flex min-h-screen bg-[#060606] text-white">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-line-dark bg-[#0a0a0a] transition-[width] duration-200 lg:flex ${
          dir === 'rtl' ? 'border-l' : 'border-r'
        } ${collapsed ? 'w-[76px]' : 'w-[260px]'}`}
      >
        <div className="flex h-[68px] items-center justify-between border-b border-line-dark px-4">
          {!collapsed ? (
            <Link href="/" className="overflow-hidden">
              <InfinoxWordmark />
            </Link>
          ) : (
            <Link
              href="/"
              aria-label="INFINOX"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border border-copper-core bg-copper-deep/30 font-mono text-sm font-bold text-gold-cta"
            >
              Q
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={messages.dashboard.toggleSidebar}
            className="hidden h-8 w-8 items-center justify-center rounded border border-line-dark text-ink-muted hover:border-gold-cta hover:text-white lg:inline-flex"
          >
            <CollapseIcon className="h-4 w-4" />
          </button>
        </div>

        {!collapsed ? (
          <div className="px-4 pt-4 pb-2">
            <p className="text-[11px] font-semibold tracking-wide text-copper-amber">{title}</p>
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
                    ? 'bg-copper-deep/35 text-gold-cta border border-copper-core/50'
                    : 'text-ink-secondary hover:bg-[#141414] hover:text-white border border-transparent'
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

        <div className="border-t border-line-dark p-3 space-y-2.5">
          {!collapsed && user ? (
            <div className="rounded-lg border border-line-dark bg-[#121212] p-3 space-y-1.5">
              <p className="truncate text-xs font-bold text-white">{user.fullName}</p>
              <p dir="ltr" className="truncate font-mono text-[10px] text-ink-muted">
                {user.roleCode}
              </p>
              <TierBadge tier={user.accountTierCode} />
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className={`flex h-9 w-full items-center justify-center gap-2 rounded-cta border border-line-dark text-xs font-semibold text-ink-secondary transition-colors hover:border-copper-glow hover:text-white ${
              collapsed ? 'px-0' : 'px-3'
            }`}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            {!collapsed ? <span>{messages.auth.logoutButton}</span> : null}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between gap-3 border-b border-line-dark bg-black/95 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={messages.nav.openMenu}
              className="inline-flex h-9 w-9 items-center justify-center rounded-cta border border-line-dark text-white lg:hidden shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-white sm:text-base">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label={messages.dashboard.notificationsLabel}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-cta border border-line-dark text-ink-secondary hover:border-gold-cta hover:text-gold-cta"
              >
                <Bell className="h-4 w-4" />
                {user && !user.mfaEnabled ? (
                  <span className="absolute -top-0.5 -end-0.5 h-2.5 w-2.5 rounded-full bg-copper-glow" />
                ) : null}
              </button>
              {notifOpen ? (
                <div className="absolute end-0 mt-2 w-72 rounded-card border border-line-dark bg-[#121212] p-4 shadow-2xl space-y-2 z-40">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{messages.dashboard.notificationsLabel}</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-ink-muted hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {user && !user.mfaEnabled ? (
                    <Link
                      href={`/${locale}/mfa`}
                      onClick={() => setNotifOpen(false)}
                      className="block rounded-lg border border-copper-core/50 bg-copper-deep/20 p-2.5 text-[11px] text-gold-cta hover:bg-copper-deep/35"
                    >
                      {messages.dashboard.mfaRecommendBanner}
                    </Link>
                  ) : (
                    <p className="py-3 text-center text-[11px] text-ink-muted">
                      {messages.dashboard.noNotifications}
                    </p>
                  )}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={handleToggleLocale}
              className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-line-dark px-3 text-xs font-semibold text-white hover:border-gold-cta hover:text-gold-cta"
            >
              <Globe className="h-3.5 w-3.5" />
              <span dir="ltr">{locale === 'ar' ? 'EN' : 'AR'}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          <ViewTransition variant="portal">{children}</ViewTransition>
        </main>

        {/* Mobile Bottom Quick Nav */}
        <nav
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line-dark bg-[#0a0a0a]/95 lg:hidden"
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
                  active ? 'text-gold-cta' : 'text-ink-muted'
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
              className="absolute inset-0 bg-black/80"
            />
            <motion.aside
              initial={{ x: dir === 'rtl' ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: dir === 'rtl' ? '100%' : '-100%' }}
              transition={{ duration: 0.24 }}
              className={`absolute inset-y-0 flex w-[82vw] max-w-xs flex-col justify-between bg-[#0a0a0a] p-5 border-line-dark ${
                dir === 'rtl' ? 'right-0 border-l' : 'left-0 border-r'
              }`}
            >
              <div className="overflow-y-auto">
                <div className="flex items-center justify-between border-b border-line-dark pb-4">
                  <InfinoxWordmark />
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-cta border border-line-dark text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-4 mb-2 px-2 text-[11px] font-semibold text-copper-amber">{title}</p>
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
                          active ? 'bg-copper-deep/35 text-gold-cta' : 'text-ink-secondary hover:bg-[#141414]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-line-dark pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    void handleLogout();
                  }}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-cta border border-copper-glow text-xs font-semibold text-white"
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
