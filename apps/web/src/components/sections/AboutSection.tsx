'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { MonitorSmartphone } from 'lucide-react';
import type { AcademyStats } from '@/lib/api/types';
import { useLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';

export function AboutSection({ stats }: { stats: AcademyStats }) {
  const { messages, dir, locale } = useLocale();
  const { isDark } = useTheme();

  return (
    <section
      id="about"
      className={`relative overflow-x-clip py-20 sm:py-24 ${
        isDark ? 'bg-canvas-soft text-white' : 'bg-portal-bg text-portal-ink'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-[380px] w-[680px] -translate-x-1/2 rounded-full opacity-30"
        style={{
          background:
            'radial-gradient(circle, rgba(255,106,0,0.42) 0%, rgba(122,36,0,0.16) 46%, rgba(0,0,0,0) 72%)',
        }}
      />

      <div className="relative mx-auto grid max-w-academy items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-7"
        >
          <p className="text-xs font-semibold tracking-wide text-copper-amber">
            {messages.about.kicker}
          </p>
          <h2 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">
            {messages.about.title}
          </h2>
          <p
            className={`mt-5 max-w-2xl text-base leading-8 sm:text-lg ${
              isDark ? 'text-ink-secondary' : 'text-portal-secondary'
            }`}
          >
            {messages.about.body}
          </p>
          <p className="mt-6 text-xl font-bold text-gold-cta sm:text-2xl">
            {messages.about.motto}
          </p>

          {/* Compact execution platforms strip */}
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                isDark ? 'text-ink-muted' : 'text-portal-muted'
              }`}
            >
              <MonitorSmartphone className="h-4 w-4 text-copper-amber" aria-hidden="true" />
              <span>{messages.about.platformsHeading}:</span>
            </span>
            {messages.about.platforms.map((platform) => (
              <span
                key={platform}
                dir="ltr"
                className={`ltr-code rounded border px-2.5 py-1 font-mono text-xs font-semibold ${
                  isDark
                    ? 'border-line-dark bg-black/70 text-white'
                    : 'border-portal-border bg-portal-card text-portal-ink'
                }`}
              >
                {platform}
              </span>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-6">
            <Link
              href={`/${locale}/clients/register`}
              className="inline-flex h-12 items-center justify-center rounded-cta bg-gold-cta px-7 text-sm font-bold text-ink-onGold shadow-gold-cta transition-colors hover:bg-gold-hover whitespace-nowrap shrink-0"
            >
              {messages.about.cta}
            </Link>
            <a
              href="#regulation"
              className="inline-flex items-center gap-2 text-sm font-semibold text-copper-amber transition-opacity hover:opacity-80 whitespace-nowrap shrink-0"
            >
              <span>{messages.about.secondaryLink}</span>
              <span aria-hidden="true">{dir === 'rtl' ? '←' : '→'}</span>
            </a>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
          className="lg:col-span-5"
        >
          <div
            className={`relative overflow-hidden rounded-card border p-8 sm:p-10 ${
              isDark
                ? 'border-line-dark bg-surface-card'
                : 'border-portal-border bg-portal-card shadow-sm'
            }`}
          >
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-1 bg-card-top-amber"
            />
            <div className="space-y-5">
              <div
                className={`flex items-baseline justify-between border-b pb-4 ${
                  isDark ? 'border-line-dark' : 'border-portal-border'
                }`}
              >
                <span className={`text-sm ${isDark ? 'text-ink-secondary' : 'text-portal-secondary'}`}>
                  {messages.stats.founded}
                </span>
                <span dir="ltr" className="ltr-code font-mono text-3xl font-bold">
                  {stats.foundedYear}
                </span>
              </div>
              <div
                className={`flex items-baseline justify-between border-b pb-4 ${
                  isDark ? 'border-line-dark' : 'border-portal-border'
                }`}
              >
                <span className={`text-sm ${isDark ? 'text-ink-secondary' : 'text-portal-secondary'}`}>
                  {messages.stats.instruments}
                </span>
                <span dir="ltr" className="ltr-code font-mono text-3xl font-bold text-gold-cta">
                  {stats.instrumentsCount}+
                </span>
              </div>
              <div
                className={`flex items-baseline justify-between border-b pb-4 ${
                  isDark ? 'border-line-dark' : 'border-portal-border'
                }`}
              >
                <span className={`text-sm ${isDark ? 'text-ink-secondary' : 'text-portal-secondary'}`}>
                  {messages.about.levelsLabel}
                </span>
                <span dir="ltr" className="ltr-code font-mono text-3xl font-bold text-copper-amber">
                  01–04
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className={`text-sm ${isDark ? 'text-ink-secondary' : 'text-portal-secondary'}`}>
                  {messages.values.items[3].title}
                </span>
                <span dir="ltr" className="ltr-code font-mono text-3xl font-bold">
                  24/7
                </span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
