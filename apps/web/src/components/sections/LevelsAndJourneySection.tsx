'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { useLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';

const DARK_LEVEL_GRADIENTS = [
  'linear-gradient(135deg, #241008 0%, #0f0f0f 55%, #090909 100%)',
  'linear-gradient(135deg, #3b1708 0%, #14100e 55%, #0a0a0a 100%)',
  'linear-gradient(135deg, #5c2208 0%, #1b100b 55%, #0a0a0a 100%)',
  'linear-gradient(135deg, #7a2a04 0%, #241108 55%, #0a0a0a 100%)',
];

const LIGHT_LEVEL_GRADIENTS = [
  'linear-gradient(135deg, #fffaf5 0%, #ffffff 60%, #f8fafc 100%)',
  'linear-gradient(135deg, #fff4eb 0%, #ffffff 60%, #f8fafc 100%)',
  'linear-gradient(135deg, #ffedd9 0%, #ffffff 60%, #f8fafc 100%)',
  'linear-gradient(135deg, #ffe3c4 0%, #ffffff 60%, #f8fafc 100%)',
];

function LevelVisualMotif({ code }: { code: string }) {
  if (code === '01') {
    return (
      <svg viewBox="0 0 220 96" className="h-24 w-full text-copper-amber/60" aria-hidden="true">
        <path d="M12 80 L62 62 L106 66 L154 38 L208 22" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="62" cy="62" r="3" fill="#F5C400" />
        <circle cx="154" cy="38" r="3" fill="#F5C400" />
        <line x1="12" y1="84" x2="208" y2="84" stroke="rgba(196,72,0,0.2)" strokeWidth="1" />
      </svg>
    );
  }
  if (code === '02') {
    return (
      <svg viewBox="0 0 220 96" className="h-24 w-full text-copper-glow/65" aria-hidden="true">
        <rect x="24" y="42" width="16" height="32" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <line x1="32" y1="28" x2="32" y2="82" stroke="currentColor" strokeWidth="1.5" />
        <rect x="64" y="28" width="16" height="38" fill="rgba(255,106,0,0.22)" stroke="currentColor" strokeWidth="1.5" />
        <line x1="72" y1="16" x2="72" y2="78" stroke="currentColor" strokeWidth="1.5" />
        <rect x="104" y="34" width="16" height="24" fill="none" stroke="#F5C400" strokeWidth="1.5" />
        <line x1="112" y1="22" x2="112" y2="74" stroke="#F5C400" strokeWidth="1.5" />
        <rect x="144" y="20" width="16" height="44" fill="rgba(255,106,0,0.3)" stroke="currentColor" strokeWidth="1.5" />
        <rect x="184" y="14" width="16" height="30" fill="rgba(245,196,0,0.25)" stroke="#F5C400" strokeWidth="1.5" />
      </svg>
    );
  }
  if (code === '03') {
    return (
      <svg viewBox="0 0 220 96" className="h-24 w-full text-copper-amber/65" aria-hidden="true">
        <path d="M10 74 Q60 22 110 54 T210 20" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M10 82 Q60 44 110 68 T210 38" fill="none" stroke="rgba(245,196,0,0.6)" strokeWidth="1.5" strokeDasharray="5 5" />
        <rect x="86" y="42" width="48" height="28" rx="4" fill="rgba(255,106,0,0.14)" stroke="currentColor" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 220 96" className="h-24 w-full text-gold-cta/70" aria-hidden="true">
      <circle cx="110" cy="48" r="32" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="110" cy="48" r="20" fill="none" stroke="rgba(255,106,0,0.6)" strokeWidth="1.5" strokeDasharray="4 4" />
      <line x1="20" y1="48" x2="200" y2="48" stroke="rgba(196,72,0,0.2)" strokeWidth="1" />
      <circle cx="110" cy="48" r="4" fill="#F5C400" />
    </svg>
  );
}

function JourneyDiagram({ code, isDark }: { code: string; isDark: boolean }) {
  return (
    <div
      className={`flex h-28 w-full items-center justify-center rounded-lg border p-4 ${
        isDark ? 'border-white/10 bg-black/50' : 'border-portal-border bg-portal-elevated'
      }`}
    >
      <LevelVisualMotif code={code} />
    </div>
  );
}

export function LevelsAndJourneySection() {
  const { messages, dir, locale } = useLocale();
  const { isDark } = useTheme();
  const gradients = isDark ? DARK_LEVEL_GRADIENTS : LIGHT_LEVEL_GRADIENTS;

  return (
    <section id="levels" className="bg-portal-bg py-14 sm:py-20 text-portal-ink">
      <div className="mx-auto max-w-academy px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wide text-copper-amber">
            {messages.levels.kicker}
          </p>
          <h1 className="mt-3 text-3xl font-bold text-portal-ink sm:text-4xl">
            {messages.levels.title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-portal-secondary">
            {messages.levels.subtitle}
          </p>
        </div>

        {/* Wide numbered gradient cards (01–04) navigating directly to filtered courses */}
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {messages.levels.items.map((level, idx) => (
            <motion.div
              key={level.code}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.42, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
            >
              <Link
                href={`/${locale}/courses?level=${encodeURIComponent(level.code)}`}
                style={{ background: gradients[idx] }}
                className="group relative flex min-h-[260px] flex-col justify-between overflow-hidden rounded-card border border-portal-border p-7 transition-colors hover:border-copper-glow/70 sm:p-9"
              >
                <div className="flex items-start justify-between gap-4">
                  <span dir="ltr" className="ltr-code font-mono text-2xl font-bold text-copper-amber">
                    {level.code}
                  </span>
                  <div className="w-40 opacity-85 transition-opacity group-hover:opacity-100">
                    <LevelVisualMotif code={level.code} />
                  </div>
                </div>

                <div className="mt-6">
                  <h2 className="text-2xl font-bold text-portal-ink sm:text-3xl">{level.title}</h2>
                  <p className="mt-3 max-w-lg text-sm leading-7 text-portal-secondary sm:text-base">
                    {level.description}
                  </p>
                  <div className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-copper-core group-hover:text-gold-cta">
                    <span>{messages.levels.exploreLabel}</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform group-hover:translate-x-[-4px] rtl:group-hover:translate-x-[-4px] ltr:group-hover:translate-x-[4px]"
                    >
                      {dir === 'rtl' ? '←' : '→'}
                    </span>
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>

        {/* Learning Journey cards with diagram header and scroll-animated divider */}
        <div className="mt-20">
          <div className="text-center">
            <p className="text-xs font-semibold tracking-wide text-copper-amber">
              {messages.journey.kicker}
            </p>
            <h2 className="mt-3 text-3xl font-bold text-portal-ink sm:text-4xl">
              {messages.journey.title}
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {messages.journey.steps.map((step, idx) => (
              <motion.article
                key={step.code}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.4, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col rounded-card border border-portal-border bg-portal-card p-6"
              >
                <JourneyDiagram code={step.code} isDark={isDark} />

                <div className="mt-5 text-center">
                  <span dir="ltr" className="ltr-code font-mono text-sm font-bold text-copper-amber">
                    {step.code}
                  </span>
                </div>

                <motion.div
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.55, delay: 0.1 + idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className="mx-auto my-3 h-px w-full origin-center bg-gradient-to-r from-transparent via-copper-glow/70 to-transparent"
                />

                <h3 className="text-center text-lg font-bold text-portal-ink">{step.title}</h3>
                <p className="mt-3 text-center text-sm leading-6 text-portal-secondary">
                  {step.description}
                </p>
              </motion.article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
