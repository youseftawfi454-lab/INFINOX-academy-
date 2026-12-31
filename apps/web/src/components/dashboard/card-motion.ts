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

export const QUICKLINK_CARD_SPRING = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 24,
  mass: 0.6,
};

export function getQuickLinkCardVariants(
  accent: DashboardCardAccent = 'gold',
  reducedMotion = false,
) {
  if (reducedMotion) return undefined;
  const hover = getDashboardCardHoverAnimation('quicklink', accent, false);
  const tap = getDashboardCardTapAnimation(false);
  if (!hover || !tap) return undefined;
  return {
    rest: {
      scale: 1,
      y: 0,
      boxShadow: DASHBOARD_CARD_REST_SHADOW,
      transition: QUICKLINK_CARD_SPRING,
    },
    hover: {
      ...hover,
      scale: 1.024,
      y: -3,
      transition: QUICKLINK_CARD_SPRING,
    },
    tap: {
      ...tap,
      scale: 0.985,
      y: -1,
      transition: QUICKLINK_CARD_SPRING,
    },
  };
}

export const KPI_ENTRANCE_EASE: readonly [number, number, number, number] = [0.16, 1, 0.3, 1];
export const KPI_ENTRANCE_DURATION = 0.38;
export const KPI_ENTRANCE_STAGGER_STEP = 0.05;
export const KPI_ENTRANCE_MAX_INDEX = 11;

export const KPI_VIEWPORT_OPTIONS = {
  once: true,
  amount: 0.12,
} as const;

export interface KpiEntranceMotionPreset {
  initial: { opacity: number; scale: number; y: number } | false;
  animate: { opacity: number; scale: number; y: number };
  viewport: { once: boolean; amount: number };
  transition: {
    duration: number;
    delay: number;
    ease?: readonly [number, number, number, number];
  };
}

export function getKpiCardEntranceDelay(index: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(Math.floor(index), KPI_ENTRANCE_MAX_INDEX) * KPI_ENTRANCE_STAGGER_STEP;
}

export function getKpiCardEntranceMotionProps(
  index: number,
  reducedMotion = false,
): KpiEntranceMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, scale: 1, y: 0 },
      viewport: { ...KPI_VIEWPORT_OPTIONS },
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { opacity: 0, scale: 0.95, y: 12 },
    animate: { opacity: 1, scale: 1, y: 0 },
    viewport: { ...KPI_VIEWPORT_OPTIONS },
    transition: {
      duration: KPI_ENTRANCE_DURATION,
      delay: getKpiCardEntranceDelay(index),
      ease: KPI_ENTRANCE_EASE,
    },
  };
}

export interface KpiIconMotionVariants {
  rest: { scale: number; rotate: number };
  hover: { scale: number; rotate: number };
  tap: { scale: number };
}

export function getKpiIconMotionVariants(
  reducedMotion = false,
): KpiIconMotionVariants | undefined {
  if (reducedMotion) return undefined;
  return {
    rest: { scale: 1, rotate: 0 },
    hover: { scale: 1.08, rotate: -2 },
    tap: { scale: 0.96 },
  };
}

export const KPI_COUNTUP_EASE: readonly [number, number, number, number] = [0.16, 1, 0.3, 1];
export const KPI_COUNTUP_DURATION = 0.85;

export function getKpiSheenVariants(reducedMotion = false) {
  if (reducedMotion) {
    return {
      rest: { scaleX: 1, opacity: 0 },
      hover: { scaleX: 1, opacity: 0 },
    };
  }
  return {
    rest: {
      scaleX: 0.25,
      opacity: 0,
      transition: { duration: 0.26, ease: KPI_ENTRANCE_EASE },
    },
    hover: {
      scaleX: 1,
      opacity: 1,
      transition: { duration: 0.38, ease: KPI_ENTRANCE_EASE },
    },
  };
}

export interface ParsedKpiCountUpValue {
  animatable: boolean;
  raw: string;
  target: number;
  decimals: number;
  useGrouping: boolean;
  prefix: string;
  suffix: string;
}

export interface KpiCountUpTransition {
  duration: number;
  delay: number;
  ease?: readonly [number, number, number, number];
}

function countNumericDecimals(rawNumber: string | number): number {
  const str = String(rawNumber);
  const dotIdx = str.indexOf('.');
  if (dotIdx === -1) return 0;
  return Math.min(4, str.length - dotIdx - 1);
}

function formatWithCommas(fixedNumber: string): string {
  const [integerPart, decimalPart] = fixedNumber.split('.');
  const sign = integerPart.startsWith('-') ? '-' : '';
  const digits = sign ? integerPart.slice(1) : integerPart;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimalPart !== undefined ? `${sign}${grouped}.${decimalPart}` : `${sign}${grouped}`;
}

export function parseKpiCountUpValue(value: string | number): ParsedKpiCountUpValue {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value === 0) {
      return {
        animatable: false,
        raw: String(value),
        target: 0,
        decimals: 0,
        useGrouping: false,
        prefix: '',
        suffix: '',
      };
    }
    return {
      animatable: true,
      raw: String(value),
      target: value,
      decimals: countNumericDecimals(value),
      useGrouping: false,
      prefix: '',
      suffix: '',
    };
  }

  const trimmed = value.trim();
  const match = trimmed.match(/^([+$€£]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(%|\s*\/\s*5)?$/);
  if (!match) {
    return {
      animatable: false,
      raw: value,
      target: 0,
      decimals: 0,
      useGrouping: false,
      prefix: '',
      suffix: '',
    };
  }

  const prefix = match[1] ?? '';
  const rawInteger = match[2];
  const rawFraction = match[3];
  const suffix = match[4] ?? '';
  const normalized = `${rawInteger.replace(/,/g, '')}${rawFraction ? `.${rawFraction}` : ''}`;
  const numericTarget = Number(normalized);

  if (!Number.isFinite(numericTarget) || numericTarget === 0) {
    return {
      animatable: false,
      raw: value,
      target: 0,
      decimals: 0,
      useGrouping: false,
      prefix: '',
      suffix: '',
    };
  }

  return {
    animatable: true,
    raw: value,
    target: numericTarget,
    decimals: rawFraction ? Math.min(4, rawFraction.length) : 0,
    useGrouping: rawInteger.includes(','),
    prefix,
    suffix,
  };
}

export function formatKpiCountUpFrame(
  latest: number,
  parsed: ParsedKpiCountUpValue,
): string {
  if (!parsed.animatable) return parsed.raw;
  const safeValue = Number.isFinite(latest) ? latest : parsed.target;
  const baseNumber =
    parsed.decimals > 0
      ? safeValue.toFixed(parsed.decimals)
      : String(Math.round(safeValue));
  const formatted = parsed.useGrouping ? formatWithCommas(baseNumber) : baseNumber;
  return `${parsed.prefix}${formatted}${parsed.suffix}`;
}

export function shouldStartKpiCountUp(params: {
  enabled: boolean;
  animatable: boolean;
  reducedMotion: boolean;
  inView: boolean;
}): boolean {
  if (!params.enabled || !params.animatable || params.reducedMotion) return false;
  return params.inView;
}

export function getKpiCountUpTransition(
  entranceIndex?: number,
  reducedMotion = false,
): KpiCountUpTransition {
  if (reducedMotion) {
    return { duration: 0, delay: 0 };
  }

  return {
    duration: KPI_COUNTUP_DURATION,
    delay: entranceIndex !== undefined ? getKpiCardEntranceDelay(entranceIndex) : 0,
    ease: KPI_COUNTUP_EASE,
  };
}

export const COURSE_CARD_ENTRANCE_EASE: readonly [number, number, number, number] = [0.16, 1, 0.3, 1];
export const COURSE_CARD_ENTRANCE_DURATION = 0.3;
export const COURSE_CARD_ENTRANCE_STAGGER_STEP = 0.05;
export const COURSE_CARD_ENTRANCE_MAX_INDEX = 8;

export const COURSE_CARD_VIEWPORT_OPTIONS = {
  once: true,
  amount: 0.1,
} as const;

export interface CourseCardEntranceMotionPreset {
  initial: { opacity: number; scale: number; y: number } | false;
  whileInView: { opacity: number; scale: number; y: number };
  viewport: { once: boolean; amount: number };
  transition: {
    duration: number;
    delay: number;
    ease?: readonly [number, number, number, number];
  };
}

export function getCourseCardEntranceDelay(index: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(Math.floor(index), COURSE_CARD_ENTRANCE_MAX_INDEX) * COURSE_CARD_ENTRANCE_STAGGER_STEP;
}

export function getCourseCardEntranceMotionProps(
  index: number,
  reducedMotion = false,
): CourseCardEntranceMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      whileInView: { opacity: 1, scale: 1, y: 0 },
      viewport: { ...COURSE_CARD_VIEWPORT_OPTIONS },
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { opacity: 0, scale: 0.96, y: 12 },
    whileInView: { opacity: 1, scale: 1, y: 0 },
    viewport: { ...COURSE_CARD_VIEWPORT_OPTIONS },
    transition: {
      duration: COURSE_CARD_ENTRANCE_DURATION,
      delay: getCourseCardEntranceDelay(index),
      ease: COURSE_CARD_ENTRANCE_EASE,
    },
  };
}

export function getCourseCardHoverAnimation(
  locked: boolean,
  reducedMotion = false,
): CardHoverPreset | undefined {
  if (reducedMotion) return undefined;
  const accent: DashboardCardAccent = locked ? 'gold' : 'copper';
  return {
    scale: 1.018,
    y: -3,
    boxShadow: DASHBOARD_CARD_HOVER_SHADOW[accent],
  };
}

export const CATALOG_CARD_REST_SHADOW_DARK = DASHBOARD_CARD_REST_SHADOW;
export const CATALOG_CARD_REST_SHADOW_LIGHT =
  '0 1px 3px 0 rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(15, 23, 42, 0)';

export const CATALOG_CARD_HOVER_SHADOW_DARK: Record<'copper' | 'gold', string> = {
  copper:
    '0 20px 42px -16px rgba(0, 0, 0, 0.62), 0 0 26px -8px rgba(255, 106, 0, 0.42)',
  gold:
    '0 20px 42px -16px rgba(0, 0, 0, 0.62), 0 0 26px -8px rgba(245, 196, 0, 0.36)',
};

export const CATALOG_CARD_HOVER_SHADOW_LIGHT: Record<'copper' | 'gold', string> = {
  copper:
    '0 18px 36px -14px rgba(15, 23, 42, 0.16), 0 8px 22px -10px rgba(255, 106, 0, 0.28)',
  gold:
    '0 18px 36px -14px rgba(15, 23, 42, 0.16), 0 8px 22px -10px rgba(245, 196, 0, 0.3)',
};

export function getCatalogCardRestShadow(isDark = true): string {
  return isDark ? CATALOG_CARD_REST_SHADOW_DARK : CATALOG_CARD_REST_SHADOW_LIGHT;
}

export interface CatalogCardHoverOptions {
  locked: boolean;
  isDark?: boolean;
  reducedMotion?: boolean;
  liftY?: number;
  scale?: number;
}

export function getCatalogCardHoverAnimation({
  locked,
  isDark = true,
  reducedMotion = false,
  liftY = -5,
  scale = 1.012,
}: CatalogCardHoverOptions): CardHoverPreset | undefined {
  if (reducedMotion) return undefined;
  const accent: 'copper' | 'gold' = locked ? 'gold' : 'copper';
  const palette = isDark
    ? CATALOG_CARD_HOVER_SHADOW_DARK
    : CATALOG_CARD_HOVER_SHADOW_LIGHT;
  return {
    scale,
    y: liftY,
    boxShadow: palette[accent],
  };
}

export const CATALOG_CARD_ENTRANCE_EASE: readonly [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];
export const CATALOG_CARD_ENTRANCE_DURATION = 0.42;
export const CATALOG_STAGGER_STEP = 0.075;
export const CATALOG_STAGGER_DELAY_CHILDREN = 0.05;
export const CATALOG_STAGGER_MAX_INDEX = 9;

export function getCatalogCardEntranceDelay(index: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(Math.floor(index), CATALOG_STAGGER_MAX_INDEX) * CATALOG_STAGGER_STEP;
}

export interface CatalogGridVariants {
  [key: string]: {
    transition?: {
      staggerChildren: number;
      delayChildren: number;
    };
  };
  hidden: Record<string, never>;
  visible: {
    transition: {
      staggerChildren: number;
      delayChildren: number;
    };
  };
}

export function getCatalogGridVariants(reducedMotion = false): CatalogGridVariants {
  if (reducedMotion) {
    return {
      hidden: {},
      visible: {
        transition: {
          staggerChildren: 0,
          delayChildren: 0,
        },
      },
    };
  }
  return {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: CATALOG_STAGGER_STEP,
        delayChildren: CATALOG_STAGGER_DELAY_CHILDREN,
      },
    },
  };
}

export interface CatalogCardEntrancePreset {
  initial: { opacity: number; y: number; scale: number } | false;
  animate: { opacity: number; y: number; scale: number };
  exit: {
    opacity: number;
    y?: number;
    scale?: number;
    transition: { duration: number; ease?: readonly [number, number, number, number] };
  };
  transition: {
    duration: number;
    delay: number;
    ease?: readonly [number, number, number, number];
  };
}

export function getCatalogCardEntranceProps(
  index: number,
  reducedMotion = false,
): CatalogCardEntrancePreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: {
        opacity: 0,
        transition: { duration: 0.14 },
      },
      transition: {
        duration: 0,
        delay: 0,
      },
    };
  }

  return {
    initial: { opacity: 0, y: 22, scale: 0.95 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: {
      opacity: 0,
      y: -8,
      scale: 0.96,
      transition: { duration: 0.2, ease: [0.4, 0, 1, 1] },
    },
    transition: {
      duration: CATALOG_CARD_ENTRANCE_DURATION,
      delay: CATALOG_STAGGER_DELAY_CHILDREN + getCatalogCardEntranceDelay(index),
      ease: CATALOG_CARD_ENTRANCE_EASE,
    },
  };
}

export const CATALOG_HOVER_EASE: readonly [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];
export const CATALOG_HOVER_SPRING = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
  mass: 0.85,
};
export const CATALOG_HOVER_SHADOW_DURATION = 0.38;

export function getCatalogCardHoverTransition(reducedMotion = false) {
  if (reducedMotion) return { duration: 0 };
  return {
    ...CATALOG_HOVER_SPRING,
    boxShadow: { duration: CATALOG_HOVER_SHADOW_DURATION, ease: CATALOG_HOVER_EASE },
  };
}

export function getCatalogCardSheenVariants(reducedMotion = false) {
  if (reducedMotion) {
    return {
      rest: { scaleX: 1, opacity: 0 },
      hover: { scaleX: 1, opacity: 0 },
    };
  }
  return {
    rest: {
      scaleX: 0.35,
      opacity: 0,
      transition: { duration: 0.28, ease: CATALOG_HOVER_EASE },
    },
    hover: {
      scaleX: 1,
      opacity: 1,
      transition: { duration: 0.4, ease: CATALOG_HOVER_EASE },
    },
  };
}

export function getCatalogCardBannerGlowVariants(reducedMotion = false) {
  if (reducedMotion) {
    return {
      rest: { opacity: 0 },
      hover: { opacity: 0 },
    };
  }
  return {
    rest: {
      opacity: 0,
      transition: { duration: 0.32, ease: CATALOG_HOVER_EASE },
    },
    hover: {
      opacity: 1,
      transition: { duration: 0.42, ease: CATALOG_HOVER_EASE },
    },
  };
}

export function getCatalogCardArrowVariants(isRtl: boolean, reducedMotion = false) {
  if (reducedMotion) {
    return {
      rest: { x: 0 },
      hover: { x: 0 },
    };
  }
  return {
    rest: { x: 0, transition: CATALOG_HOVER_SPRING },
    hover: { x: isRtl ? -4 : 4, transition: CATALOG_HOVER_SPRING },
  };
}

export function getCatalogCardIconVariants(reducedMotion = false) {
  if (reducedMotion) {
    return {
      rest: { scale: 1, y: 0 },
      hover: { scale: 1, y: 0 },
    };
  }
  return {
    rest: { scale: 1, y: 0, transition: CATALOG_HOVER_SPRING },
    hover: { scale: 1.07, y: -1, transition: CATALOG_HOVER_SPRING },
  };
}

export type CatalogCardHoverState = {
  y: number;
  scale: number;
  boxShadow: string;
  transition: ReturnType<typeof getCatalogCardHoverTransition>;
};

export interface CatalogCardHoverVariants {
  [key: string]: CatalogCardHoverState;
  rest: CatalogCardHoverState;
}

export function getCatalogCardHoverVariants({
  locked,
  isDark = true,
  reducedMotion = false,
  liftY = -5,
  scale = 1.014,
}: CatalogCardHoverOptions): CatalogCardHoverVariants {
  const restShadow = getCatalogCardRestShadow(isDark);
  const transition = getCatalogCardHoverTransition(reducedMotion);
  const restState: CatalogCardHoverState = {
    y: 0,
    scale: 1,
    boxShadow: restShadow,
    transition,
  };
  const hoverPreset = getCatalogCardHoverAnimation({
    locked,
    isDark,
    reducedMotion,
    liftY,
    scale,
  });

  if (!hoverPreset) {
    return { rest: restState };
  }

  return {
    rest: restState,
    hover: {
      ...hoverPreset,
      transition,
    },
  };
}

export const DASHBOARD_PANEL_ENTRANCE_EASE: readonly [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];
export const DASHBOARD_PANEL_ENTRANCE_DURATION = 0.38;
export const DASHBOARD_PANEL_STAGGER_STEP = 0.06;
export const DASHBOARD_PANEL_MAX_INDEX = 8;

export const DASHBOARD_PANEL_VIEWPORT_OPTIONS = {
  once: true,
  amount: 0.12,
} as const;

export interface DashboardPanelEntrancePreset {
  initial: { opacity: number; y: number; scale: number } | false;
  animate: { opacity: number; y: number; scale: number };
  viewport: { once: boolean; amount: number };
  transition: {
    duration: number;
    delay: number;
    ease?: readonly [number, number, number, number];
  };
}

export function getDashboardPanelEntranceDelay(index: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(Math.floor(index), DASHBOARD_PANEL_MAX_INDEX) * DASHBOARD_PANEL_STAGGER_STEP;
}

export function getDashboardPanelEntranceMotionProps(
  index: number,
  reducedMotion = false,
): DashboardPanelEntrancePreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0, scale: 1 },
      viewport: { ...DASHBOARD_PANEL_VIEWPORT_OPTIONS },
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: 16, scale: 0.98 },
    animate: { opacity: 1, y: 0, scale: 1 },
    viewport: { ...DASHBOARD_PANEL_VIEWPORT_OPTIONS },
    transition: {
      duration: DASHBOARD_PANEL_ENTRANCE_DURATION,
      delay: getDashboardPanelEntranceDelay(index),
      ease: DASHBOARD_PANEL_ENTRANCE_EASE,
    },
  };
}

export const DASHBOARD_CHART_BAR_DURATION = 0.55;
export const DASHBOARD_CHART_BAR_STAGGER = 0.06;

export function getDashboardBarMotionProps(
  index: number,
  reducedMotion = false,
) {
  if (reducedMotion) {
    return {
      initial: false as const,
      animate: { scaleX: 1 },
      transition: { duration: 0, delay: 0 },
    };
  }

  const safeIndex = Number.isFinite(index) && index > 0 ? Math.min(Math.floor(index), 8) : 0;
  return {
    initial: { scaleX: 0 },
    animate: { scaleX: 1 },
    transition: {
      duration: DASHBOARD_CHART_BAR_DURATION,
      delay: 0.1 + safeIndex * DASHBOARD_CHART_BAR_STAGGER,
      ease: DASHBOARD_PANEL_ENTRANCE_EASE,
    },
  };
}

export const DASHBOARD_RING_DURATION = 0.8;

export function getDashboardRingMotionProps(
  circumference: number,
  targetOffset: number,
  reducedMotion = false,
) {
  if (reducedMotion) {
    return {
      initial: false as const,
      animate: { strokeDashoffset: targetOffset },
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { strokeDashoffset: circumference },
    animate: { strokeDashoffset: targetOffset },
    transition: {
      duration: DASHBOARD_RING_DURATION,
      delay: 0.12,
      ease: DASHBOARD_PANEL_ENTRANCE_EASE,
    },
  };
}

