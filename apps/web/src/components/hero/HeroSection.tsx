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
  const heroCopy = isRtl ? arMessages.hero : enMessages.hero;

  const arWords = heroCopy.openingTitle.trim().split(/\s+/);
  const arLine1 = arWords.slice(0, 2).join(' ');
  const arLine2 = arWords.slice(2).join(' ');

  return (
    <section
      id="top"
      className={`relative flex min-h-[100dvh] w-full flex-col items-center justify-center overflow-x-hidden px-3 pb-6 pt-[74px] sm:px-6 sm:pb-8 sm:pt-[78px] lg:px-8 ${
        isDark ? 'bg-[#000000]' : 'bg-[#f6f7fa]'
      }`}
      style={{
        backgroundImage: isDark
          ? 'radial-gradient(ellipse 78% 62% at 50% 45%, rgba(178, 56, 12, 0.28) 0%, rgba(118, 24, 6, 0.18) 38%, rgba(0, 0, 0, 0) 76%)'
          : 'radial-gradient(ellipse 76% 60% at 50% 45%, rgba(218, 108, 32, 0.12) 0%, rgba(168, 48, 10, 0.05) 38%, rgba(246, 247, 250, 0) 74%)',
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

        <div className="hero-title-entrance relative -mt-1 flex w-full max-w-[94vw] items-center justify-center sm:mt-0">
          <div
            aria-hidden="true"
            className="hero-title-glow pointer-events-none absolute inset-x-4 top-1/2 h-24 -translate-y-1/2 rounded-full blur-3xl sm:inset-x-12 sm:h-32"
            style={{
              background: isDark
                ? 'radial-gradient(ellipse at center, rgba(232, 128, 42, 0.36) 0%, rgba(245, 196, 0, 0.22) 44%, rgba(0, 0, 0, 0) 76%)'
                : 'radial-gradient(ellipse at center, rgba(196, 92, 16, 0.18) 0%, rgba(245, 172, 36, 0.11) 46%, rgba(246, 247, 250, 0) 78%)',
            }}
          />

          <h1
            className={`relative z-10 text-center font-extrabold ${
              isDark ? 'hero-title-shimmer-dark' : 'hero-title-shimmer-light'
            } ${
              isRtl
                ? 'text-[2.65rem] leading-[1.18] tracking-normal sm:text-6xl md:text-7xl lg:text-[5rem]'
                : 'max-w-[20ch] text-[2.15rem] leading-[1.1] tracking-[-0.025em] sm:text-5xl md:text-6xl lg:text-7xl'
            }`}
            style={{
              letterSpacing: isRtl ? '0px' : '-0.025em',
              paddingBlock: '0.1em',
            }}
          >
            {isRtl && arLine2 ? (
              <>
                <span className="block">{arLine1}</span>
                <span className="block">{arLine2}</span>
              </>
            ) : (
              heroCopy.openingTitle
            )}
          </h1>
        </div>
      </div>
    </section>
  );
}
