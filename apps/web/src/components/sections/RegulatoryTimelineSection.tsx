'use client';

import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import type { RegulatoryLicenseItem } from '@/lib/api/types';
import { useLocale } from '@/lib/i18n/locale-context';

export function RegulatoryTimelineSection({
  licenses,
}: {
  licenses: RegulatoryLicenseItem[];
}) {
  const { locale, messages } = useLocale();
  const sectionRef = useRef<HTMLElement>(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 75%', 'end 60%'],
  });
  const pathLength = useTransform(scrollYProgress, [0, 1], [0.12, 1]);

  const nodeCoords = [
    { cx: 520, cy: 90, align: 'start' },
    { cx: 140, cy: 270, align: 'end' },
    { cx: 520, cy: 460, align: 'start' },
    { cx: 140, cy: 650, align: 'end' },
  ];

  return (
    <section
      id="regulation"
      ref={sectionRef}
      className="relative overflow-x-clip bg-canvas-black py-24 sm:py-32"
    >
      <div className="mx-auto max-w-academy px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold tracking-wide text-copper-amber">
            {messages.regulation.kicker}
          </p>
          <h2 className="mt-3 text-3xl font-bold leading-tight text-white sm:text-4xl lg:text-5xl">
            {messages.regulation.title}
          </h2>
          <p className="mt-5 text-base leading-8 text-ink-secondary sm:text-lg">
            {messages.regulation.body}
          </p>
        </div>

        {/* Glowing S-Curve Timeline matching infinox.com/global/ar */}
        <div className="relative mx-auto mt-16 max-w-3xl">
          <svg
            viewBox="0 0 660 760"
            className="pointer-events-none hidden h-full w-full md:block"
            preserveAspectRatio="none"
            aria-hidden="true"
            style={{ position: 'absolute', inset: 0 }}
          >
            <defs>
              <linearGradient id="sCurveGlowGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#7A2400" />
                <stop offset="35%" stopColor="#FF6A00" />
                <stop offset="75%" stopColor="#FF9A2E" />
                <stop offset="100%" stopColor="#F5C400" />
              </linearGradient>
              <filter id="sCurveBlur" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="7" result="coloredBlur" />
                <feMerge>
                  <feMergeNode in="coloredBlur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Static dim guide track */}
            <path
              d="M 520 30 C 660 110, 620 200, 330 220 C 40 240, 20 350, 330 390 C 640 430, 620 550, 330 580 C 40 610, 40 690, 220 730"
              fill="none"
              stroke="rgba(255,106,0,0.22)"
              strokeWidth="2.5"
            />
            {/* Scroll-reactive luminous S-curve */}
            <motion.path
              d="M 520 30 C 660 110, 620 200, 330 220 C 40 240, 20 350, 330 390 C 640 430, 620 550, 330 580 C 40 610, 40 690, 220 730"
              fill="none"
              stroke="url(#sCurveGlowGrad)"
              strokeWidth="3.5"
              strokeLinecap="round"
              filter="url(#sCurveBlur)"
              style={{ pathLength }}
            />
          </svg>

          <div className="relative z-10 flex flex-col gap-10 md:gap-16">
            {licenses.slice(0, 4).map((license, idx) => {
              const isOdd = idx % 2 === 1;
              const coord = nodeCoords[idx];
              return (
                <motion.div
                  key={license.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-50px' }}
                  transition={{ duration: 0.45, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className={`flex flex-col md:w-[58%] ${
                    isOdd ? 'md:self-end md:text-end' : 'md:self-start md:text-start'
                  }`}
                >
                  <div className="rounded-card border border-line-dark bg-[#0e0e0e]/95 p-6 transition-colors hover:border-copper-glow/55 sm:p-7">
                    <div
                      className={`mb-4 flex items-center gap-3 ${
                        isOdd ? 'md:flex-row-reverse' : ''
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 rounded-full bg-white shadow-[0_0_16px_4px_rgba(255,154,46,0.75)]"
                      />
                      <span className="font-mono text-xs font-semibold text-copper-amber ltr-code">
                        0{coord ? idx + 1 : 1}
                      </span>
                    </div>

                    <h3 className="text-2xl font-bold text-white">
                      {locale === 'ar' ? license.jurisdictionAr : license.jurisdictionEn}
                    </h3>
                    <p dir="ltr" className="ltr-code mt-2 text-sm font-medium text-ink-secondary">
                      {license.entityName}
                    </p>
                    <p className="mt-3 text-sm text-white/90">
                      <span>
                        {locale === 'ar' ? license.regulatorLabelAr : license.regulatorLabelEn}
                      </span>{' '}
                      <span dir="ltr" className="ltr-code font-mono font-bold text-gold-cta">
                        {license.licenseCode}
                      </span>
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
