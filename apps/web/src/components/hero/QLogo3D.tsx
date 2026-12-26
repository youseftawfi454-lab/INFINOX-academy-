'use client';

import { useTheme } from '@/lib/theme/theme-context';
import { QLogoFallback } from './QLogoFallback';

export { QLogoFallback };

const HERO_LOGO_SRC = '/images/infinox-q-hero.webp';

export function QLogo3D() {
  const { isDark } = useTheme();

  return (
    <div
      className="pointer-events-none relative mx-auto flex h-[340px] w-full max-w-[680px] select-none items-center justify-center sm:h-[420px] md:h-[480px] lg:h-[520px]"
      style={{ touchAction: 'pan-y' }}
      aria-label="INFINOX 3D copper emblem"
    >
      {/* Enlarged warm amber-copper radial glow centered behind the transparent Q opening */}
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

      {/* Pure calm vertical floating stage with fixed emblem angle */}
      <div className="q-hero-stage-3d pointer-events-none relative aspect-square h-[300px] w-[300px] max-w-[90vw] sm:h-[380px] sm:w-[380px] md:h-[440px] md:w-[440px] lg:h-[480px] lg:w-[480px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={HERO_LOGO_SRC}
          alt="INFINOX"
          draggable={false}
          decoding="async"
          fetchPriority="high"
          loading="eager"
          className={`aspect-square h-[300px] w-[300px] max-w-[90vw] select-none object-contain sm:h-[380px] sm:w-[380px] md:h-[440px] md:w-[440px] lg:h-[480px] lg:w-[480px] ${
            isDark ? 'q-hero-shadow-dark' : 'q-hero-shadow-light'
          }`}
        />

        {/* Copper-gold metallic sheen clipped strictly to the Q silhouette via CSS mask */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{
            WebkitMaskImage: `url('${HERO_LOGO_SRC}')`,
            maskImage: `url('${HERO_LOGO_SRC}')`,
            WebkitMaskSize: 'contain',
            maskSize: 'contain',
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
            WebkitMaskPosition: 'center',
            maskPosition: 'center',
            mixBlendMode: 'screen',
          }}
        >
          <div
            className="q-hero-sheen-strip pointer-events-none absolute -inset-y-8 left-0 w-[72%]"
            style={{
              background: isDark
                ? 'linear-gradient(112deg, transparent 16%, rgba(255, 198, 120, 0.34) 36%, rgba(255, 246, 212, 0.82) 50%, rgba(245, 196, 0, 0.42) 60%, rgba(255, 148, 56, 0.24) 70%, transparent 86%)'
                : 'linear-gradient(112deg, transparent 18%, rgba(255, 224, 168, 0.24) 38%, rgba(255, 250, 232, 0.56) 50%, rgba(245, 196, 0, 0.28) 62%, transparent 82%)',
            }}
          />
        </div>
      </div>
    </div>
  );
}
