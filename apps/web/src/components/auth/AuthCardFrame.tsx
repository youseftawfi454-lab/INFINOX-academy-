'use client';

import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { InfinoxWordmark } from '@/components/layout/FloatingHeader';
import { useLocale } from '@/lib/i18n/locale-context';

export function AuthCardFrame({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { messages } = useLocale();

  return (
    <section className="relative overflow-hidden py-12 sm:py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(circle_at_50%_0%,rgba(255,106,0,0.22),rgba(122,36,0,0.08)_45%,transparent_75%)]"
      />
      <div className="relative mx-auto max-w-lg px-4 sm:px-6">
        <div className="mb-8 flex flex-col items-center text-center">
          <Link href="/" className="mb-5">
            <InfinoxWordmark />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded border border-copper-core/50 bg-copper-deep/25 px-3 py-1 text-[11px] font-semibold text-copper-amber">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{messages.auth.securityTag}</span>
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h1>
          <p className="mt-2 max-w-md text-sm text-ink-secondary">{subtitle}</p>
        </div>

        <div className="rounded-card border border-line-dark bg-[#0e0e0e] p-6 shadow-2xl sm:p-8">
          {children}
        </div>

        {footer ? <div className="mt-6 text-center text-sm text-ink-secondary">{footer}</div> : null}
      </div>
    </section>
  );
}
