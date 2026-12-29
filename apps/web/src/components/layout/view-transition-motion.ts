export const VIEW_EASE: readonly [number, number, number, number] = [0.16, 1, 0.3, 1];
export const VIEW_EXIT_EASE: readonly [number, number, number, number] = [0.4, 0, 1, 1];

export const VIEW_ENTER_DURATION = 0.24;
export const VIEW_EXIT_DURATION = 0.14;
export const PORTAL_VIEW_ENTER_DURATION = 0.2;
export const TAB_ENTER_DURATION = 0.2;
export const TAB_EXIT_DURATION = 0.12;

export const VIEW_ENTER_OFFSET_PX = 8;
export const PORTAL_VIEW_ENTER_OFFSET_PX = 6;
export const VIEW_EXIT_OFFSET_PX = -4;

export const TAB_INDICATOR_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.7,
};

export type ViewTransitionVariant = 'public' | 'portal';

export type ViewExitState = {
  opacity: number;
  y: number;
  transition: {
    duration: number;
    ease?: readonly [number, number, number, number];
  };
};

export interface ViewTransitionPreset {
  initial: { opacity: number; y: number } | false;
  animate: { opacity: number; y: number };
  exit: ViewExitState;
  transition: {
    duration: number;
    ease?: readonly [number, number, number, number];
  };
}

export interface TabIndicatorTransition {
  type?: 'spring';
  stiffness?: number;
  damping?: number;
  mass?: number;
  duration?: number;
}

export function normalizeRouteKey(pathname: string | null | undefined): string {
  if (!pathname) return '/';
  const clean = pathname.split('?')[0].split('#')[0].replace(/\/+$/, '');
  return clean || '/';
}

export function shouldAnimateViewChange(
  initialPath: string | null | undefined,
  currentPath: string | null | undefined,
  hasNavigated: boolean,
  reducedMotion = false,
): boolean {
  if (reducedMotion) return false;
  if (hasNavigated) return true;
  if (!initialPath || !currentPath) return false;
  return normalizeRouteKey(initialPath) !== normalizeRouteKey(currentPath);
}

export function getViewTransitionProps(
  variant: ViewTransitionVariant = 'public',
  reducedMotion = false,
): ViewTransitionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: 0, transition: { duration: 0 } },
      transition: { duration: 0 },
    };
  }

  const isPortal = variant === 'portal';
  return {
    initial: {
      opacity: 0,
      y: isPortal ? PORTAL_VIEW_ENTER_OFFSET_PX : VIEW_ENTER_OFFSET_PX,
    },
    animate: { opacity: 1, y: 0 },
    exit: {
      opacity: 0,
      y: VIEW_EXIT_OFFSET_PX,
      transition: {
        duration: VIEW_EXIT_DURATION,
        ease: VIEW_EXIT_EASE,
      },
    },
    transition: {
      duration: isPortal ? PORTAL_VIEW_ENTER_DURATION : VIEW_ENTER_DURATION,
      ease: VIEW_EASE,
    },
  };
}

export function getTabPanelTransitionProps(
  reducedMotion = false,
): ViewTransitionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: 0, transition: { duration: 0 } },
      transition: { duration: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: PORTAL_VIEW_ENTER_OFFSET_PX },
    animate: { opacity: 1, y: 0 },
    exit: {
      opacity: 0,
      y: VIEW_EXIT_OFFSET_PX,
      transition: {
        duration: TAB_EXIT_DURATION,
        ease: VIEW_EXIT_EASE,
      },
    },
    transition: {
      duration: TAB_ENTER_DURATION,
      ease: VIEW_EASE,
    },
  };
}

export function getTabIndicatorTransition(
  reducedMotion = false,
): TabIndicatorTransition {
  if (reducedMotion) {
    return { duration: 0 };
  }
  return TAB_INDICATOR_SPRING;
}
