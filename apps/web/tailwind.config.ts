import path from 'node:path';
import type { Config } from 'tailwindcss';
import tokens from '../../packages/design-system/design-tokens.json';

const webRoot = process.cwd().endsWith(`${path.sep}apps${path.sep}web`) || process.cwd().endsWith('apps/web')
  ? process.cwd()
  : path.resolve(process.cwd(), 'apps/web');

const config: Config = {
  darkMode: ['class', '[data-theme="dark"]'],
  content: [path.join(webRoot, 'src/**/*.{ts,tsx}')],
  theme: {
    extend: {
      colors: {
        canvas: {
          black: tokens.color.background.canvasPureBlack.$value,
          soft: tokens.color.background.canvasSoftBlack.$value,
          white: tokens.color.background.canvasWhiteTransition.$value,
          muted: tokens.color.background.canvasWhiteMuted.$value,
        },
        surface: {
          card: tokens.color.surface.cardBase.$value,
          elevated: tokens.color.surface.cardElevated.$value,
          interactive: tokens.color.surface.cardInteractive.$value,
        },
        line: {
          dark: tokens.color.border.subtleDark.$value,
          strong: tokens.color.border.strongDark.$value,
          light: tokens.color.border.subtleLight.$value,
        },
        copper: {
          deep: tokens.color.brand.copperDeep.$value,
          core: tokens.color.brand.copperCore.$value,
          glow: tokens.color.brand.orangeGlow.$value,
          amber: tokens.color.brand.amberTopCap.$value,
        },
        gold: {
          cta: tokens.color.brand.goldCta.$value,
          hover: tokens.color.brand.goldCtaHover.$value,
          active: tokens.color.brand.goldCtaActive.$value,
        },
        ink: {
          primary: tokens.color.text.primaryOnDark.$value,
          secondary: tokens.color.text.secondaryOnDark.$value,
          muted: tokens.color.text.mutedOnDark.$value,
          onGold: tokens.color.text.onGoldCta.$value,
          onLight: tokens.color.text.primaryOnLight.$value,
          secondaryLight: tokens.color.text.secondaryOnLight.$value,
        },
        portal: {
          bg: 'var(--portal-bg)',
          sidebar: 'var(--portal-sidebar)',
          header: 'var(--portal-header)',
          card: 'var(--portal-card)',
          elevated: 'var(--portal-elevated)',
          input: 'var(--portal-input)',
          border: 'var(--portal-border)',
          borderStrong: 'var(--portal-border-strong)',
          ink: 'var(--portal-ink)',
          secondary: 'var(--portal-ink-secondary)',
          muted: 'var(--portal-ink-muted)',
          accentSurface: 'var(--portal-accent-surface)',
          accentInk: 'var(--portal-accent-ink)',
          hover: 'var(--portal-hover)',
        },
      },
      fontFamily: {
        arabic: ['var(--font-ibm-arabic)', 'var(--font-cairo)', 'sans-serif'],
        latin: ['var(--font-ibm-arabic)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'ui-monospace', 'monospace'],
      },
      backgroundImage: {
        'hero-copper': tokens.gradient.heroCopperRadial.$value,
        'section-copper': tokens.gradient.sectionCopperVertical.$value,
        'card-top-amber': tokens.gradient.cardTopTabOrange.$value,
        'recognition-glow': tokens.gradient.recognitionGlowCanvas.$value,
      },
      boxShadow: {
        'card-dark': tokens.shadow.cardDark.$value,
        'copper-glow': tokens.shadow.copperGlow.$value,
        'gold-cta': tokens.shadow.goldCtaGlow.$value,
        'floating-badge': tokens.shadow.floatingBadge.$value,
      },
      borderRadius: {
        card: tokens.radius.card.$value,
        cta: tokens.radius.ctaButton.$value,
      },
      maxWidth: {
        academy: tokens.spacing.containerMaxWidth.$value,
      },
    },
  },
  plugins: [],
};

export default config;
