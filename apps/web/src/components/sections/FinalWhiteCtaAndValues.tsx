'use client';

import { motion } from 'framer-motion';
import { useLocale } from '@/lib/i18n/locale-context';

export function FinalWhiteCtaAndValues() {
  const { messages, locale } = useLocale();

  return (
    <>
      {/* Decisive high-contrast transition to pure WHITE (#FFFFFF) mirroring end of INFINOX video */}
      <section id="final-cta" className="bg-canvas-white py-24 text-ink-onLight sm:py-32">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <p className="text-xs font-semibold tracking-wide text-copper-core">
            {messages.finalCta.kicker}
          </p>
          <h2 className="mt-3 text-3xl font-bold leading-tight text-ink-onLight sm:text-4xl lg:text-5xl">
            {messages.finalCta.title}
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-8 text-ink-secondaryLight sm:text-lg">
            {messages.finalCta.subtitle}
          </p>

          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <a
              href={`/${locale}/clients/register`}
              className="inline-flex min-h-[52px] w-full items-center justify-center rounded-cta bg-gold-cta px-8 text-sm font-bold text-ink-onGold shadow-gold-cta transition-colors hover:bg-gold-hover sm:w-auto whitespace-nowrap shrink-0"
            >
              {messages.finalCta.primaryButton}
            </a>
            <a
              href={`/${locale}/clients/login`}
              className="inline-flex min-h-[52px] w-full items-center justify-center rounded-cta border border-neutral-300 bg-transparent px-8 text-sm font-semibold text-ink-onLight transition-colors hover:border-ink-onLight sm:w-auto whitespace-nowrap shrink-0"
            >
              {messages.finalCta.secondaryButton}
            </a>
          </div>
        </div>
      </section>

      {/* Dark bordered Values grid with signature peeking amber-orange top cap */}
      <section id="values" className="bg-canvas-black py-20 sm:py-28">
        <div className="mx-auto max-w-academy px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-copper-amber">
              {messages.values.kicker}
            </p>
            <h2 className="mt-3 text-3xl font-bold text-white sm:text-4xl">
              {messages.values.title}
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {messages.values.items.map((item, idx) => (
              <motion.article
                key={item.title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.4, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="relative overflow-hidden rounded-card border border-line-dark bg-surface-card p-7"
              >
                <div
                  aria-hidden="true"
                  className="mb-6 h-2 w-20 rounded-full bg-card-top-amber"
                />
                <h3 className="text-xl font-bold text-white">{item.title}</h3>
                <p className="mt-4 text-sm leading-7 text-ink-secondary">{item.description}</p>
              </motion.article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
