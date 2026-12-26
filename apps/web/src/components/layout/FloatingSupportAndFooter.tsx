'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Mail, ShieldCheck, ExternalLink } from 'lucide-react';
import { OFFICIAL_FALLBACK_HOMEPAGE } from '@/lib/api/fallback-data';
import type { RegulatoryLicenseItem } from '@/lib/api/types';
import { useLocale } from '@/lib/i18n/locale-context';
import { InfinoxWordmark } from './FloatingHeader';

export function FloatingSupportAndFooter({
  licenses = OFFICIAL_FALLBACK_HOMEPAGE.licenses,
}: {
  licenses?: RegulatoryLicenseItem[];
}) {
  const { messages, dir, locale } = useLocale();
  const pathname = usePathname();
  const isHomeRoute = Boolean(pathname && /^\/(ar|en)\/?$/.test(pathname));
  const [supportOpen, setSupportOpen] = useState(false);
  const [pastHero, setPastHero] = useState(!isHomeRoute);

  useEffect(() => {
    if (!isHomeRoute) {
      setPastHero(true);
      return;
    }

    const updateVisibility = () => {
      const threshold = window.innerHeight * 0.72;
      const isPast = window.scrollY >= threshold;
      setPastHero(isPast);
      if (!isPast) {
        setSupportOpen(false);
      }
    };

    updateVisibility();
    window.addEventListener('scroll', updateVisibility, { passive: true });
    window.addEventListener('resize', updateVisibility, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateVisibility);
      window.removeEventListener('resize', updateVisibility);
    };
  }, [isHomeRoute]);

  const portalUrl = process.env.NEXT_PUBLIC_FXBO_PORTAL_URL || 'https://infinox.com/global/ar';
  const activeLicenses =
    licenses.length > 0 ? licenses : OFFICIAL_FALLBACK_HOMEPAGE.licenses;

  return (
    <>
      <footer id="footer" className="border-t border-line-dark bg-[#050505] py-14 text-white">
        <div className="mx-auto max-w-academy px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Compact 4-licenses governance strip integrated into unified footer */}
          <section
            id="regulation"
            aria-label={messages.regulation.title}
            className="rounded-card border border-line-dark bg-[#0b0b0b] p-5 sm:p-7"
          >
            <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-copper-amber">
                  {messages.regulation.kicker}
                </p>
                <h2 className="mt-1 text-lg font-bold text-white sm:text-xl">
                  {messages.regulation.title}
                </h2>
              </div>
              <p className="max-w-xl text-xs leading-6 text-ink-secondary">
                {messages.regulation.body}
              </p>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {activeLicenses.map((license) => (
                <div
                  key={license.id}
                  className="rounded-lg border border-line-dark bg-black/75 p-4 space-y-1.5"
                >
                  <p className="text-xs font-bold text-copper-amber">
                    {locale === 'ar' ? license.jurisdictionAr : license.jurisdictionEn}
                  </p>
                  <p dir="ltr" className="text-xs font-semibold text-white">
                    {license.entityName}
                  </p>
                  <p className="text-[11px] text-ink-secondary">
                    {locale === 'ar' ? license.regulatorLabelAr : license.regulatorLabelEn}
                  </p>
                  <p dir="ltr" className="ltr-code font-mono text-xs font-bold text-gold-cta">
                    {license.licenseCode}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-1">
              <InfinoxWordmark />
              <p className="mt-4 text-sm leading-7 text-ink-secondary">
                {messages.footer.description}
              </p>
            </div>

            <div>
              <h3 className="text-sm font-bold text-white">{messages.footer.academyHeading}</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-ink-secondary">
                <li>
                  <Link href={`/${locale}/levels`} prefetch={false} className="transition-colors hover:text-gold-cta">
                    {messages.footer.links.levels}
                  </Link>
                </li>
                <li>
                  <Link href={`/${locale}/courses`} prefetch={false} className="transition-colors hover:text-gold-cta">
                    {messages.footer.links.courses}
                  </Link>
                </li>
                <li>
                  <Link href={`/${locale}/live-sessions`} prefetch={false} className="transition-colors hover:text-gold-cta">
                    {messages.footer.links.live}
                  </Link>
                </li>
                <li>
                  <Link href={`/${locale}/library`} prefetch={false} className="transition-colors hover:text-gold-cta">
                    {messages.footer.links.platforms}
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-bold text-white">{messages.footer.resourcesHeading}</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-ink-secondary">
                <li>
                  <Link href={`/${locale}/verify`} prefetch={false} className="transition-colors hover:text-gold-cta">
                    {messages.footer.links.verify}
                  </Link>
                </li>
                <li>
                  <Link href={`/${locale}/#regulation`} prefetch={false} className="transition-colors hover:text-gold-cta">
                    {messages.footer.links.regulation}
                  </Link>
                </li>
                <li>
                  <Link href={`/${locale}/clients/login`} prefetch={false} className="transition-colors hover:text-gold-cta">
                    {messages.footer.links.login}
                  </Link>
                </li>
                <li>
                  <a
                    href={portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 transition-colors hover:text-gold-cta"
                  >
                    <span>{messages.footer.links.portal}</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-bold text-white">{messages.footer.contactHeading}</h3>
              <p className="mt-4 text-sm text-ink-secondary">
                <a
                  href="mailto:support@infinox.com"
                  dir="ltr"
                  className="ltr-code transition-colors hover:text-gold-cta"
                >
                  support@infinox.com
                </a>
              </p>
              <p className="mt-3 text-xs leading-6 text-ink-muted">
                {messages.footer.legalSupport}
              </p>
            </div>
          </div>

          <div className="border-t border-line-dark pt-8">
            <p className="text-xs leading-6 text-ink-muted">{messages.footer.riskWarning}</p>
            <div className="mt-6 flex flex-col justify-between gap-3 text-xs text-ink-muted sm:flex-row sm:items-center">
              <p>{messages.footer.copyright}</p>
              <p dir="ltr" className="ltr-code font-mono text-[11px] text-white/45">
                FSC GB20025832 · CMA 20200000379 · FCA FRN 501057 · A000001246
              </p>
            </div>
          </div>
        </div>
      </footer>

      {/* Compact floating circular copper-Q support button — appears after scrolling past opening hero on homepage */}
      <div
        className={`fixed bottom-5 z-30 transition-all duration-300 ${
          dir === 'rtl' ? 'left-5' : 'right-5'
        } ${
          pastHero
            ? 'translate-y-0 opacity-100 pointer-events-auto'
            : 'translate-y-3 opacity-0 pointer-events-none'
        }`}
        aria-hidden={!pastHero}
      >
        <AnimatePresence>
          {supportOpen && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className={`mb-3 w-72 rounded-card border border-line-dark bg-[#121212] p-5 shadow-card-dark sm:w-80 ${
                dir === 'rtl' ? 'origin-bottom-left' : 'origin-bottom-right'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-bold text-white">{messages.support.title}</h3>
                <button
                  type="button"
                  onClick={() => setSupportOpen(false)}
                  aria-label={messages.nav.closeMenu}
                  className="text-ink-muted hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-2 text-xs leading-6 text-ink-secondary">
                {messages.support.description}
              </p>
              <div className="mt-4 space-y-2 text-xs">
                <a
                  href="mailto:support@infinox.com"
                  className="flex items-center gap-2 rounded-lg border border-line-dark px-3 py-2.5 text-white transition-colors hover:border-gold-cta"
                >
                  <Mail className="h-4 w-4 text-copper-amber" aria-hidden="true" />
                  <span dir="ltr" className="ltr-code">
                    support@infinox.com
                  </span>
                </a>
                <Link
                  href={`/${locale}/verify`}
                  prefetch={false}
                  onClick={() => setSupportOpen(false)}
                  className="flex items-center gap-2 rounded-lg border border-line-dark px-3 py-2.5 text-white transition-colors hover:border-gold-cta"
                >
                  <ShieldCheck className="h-4 w-4 text-gold-cta" aria-hidden="true" />
                  <span>{messages.support.verifyLink}</span>
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setSupportOpen((prev) => !prev)}
          aria-label={messages.nav.support}
          aria-expanded={supportOpen}
          tabIndex={pastHero ? 0 : -1}
          className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-gold-cta/80 bg-[radial-gradient(circle,#ff6a00_0%,#8f2b00_62%,#1a0800_100%)] text-white shadow-floating-badge transition-transform hover:scale-105"
        >
          <span
            aria-hidden="true"
            className="relative flex h-6 w-6 items-center justify-center rounded-full border-[2.5px] border-white"
          >
            <span className="absolute -bottom-[3px] -right-[3px] h-2 w-2 rotate-45 bg-gold-cta" />
          </span>
        </button>
      </div>
    </>
  );
}
