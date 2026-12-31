export const CHECKMARK_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 24,
  mass: 0.6,
};

export const CHECKMARK_DRAW_EASE: readonly [number, number, number, number] = [
  0.16, 1, 0.3, 1,
];

export const CHECKMARK_RING_DURATION = 0.34;
export const CHECKMARK_TICK_DURATION = 0.26;
export const CHECKMARK_TICK_DELAY = 0.14;
export const CHECKMARK_PULSE_DURATION = 0.55;
export const CHECKMARK_STAGGER_STEP = 0.045;
export const CHECKMARK_MAX_DELAY = 0.42;

export function getCheckmarkStaggerDelay(index: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(index * CHECKMARK_STAGGER_STEP, CHECKMARK_MAX_DELAY);
}

export interface CheckmarkContainerMotionPreset {
  initial: { opacity: number; scale: number } | false;
  animate: { opacity: number; scale: number };
  exit: { opacity: number; scale: number; transition: { duration: number } };
  transition: (typeof CHECKMARK_SPRING & { delay?: number }) | { duration: number };
}

export interface CheckmarkStrokeMotionPreset {
  initial: { pathLength: number; opacity: number } | false;
  animate: { pathLength: number; opacity: number };
  transition: {
    duration: number;
    delay: number;
    ease?: readonly [number, number, number, number];
  };
}

export interface CheckmarkPulseMotionPreset {
  initial: { scale: number; opacity: number };
  animate: { scale: number; opacity: number };
  transition: {
    duration: number;
    delay: number;
    ease: readonly [number, number, number, number];
  };
}

export function getCheckmarkContainerMotionProps(
  completed: boolean,
  reducedMotion = false,
  delay = 0,
): CheckmarkContainerMotionPreset {
  if (reducedMotion) {
    return {
      initial: false,
      animate: { opacity: 1, scale: 1 },
      exit: { opacity: 0, scale: 1, transition: { duration: 0.1 } },
      transition: { duration: 0 },
    };
  }

  return {
    initial: completed ? { opacity: 0, scale: 0.65 } : { opacity: 0, scale: 0.88 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.72, transition: { duration: 0.14 } },
    transition: delay > 0 ? { ...CHECKMARK_SPRING, delay } : CHECKMARK_SPRING,
  };
}

export function getCheckmarkCircleMotionProps(
  completed: boolean,
  reducedMotion = false,
  delay = 0,
): CheckmarkStrokeMotionPreset {
  if (reducedMotion || !completed) {
    return {
      initial: false,
      animate: { pathLength: 1, opacity: 1 },
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { pathLength: 0, opacity: 0.4 },
    animate: { pathLength: 1, opacity: 1 },
    transition: {
      duration: CHECKMARK_RING_DURATION,
      delay,
      ease: CHECKMARK_DRAW_EASE,
    },
  };
}

export function getCheckmarkPathMotionProps(
  completed: boolean,
  reducedMotion = false,
  delay = 0,
): CheckmarkStrokeMotionPreset {
  if (reducedMotion || !completed) {
    return {
      initial: false,
      animate: { pathLength: 1, opacity: 1 },
      transition: { duration: 0, delay: 0 },
    };
  }

  return {
    initial: { pathLength: 0, opacity: 0 },
    animate: { pathLength: 1, opacity: 1 },
    transition: {
      duration: CHECKMARK_TICK_DURATION,
      delay: delay + CHECKMARK_TICK_DELAY,
      ease: CHECKMARK_DRAW_EASE,
    },
  };
}

export function getCheckmarkPulseMotionProps(
  reducedMotion = false,
  delay = 0,
): CheckmarkPulseMotionPreset | undefined {
  if (reducedMotion) return undefined;
  return {
    initial: { scale: 0.8, opacity: 0.65 },
    animate: { scale: 1.75, opacity: 0 },
    transition: {
      duration: CHECKMARK_PULSE_DURATION,
      delay: delay + 0.08,
      ease: CHECKMARK_DRAW_EASE,
    },
  };
}
