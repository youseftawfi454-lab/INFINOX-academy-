import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Globe,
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
      className={`inline-flex items-center font-sans text-xl font-bold tracking-[0.14em] whitespace-nowrap shrink-0 select-none ${
        dark ? 'text-ink-onLight' : 'text-ink-primary'
      }`}
    >
      INFIN
      <span className="relative mx-[1px] inline-flex h-[17px] w-[17px] items-center justify-center rounded-full border-[2.4px] border-current">
        <span
          aria-hidden="true"
          className="absolute -bottom-[2px] -right-[2px] h-[6px] w-[6px] rotate-45 bg-copper-glow"
        />
      </span>
      X
    </span>
  );
}

export function FloatingHeader() {
  const { messages, toggleLocale, dir, locale } = useLocale();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 48);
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

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${
          scrolled
            ? 'border-b border-line-dark bg-[#0A0A0A]/80 backdrop-blur-md'
            : 'bg-transparent'
        }`}
      >
        <div className="mx-auto flex h-[72px] max-w-academy items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href={`/${locale}`} prefetch={true} aria-label={messages.brand.academyName} className="whitespace-nowrap shrink-0">
            <InfinoxWordmark />
          </Link>

          <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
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
              prefetch={true}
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

      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setDrawerOpen(false)}
              className="absolute inset-0 bg-black/80"
            />
            <motion.aside
              initial={{ x: dir === 'rtl' ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: dir === 'rtl' ? '100%' : '-100%' }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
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
                      onClick={() => setDrawerOpen(false)}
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
                        prefetch={true}
                        aria-current={active ? 'page' : undefined}
                        onClick={() => setDrawerOpen(false)}
                        className={`flex items-center justify-between rounded-lg px-3 py-3 text-base font-medium transition-colors ${
                          active ? 'bg-surface-card text-gold-cta font-bold' : 'text-white/90 hover:bg-surface-card hover:text-gold-cta'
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
                  prefetch={true}
                  onClick={() => setDrawerOpen(false)}
                  className="flex h-12 w-full items-center justify-center rounded-cta bg-gold-cta text-sm font-bold text-ink-onGold transition-colors hover:bg-gold-hover"
                >
                  {messages.nav.login}
                </Link>
                <Link
                  href={`/${locale}/clients/register`}
                  prefetch={true}
                  onClick={() => setDrawerOpen(false)}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-cta border border-gold-cta text-sm font-semibold text-white transition-colors hover:bg-gold-cta/10"
                >
                  <ShieldCheck className="h-4 w-4 text-gold-cta" aria-hidden="true" />
                  <span>{messages.nav.openAccount}</span>
                </Link>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
