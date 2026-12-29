export const TABLE_EASE: readonly [number, number, number, number] = [0.16, 1, 0.3, 1];
export const TABLE_EXIT_EASE: readonly [number, number, number, number] = [0.4, 0, 1, 1];

export const TABLE_CONTAINER_DURATION = 0.22;
export const TABLE_ROW_DURATION = 0.2;
export const TABLE_EXIT_DURATION = 0.16;
export const TABLE_ROW_STAGGER_STEP = 0.028;
export const TABLE_BODY_DELAY_CHILDREN = 0.03;
export const TABLE_MAX_STAGGER_INDEX = 12;

export const TABLE_FILTER_LAYOUT_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
  mass: 0.75,
};

export type TableExitState = {
  opacity: number;
  y: number;
  transition: {
    duration: number;
    ease?: readonly [number, number, number, number];
  };
};

export interface TableMotionPreset {
  initial: { opacity: number; y: number } | false;
  animate: { opacity: number; y: number };
  exit: TableExitState;
  transition: {
    duration: number;
    delay: number;
    ease?: readonly [number, number, number, number];
  };
}

export interface TableLayoutTransition {
  type?: 'spring';
  stiffness?: number;
  damping?: number;
  mass?: number;
  duration?: number;
}

export interface TableBodyVariants {
  [key: string]: {
    transition?: {
      staggerChildren?: number;
      delayChildren?: number;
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

export function getTableRowDelay(index: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(Math.floor(index), TABLE_MAX_STAGGER_INDEX) * TABLE_ROW_STAGGER_STEP;
}

export function getTableRowLayoutTransition(
  reducedMotion = false,
): TableLayoutTransition {
  if (reducedMotion) {
    return { duration: 0 };
  }
  return TABLE_FILTER_LAYOUT_SPRING;
}

export function getTableBodyVariants(reducedMotion = false): TableBodyVariants {
  return {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: reducedMotion ? 0 : TABLE_ROW_STAGGER_STEP,
        delayChildren: reducedMotion ? 0 : TABLE_BODY_DELAY_CHILDREN,
      },
    },
  };
}

export function getTableContainerMotionProps(reducedMotion = false): TableMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: 0, transition: { duration: 0 } },
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    exit: {
      opacity: 0,
      y: -6,
      transition: { duration: TABLE_EXIT_DURATION, ease: TABLE_EXIT_EASE },
    },
    transition: {
      duration: TABLE_CONTAINER_DURATION,
      delay: 0,
      ease: TABLE_EASE,
    },
  };
}

export function getTableEmptyStateMotionProps(reducedMotion = false): TableMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: 0, transition: { duration: 0 } },
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    exit: {
      opacity: 0,
      y: -6,
      transition: { duration: TABLE_EXIT_DURATION, ease: TABLE_EXIT_EASE },
    },
    transition: {
      duration: TABLE_CONTAINER_DURATION,
      delay: 0,
      ease: TABLE_EASE,
    },
  };
}

export function getTableRowMotionProps(
  index: number,
  reducedMotion = false,
): TableMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: 0, transition: { duration: 0 } },
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    exit: {
      opacity: 0,
      y: -4,
      transition: { duration: TABLE_EXIT_DURATION, ease: TABLE_EXIT_EASE },
    },
    transition: {
      duration: TABLE_ROW_DURATION,
      delay: getTableRowDelay(index),
      ease: TABLE_EASE,
    },
  };
}

export function getTableMobileCardMotionProps(
  index: number,
  reducedMotion = false,
): TableMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: 0, transition: { duration: 0 } },
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    exit: {
      opacity: 0,
      y: -6,
      transition: { duration: TABLE_EXIT_DURATION, ease: TABLE_EXIT_EASE },
    },
    transition: {
      duration: TABLE_ROW_DURATION,
      delay: getTableRowDelay(index),
      ease: TABLE_EASE,
    },
  };
}
