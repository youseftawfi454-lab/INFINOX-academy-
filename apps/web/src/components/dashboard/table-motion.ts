export const TABLE_EASE: readonly [number, number, number, number] = [0.16, 1, 0.3, 1];
export const TABLE_EXIT_EASE: readonly [number, number, number, number] = [0.4, 0, 1, 1];

export const TABLE_CONTAINER_DURATION = 0.22;
export const TABLE_ROW_DURATION = 0.2;
export const TABLE_EXIT_DURATION = 0.16;
export const TABLE_FILTER_DURATION = 0.18;
export const TABLE_FILTER_EXIT_DURATION = 0.14;
export const TABLE_ROW_STAGGER_STEP = 0.028;
export const TABLE_FILTER_STAGGER_STEP = 0.014;
export const TABLE_BODY_DELAY_CHILDREN = 0.03;
export const TABLE_MAX_STAGGER_INDEX = 12;
export const TABLE_MAX_FILTER_STAGGER_INDEX = 8;

export type TableTransitionMode = 'initial' | 'filter' | 'sort' | 'none';
export type TableSortDirection = 'asc' | 'desc';
export type TableSortValue = string | number | boolean | Date | null | undefined;

export const TABLE_FILTER_LAYOUT_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 32,
  mass: 0.75,
};

export const TABLE_ROW_TRANSITION_SPRING = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 34,
  mass: 0.7,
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

export interface TableUpdatingBarMotionPreset {
  initial: { opacity: number; x: string } | false;
  animate: { opacity: number; x: string[] | string };
  exit: { opacity: number; transition: { duration: number } };
  transition: {
    duration: number;
    repeat?: number;
    ease?: readonly [number, number, number, number];
  };
}

export function getTableRowDelay(
  index: number,
  maxIndex = TABLE_MAX_STAGGER_INDEX,
  step = TABLE_ROW_STAGGER_STEP,
): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(Math.floor(index), maxIndex) * step;
}

export function getTableRowLayoutTransition(
  reducedMotion = false,
): TableLayoutTransition {
  if (reducedMotion) {
    return { duration: 0 };
  }
  return TABLE_FILTER_LAYOUT_SPRING;
}

export function getTableSortLayoutTransition(
  reducedMotion = false,
): TableLayoutTransition {
  if (reducedMotion) {
    return { duration: 0 };
  }
  return TABLE_ROW_TRANSITION_SPRING;
}

export function classifyTableTransition(
  previousKeys: readonly string[] | null,
  nextKeys: readonly string[],
): TableTransitionMode {
  if (previousKeys === null) return 'initial';
  if (
    previousKeys.length === nextKeys.length &&
    previousKeys.every((key, idx) => key === nextKeys[idx])
  ) {
    return 'none';
  }

  if (previousKeys.length === nextKeys.length) {
    const prevSet = new Set(previousKeys);
    if (nextKeys.every((key) => prevSet.has(key))) {
      return 'sort';
    }
  }

  return 'filter';
}

export function getTableSortChevronRotation(direction: TableSortDirection | null): number {
  return direction === 'desc' ? 180 : 0;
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

export function getTableRowTransitionProps(
  index: number,
  mode: TableTransitionMode,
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

  if (mode === 'initial') {
    return getTableRowMotionProps(index, false);
  }

  if (mode === 'sort' || mode === 'none') {
    return {
      initial: false,
      animate: { opacity: 1, y: 0 },
      exit: {
        opacity: 0,
        y: -4,
        transition: { duration: TABLE_FILTER_EXIT_DURATION, ease: TABLE_EXIT_EASE },
      },
      transition: {
        duration: TABLE_FILTER_DURATION,
        delay: 0,
        ease: TABLE_EASE,
      },
    };
  }

  return {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    exit: {
      opacity: 0,
      y: -4,
      transition: { duration: TABLE_FILTER_EXIT_DURATION, ease: TABLE_EXIT_EASE },
    },
    transition: {
      duration: TABLE_FILTER_DURATION,
      delay: getTableRowDelay(index, TABLE_MAX_FILTER_STAGGER_INDEX, TABLE_FILTER_STAGGER_STEP),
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

export function getTableMobileCardTransitionProps(
  index: number,
  mode: TableTransitionMode,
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

  if (mode === 'initial') {
    return getTableMobileCardMotionProps(index, false);
  }

  if (mode === 'sort' || mode === 'none') {
    return {
      initial: false,
      animate: { opacity: 1, y: 0 },
      exit: {
        opacity: 0,
        y: -5,
        transition: { duration: TABLE_FILTER_EXIT_DURATION, ease: TABLE_EXIT_EASE },
      },
      transition: {
        duration: TABLE_FILTER_DURATION,
        delay: 0,
        ease: TABLE_EASE,
      },
    };
  }

  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    exit: {
      opacity: 0,
      y: -5,
      transition: { duration: TABLE_FILTER_EXIT_DURATION, ease: TABLE_EXIT_EASE },
    },
    transition: {
      duration: TABLE_FILTER_DURATION,
      delay: getTableRowDelay(index, TABLE_MAX_FILTER_STAGGER_INDEX, TABLE_FILTER_STAGGER_STEP),
      ease: TABLE_EASE,
    },
  };
}

export function getTableUpdatingBarMotionProps(
  reducedMotion = false,
): TableUpdatingBarMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 0.75, x: '0%' },
      exit: { opacity: 0, transition: { duration: 0 } },
      transition: { duration: 0 },
    };
  }

  return {
    initial: { opacity: 0, x: '-100%' },
    animate: { opacity: 1, x: ['-100%', '100%'] },
    exit: { opacity: 0, transition: { duration: 0.16 } },
    transition: {
      duration: 1.05,
      repeat: Infinity,
      ease: TABLE_EASE,
    },
  };
}

function normalizeSortPrimitive(value: TableSortValue): number | string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : null;
  }
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  return value.trim().toLowerCase();
}

export function sortTableRows<T>(
  rows: readonly T[],
  getValue: (row: T) => TableSortValue,
  direction: TableSortDirection,
): T[] {
  const factor = direction === 'asc' ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, value: normalizeSortPrimitive(getValue(row)) }))
    .sort((a, b) => {
      if (a.value === null && b.value === null) return a.index - b.index;
      if (a.value === null) return 1;
      if (b.value === null) return -1;

      if (typeof a.value === 'number' && typeof b.value === 'number') {
        if (a.value === b.value) return a.index - b.index;
        return (a.value - b.value) * factor;
      }

      const cmp = String(a.value).localeCompare(String(b.value), undefined, {
        numeric: true,
        sensitivity: 'base',
      });
      if (cmp !== 0) return cmp * factor;
      return a.index - b.index;
    })
    .map((entry) => entry.row);
}
