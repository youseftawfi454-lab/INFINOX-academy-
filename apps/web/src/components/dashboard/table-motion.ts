export const TABLE_EASE: readonly [number, number, number, number] = [0.16, 1, 0.3, 1];

export const TABLE_CONTAINER_DURATION = 0.22;
export const TABLE_ROW_DURATION = 0.2;
export const TABLE_ROW_STAGGER_STEP = 0.028;
export const TABLE_MAX_STAGGER_INDEX = 12;

export interface TableMotionPreset {
  initial: { opacity: number; y: number } | false;
  animate: { opacity: number; y: number };
  transition: {
    duration: number;
    delay: number;
    ease?: readonly [number, number, number, number];
  };
}

export function getTableRowDelay(index: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(Math.floor(index), TABLE_MAX_STAGGER_INDEX) * TABLE_ROW_STAGGER_STEP;
}

export function getTableContainerMotionProps(reducedMotion = false): TableMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, y: 0 },
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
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
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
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
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: TABLE_ROW_DURATION,
      delay: getTableRowDelay(index),
      ease: TABLE_EASE,
    },
  };
}
