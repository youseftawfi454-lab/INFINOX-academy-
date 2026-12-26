'use client';

import { useTheme } from '@/lib/theme/theme-context';

/**
 * Lightweight image-based fallback for SSR hydration and ErrorBoundary safety.
 * Mirrors the exact dimensions and warm amber glow of QLogo3D to prevent CLS.
 */
export function QLogoFallback() {
  const { isDark } = useTheme();

  return (
    <div
      className="pointer-events-none relative mx-auto flex h-[340px] w-full max-w-[680px] select-none items-center justify-center sm:h-[420px] md:h-[480px] lg:h-[520px]"
      style={{ perspective: '900px', touchAction: 'pan-y' }}
      aria-label="INFINOX"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div
          className="q-hero-glow-pulse h-[380px] w-[380px] max-w-[98vw] rounded-full sm:h-[480px] sm:w-[480px] md:h-[560px] md:w-[560px] lg:h-[620px] lg:w-[620px]"
          style={{
            background: isDark
              ? 'radial-gradient(circle at 48% 46%, rgba(232, 128, 42, 0.88) 0%, rgba(196, 74, 18, 0.68) 22%, rgba(128, 28, 6, 0.52) 42%, rgba(58, 10, 2, 0.24) 58%, transparent 72%)'
              : 'radial-gradient(circle at 48% 46%, rgba(224, 118, 38, 0.36) 0%, rgba(186, 68, 18, 0.22) 24%, rgba(118, 24, 6, 0.11) 44%, transparent 72%)',
          }}
        />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/images/infinox-q-hero.webp"
        alt="INFINOX"
        draggable={false}
        decoding="async"
        fetchPriority="high"
        loading="eager"
        className="relative aspect-square h-[300px] w-[300px] max-w-[90vw] select-none object-contain sm:h-[380px] sm:w-[380px] md:h-[440px] md:w-[440px] lg:h-[480px] lg:w-[480px]"
      />
    </div>
  );
}
