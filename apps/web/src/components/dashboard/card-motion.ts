export type DashboardCardAccent = 'copper' | 'gold' | 'emerald' | 'neutral';
export type DashboardCardVariant = 'kpi' | 'chart' | 'quicklink' | 'panel';

export const DASHBOARD_CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 26,
  mass: 0.65,
};

export const DASHBOARD_CARD_REST_SHADOW =
  '0 1px 2px 0 rgba(0, 0, 0, 0.16), 0 0 0 1px rgba(255, 255, 255, 0)';

export const DASHBOARD_CARD_HOVER_SHADOW: Record<DashboardCardAccent, string> = {
  copper:
    '0 14px 30px -10px rgba(0, 0, 0, 0.5), 0 0 22px -6px rgba(255, 106, 0, 0.28)',
  gold:
    '0 14px 30px -10px rgba(0, 0, 0, 0.5), 0 0 22px -6px rgba(245, 196, 0, 0.26)',
  emerald:
    '0 14px 30px -10px rgba(0, 0, 0, 0.5), 0 0 22px -6px rgba(16, 185, 129, 0.24)',
  neutral:
    '0 14px 28px -12px rgba(0, 0, 0, 0.48), 0 0 18px -6px rgba(255, 255, 255, 0.1)',
};

export const DASHBOARD_CHART_HOVER_SHADOW =
  '0 18px 38px -16px rgba(0, 0, 0, 0.52), 0 0 24px -10px rgba(245, 196, 0, 0.16)';

export type CardHoverPreset = {
  scale: number;
  y: number;
  boxShadow: string;
};

export function getDashboardCardHoverAnimation(
  variant: DashboardCardVariant,
  accent: DashboardCardAccent = 'copper',
  reducedMotion = false,
): CardHoverPreset | undefined {
  if (reducedMotion) return undefined;

  if (variant === 'chart') {
    return {
      scale: 1.008,
      y: -2,
      boxShadow: DASHBOARD_CHART_HOVER_SHADOW,
    };
  }

  if (variant === 'quicklink') {
    return {
      scale: 1.02,
      y: -2,
      boxShadow: DASHBOARD_CARD_HOVER_SHADOW[accent],
    };
  }

  if (variant === 'panel') {
    return {
      scale: 1.012,
      y: -2,
      boxShadow: DASHBOARD_CARD_HOVER_SHADOW[accent],
    };
  }

  return {
    scale: 1.022,
    y: -3,
    boxShadow: DASHBOARD_CARD_HOVER_SHADOW[accent],
  };
}

export function getDashboardCardTapAnimation(
  reducedMotion = false,
): { scale: number; y: number } | undefined {
  if (reducedMotion) return undefined;
  return { scale: 0.992, y: -1 };
}
