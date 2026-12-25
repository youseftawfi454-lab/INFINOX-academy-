'use client';

import dynamic from 'next/dynamic';
import { Component, type ReactNode, useEffect, useState } from 'react';
import arMessages from '../../../messages/ar.json';
import enMessages from '../../../messages/en.json';
import { type SupportedLocale, useLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { QLogoFallback } from './QLogoFallback';

const DynamicQLogo3D = dynamic(
  () => import('./QLogo3D').then((mod) => ({ default: mod.QLogo3D })),
  {
    ssr: false,
    loading: () => <QLogoFallback />,
  },
);

class QLogoErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  override render() {
    if (this.state.hasError) {
      return <QLogoFallback />;
    }
    return this.props.children;
  }
}

export function HeroSection({
  initialLocale,
}: {
  initialLocale?: SupportedLocale;
}) {
  const { locale } = useLocale();
  const { isDark } = useTheme();
  const [routeSynced, setRouteSynced] = useState(false);

  useEffect(() => {
    if (!initialLocale || locale === initialLocale) {
      setRouteSynced(true);
    }
  }, [initialLocale, locale]);

  const activeLocale: SupportedLocale =
    initialLocale && !routeSynced ? initialLocale : locale;
  const isRtl = activeLocale === 'ar';
  const openingTitle = isRtl
    ? arMessages.hero.openingTitle
    : enMessages.hero.openingTitle;

  return (
    <section
      id="top"
      className={`relative flex min-h-[100dvh] w-full flex-col items-center justify-center overflow-x-clip px-3 pb-6 pt-[76px] sm:px-6 sm:pb-8 sm:pt-[80px] lg:px-8 ${
        isDark ? 'bg-[#0A0A0A]' : 'bg-[#f6f7fa]'
      }`}
      style={{
        backgroundImage: isDark
          ? 'radial-gradient(ellipse 72% 58% at 50% 46%, rgba(255, 110, 24, 0.11) 0%, rgba(196, 72, 0, 0.07) 36%, rgba(10, 10, 10, 0) 74%)'
          : 'radial-gradient(ellipse 72% 58% at 50% 46%, rgba(255, 126, 36, 0.10) 0%, rgba(196, 92, 16, 0.05) 38%, rgba(246, 247, 250, 0) 74%)',
      }}
    >
      {!isDark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[72px] border-b border-line-dark bg-black/95"
        />
      )}

      <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-center text-center">
        <div
          className="pointer-events-none w-full select-none"
          style={{ touchAction: 'pan-y' }}
        >
          <QLogoErrorBoundary>
            <DynamicQLogo3D />
          </QLogoErrorBoundary>
        </div>

        <div className="hero-title-entrance relative mt-1 flex w-full max-w-[94vw] items-center justify-center sm:mt-2">
          <div
            aria-hidden="true"
            className="hero-title-glow pointer-events-none absolute inset-x-6 top-1/2 h-20 -translate-y-1/2 rounded-full blur-3xl sm:inset-x-16 sm:h-28"
            style={{
              background: isDark
                ? 'radial-gradient(ellipse at center, rgba(255, 122, 26, 0.28) 0%, rgba(245, 196, 0, 0.16) 44%, rgba(10, 10, 10, 0) 76%)'
                : 'radial-gradient(ellipse at center, rgba(196, 92, 16, 0.16) 0%, rgba(245, 172, 36, 0.10) 46%, rgba(246, 247, 250, 0) 78%)',
            }}
          />

          <h1
            className={`relative z-10 max-w-full text-center font-extrabold ${
              isDark ? 'hero-title-shimmer-dark' : 'hero-title-shimmer-light'
            } ${isRtl ? 'tracking-normal' : 'tracking-[-0.025em]'}`}
            style={{
              fontSize: isRtl
                ? 'clamp(2.35rem, 11vw, 5.5rem)'
                : 'clamp(2rem, 6.2vw, 4.75rem)',
              lineHeight: isRtl ? 1.18 : 1.12,
              letterSpacing: isRtl ? '0px' : '-0.025em',
              paddingBlock: '0.08em',
            }}
          >
            {openingTitle}
          </h1>
        </div>
      </div>
    </section>
  );
}
