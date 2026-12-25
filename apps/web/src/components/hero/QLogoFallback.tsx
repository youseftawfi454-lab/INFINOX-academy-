'use client';

/**
 * Lightweight pure SVG/CSS 3D fallback used automatically on low-power devices,
 * when WebGL is unavailable, or when prefers-reduced-motion is enabled.
 * Kept separate from QLogo3D so SSR never imports @react-three/fiber.
 */
export function QLogoFallback() {
  return (
    <div
      className="relative flex h-64 w-64 items-center justify-center sm:h-80 sm:w-80 lg:h-96 lg:w-96"
      style={{ perspective: '1000px' }}
      aria-hidden="true"
    >
      <div
        className="absolute inset-4 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(255,154,46,0.52) 0%, rgba(196,72,0,0.28) 42%, rgba(0,0,0,0) 72%)',
        }}
      />
      <svg
        viewBox="0 0 240 240"
        className="copper-q-fallback-ring relative h-52 w-52 drop-shadow-[0_24px_48px_rgba(255,106,0,0.45)] sm:h-64 sm:w-64 lg:h-72 lg:w-72"
      >
        <defs>
          <linearGradient id="infinoxCopperGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffb36b" />
            <stop offset="38%" stopColor="#ff6a00" />
            <stop offset="72%" stopColor="#b93c00" />
            <stop offset="100%" stopColor="#5a1800" />
          </linearGradient>
          <linearGradient id="infinoxTailGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ff9a2e" />
            <stop offset="55%" stopColor="#c44800" />
            <stop offset="100%" stopColor="#4c1400" />
          </linearGradient>
        </defs>
        <path
          d="M174 176 A76 76 0 1 1 196 122 L162 122 A44 44 0 1 0 150 154 Z"
          fill="url(#infinoxCopperGrad)"
        />
        <polygon points="122,138 144,118 202,188 178,208" fill="url(#infinoxTailGrad)" />
        <polygon points="104,166 132,126 146,158 128,148" fill="url(#infinoxCopperGrad)" />
      </svg>
    </div>
  );
}
