'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import type { AcademyStats } from '@/lib/api/types';
import { useLocale } from '@/lib/i18n/locale-context';

function CountUpValue({
  target,
  prefix = '',
  durationMs = 1100,
}: {
  target: number;
  prefix?: string;
  durationMs?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const [displayValue, setDisplayValue] = useState(target);

  useEffect(() => {
    if (!inView) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplayValue(target);
      return;
    }

    const startTime = performance.now();
    const startVal = target > 1900 && target < 2100 ? target - 16 : 0;
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(startVal + (target - startVal) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [inView, target, durationMs]);

  return (
    <span ref={ref} dir="ltr" className="ltr-code font-bold tabular-nums">
      {prefix}
      {displayValue.toLocaleString('en-US')}
    </span>
  );
}

export function StatsStripSection({ stats }: { stats: AcademyStats }) {
  const { messages } = useLocale();

  const items = [
    { label: messages.stats.founded, value: stats.foundedYear, prefix: '' },
    { label: messages.stats.instruments, value: stats.instrumentsCount, prefix: '+' },
    { label: messages.stats.courses, value: stats.coursesCount, prefix: '+' },
    { label: messages.stats.students, value: stats.studentsCount, prefix: '+' },
    { label: messages.stats.instructors, value: stats.instructorsCount, prefix: '' },
  ];

  return (
    <section
      id="stats"
      aria-label={messages.stats.founded}
      className="border-b border-line-dark bg-canvas-black py-16 sm:py-20"
    >
      <div className="mx-auto max-w-academy px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-y-10 gap-x-6 text-center sm:grid-cols-3 lg:grid-cols-5">
          {items.map((item, idx) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.4, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center justify-center gap-2"
            >
              <div className="text-4xl tracking-tight text-white sm:text-5xl">
                <CountUpValue target={item.value} prefix={item.prefix} />
              </div>
              <p className="text-sm font-medium text-ink-secondary">{item.label}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
