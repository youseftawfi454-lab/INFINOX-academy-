'use client';

import { useEffect } from 'react';
import { animate, motion, useMotionValue, useReducedMotion } from 'framer-motion';
import {
  getCheckmarkCircleMotionProps,
  getCheckmarkContainerMotionProps,
  getCheckmarkPathMotionProps,
  getCheckmarkPulseMotionProps,
  getCheckmarkStaggerDelay,
} from './checkmark-motion';

export interface AnimatedCheckmarkProps {
  completed?: boolean;
  pulse?: boolean;
  index?: number;
  delay?: number;
  className?: string;
  pulseClassName?: string;
  strokeWidth?: number;
}

export function AnimatedCheckmark({
  completed = true,
  pulse = false,
  index,
  delay,
  className = 'h-4 w-4',
  pulseClassName = 'border-emerald-400/70',
  strokeWidth = 2,
}: AnimatedCheckmarkProps) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const resolvedDelay =
    delay !== undefined
      ? Math.max(0, delay)
      : index !== undefined
        ? getCheckmarkStaggerDelay(index)
        : 0;
  const containerMotion = getCheckmarkContainerMotionProps(
    completed,
    shouldReduceMotion,
    resolvedDelay,
  );
  const pulseMotion =
    pulse && completed ? getCheckmarkPulseMotionProps(shouldReduceMotion, resolvedDelay) : undefined;

  const circleLength = useMotionValue(completed && !shouldReduceMotion ? 0 : 1);
  const circleOpacity = useMotionValue(completed && !shouldReduceMotion ? 0.4 : 1);
  const tickLength = useMotionValue(completed && !shouldReduceMotion ? 0 : 1);
  const tickOpacity = useMotionValue(completed && !shouldReduceMotion ? 0 : 1);

  useEffect(() => {
    const circlePreset = getCheckmarkCircleMotionProps(
      completed,
      shouldReduceMotion,
      resolvedDelay,
    );
    const pathPreset = getCheckmarkPathMotionProps(
      completed,
      shouldReduceMotion,
      resolvedDelay,
    );

    if (shouldReduceMotion || !completed) {
      circleLength.set(1);
      circleOpacity.set(1);
      tickLength.set(1);
      tickOpacity.set(1);
      return;
    }

    circleLength.set(0);
    circleOpacity.set(0.4);
    tickLength.set(0);
    tickOpacity.set(0);

    const cLen = animate(circleLength, 1, circlePreset.transition);
    const cOp = animate(circleOpacity, 1, circlePreset.transition);
    const tLen = animate(tickLength, 1, pathPreset.transition);
    const tOp = animate(tickOpacity, 1, pathPreset.transition);

    return () => {
      cLen.stop();
      cOp.stop();
      tLen.stop();
      tOp.stop();
    };
  }, [completed, shouldReduceMotion, resolvedDelay, circleLength, circleOpacity, tickLength, tickOpacity]);

  return (
    <motion.span
      aria-hidden="true"
      data-animated-checkmark={completed ? 'completed' : 'idle'}
      initial={containerMotion.initial}
      animate={containerMotion.animate}
      exit={containerMotion.exit}
      transition={containerMotion.transition}
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
    >
      {pulseMotion ? (
        <motion.span
          initial={pulseMotion.initial}
          animate={pulseMotion.animate}
          transition={pulseMotion.transition}
          className={`pointer-events-none absolute inset-0 rounded-full border ${pulseClassName}`}
        />
      ) : null}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-full w-full"
      >
        <motion.circle
          cx="12"
          cy="12"
          r="9.5"
          style={{ pathLength: circleLength, opacity: circleOpacity }}
        />
        <motion.path
          d="m8.2 12.2 2.6 2.6 5.2-5.4"
          style={{ pathLength: tickLength, opacity: tickOpacity }}
        />
      </svg>
    </motion.span>
  );
}
