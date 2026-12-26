import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  Globe,
  Loader2,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';
import { PortalThemeToggle } from '@/portals/shared/PortalThemeToggle';

export function InfinoxWordmark({ dark = false }: { dark?: boolean }) {
  return (
    <span
      dir="ltr"
      className={`inline-flex items-center font-sans text-[19px] font-semibold tracking-[0.14em] whitespace-nowrap shrink-0 select-none ${
        dark ? 'text-[#0A0A0A]' : 'text-[#FFFFFF]'
      }`}
    >
      INFIN
      <span
        aria-hidden="true"
        className="relative mx-[1.5px] inline-flex h-[15px] w-[15px] items-center justify-center"
      >
        <span
          className="h-full w-full rounded-full border-[2px] border-current"
          style={{
            WebkitMaskImage:
              'conic-gradient(from 0deg, #000 0deg 126deg, transparent 126deg 154deg, #000 154deg 360deg)',
            maskImage:
              'conic-gradient(from 0deg, #000 0deg 126deg, transparent 126deg 154deg, #000 154deg 360deg)',
          }}
        />
        <span className="absolute bottom-[0.5px] right-[-1.5px] h-[2px] w-[6px] rotate-45 bg-current" />
      </span>
      X
    </span>
  );
}

export function FloatingHeader() {
  const { messages, toggleLocale, dir, locale } = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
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
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

  const navItems = [
    { href: `/${locale}/levels`, label: messages.nav.levels },
    { href: `/${locale}/courses`, label: messages.nav.courses },
    { href: `/${locale}/library`, label: messages.nav.library },
    { href: `/${locale}/live-sessions`, label: messages.nav.live },
    { href: `/${locale}/verify`, label: messages.nav.verify },
  ];

  const closedTransform =
    dir === 'rtl' ? 'translate3d(100%, 0, 0)' : 'translate3d(-100%, 0, 0)';

  return (
    <>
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

      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-200 ${
          scrolled
            ? 'border-b border-line-dark bg-[#050505]'
            : 'bg-transparent'
        }`}
      >
        <div className="mx-auto flex h-[72px] max-w-academy items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href={`/${locale}`}
            prefetch={false}
            onPointerEnter={() => handleWarmLink(`/${locale}`)}
            onTouchStart={() => handleWarmLink(`/${locale}`)}
            onClick={() => handleLinkClick(`/${locale}`)}
            aria-label={messages.brand.academyName}
            className="whitespace-nowrap shrink-0"
          >
            <InfinoxWordmark />
          </Link>

          <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary navigation">
            {navItems.map((item) => {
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
                  className={`whitespace-nowrap shrink-0 text-sm font-medium transition-colors ${
                    active ? 'text-gold-cta font-bold' : 'text-white/80 hover:text-gold-cta'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PortalThemeToggle variant="hero" />

            <button
              type="button"
              onClick={toggleLocale}
              aria-label={messages.nav.switchLangAria}
              className="inline-flex h-10 items-center gap-1.5 rounded-cta border border-white/20 px-3 text-xs font-semibold text-white transition-colors hover:border-gold-cta hover:text-gold-cta whitespace-nowrap shrink-0"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span dir="ltr">{messages.nav.switchLang}</span>
            </button>

            <Link
              href={`/${locale}/clients/login`}
              prefetch={false}
              onPointerEnter={() => handleWarmLink(`/${locale}/clients/login`)}
              onTouchStart={() => handleWarmLink(`/${locale}/clients/login`)}
              onClick={() => handleLinkClick(`/${locale}/clients/login`)}
              className="hidden sm:inline-flex h-10 items-center justify-center rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover whitespace-nowrap shrink-0"
            >
              {messages.nav.login}
            </Link>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={messages.nav.openMenu}
              aria-expanded={drawerOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-cta border border-white/20 text-white transition-colors hover:border-gold-cta hover:text-gold-cta lg:hidden shrink-0"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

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
          className={`absolute inset-y-0 flex w-[84vw] max-w-sm flex-col justify-between border-line-dark bg-[#0a0a0a] p-6 ${
            dir === 'rtl' ? 'right-0 border-l' : 'left-0 border-r'
          }`}
        >
          <div className="overflow-y-auto">
            <div className="flex items-center justify-between border-b border-line-dark pb-5">
              <InfinoxWordmark />
              <div className="flex items-center gap-2">
                <PortalThemeToggle variant="hero" />
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label={messages.nav.closeMenu}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-cta border border-line-dark text-white hover:border-gold-cta hover:text-gold-cta"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-1">
              {navItems.map((item) => {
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
                    className={`flex items-center justify-between rounded-lg px-3 py-3 text-base font-medium transition-colors duration-100 ${
                      active
                        ? 'bg-surface-card text-gold-cta font-bold'
                        : 'text-white/90 hover:bg-surface-card hover:text-gold-cta'
                    }`}
                  >
                    <span>{item.label}</span>
                    <ArrowUpRight className="h-4 w-4 text-copper-amber" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 border-t border-line-dark pt-5">
            <Link
              href={`/${locale}/clients/login`}
              prefetch={false}
              onPointerEnter={() => handleWarmLink(`/${locale}/clients/login`)}
              onTouchStart={() => handleWarmLink(`/${locale}/clients/login`)}
              onClick={() => handleLinkClick(`/${locale}/clients/login`)}
              className="flex h-12 w-full items-center justify-center rounded-cta bg-gold-cta text-sm font-bold text-ink-onGold transition-colors hover:bg-gold-hover"
            >
              {messages.nav.login}
            </Link>
            <Link
              href={`/${locale}/clients/register`}
              prefetch={false}
              onPointerEnter={() => handleWarmLink(`/${locale}/clients/register`)}
              onTouchStart={() => handleWarmLink(`/${locale}/clients/register`)}
              onClick={() => handleLinkClick(`/${locale}/clients/register`)}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-cta border border-gold-cta text-sm font-semibold text-white transition-colors hover:bg-gold-cta/10"
            >
              <ShieldCheck className="h-4 w-4 text-gold-cta" aria-hidden="true" />
              <span>{messages.nav.openAccount}</span>
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
