'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { animate, useInView, useMotionValue, useReducedMotion } from 'framer-motion';
import {
  KPI_VIEWPORT_OPTIONS,
  formatKpiCountUpFrame,
  getKpiCountUpTransition,
  parseKpiCountUpValue,
  shouldStartKpiCountUp,
} from './card-motion';

export function AnimatedKpiValue({
  value,
  enabled = false,
  entranceIndex,
}: {
  value: string | number;
  enabled?: boolean;
  entranceIndex?: number;
}) {
  const valueRef = useRef<HTMLSpanElement | null>(null);
  const shouldReduceMotion = Boolean(useReducedMotion());
  const isInView = useInView(valueRef, KPI_VIEWPORT_OPTIONS);
  const parsed = useMemo(() => parseKpiCountUpValue(value), [value]);
  const motionValue = useMotionValue(0);
  const previousTargetRef = useRef<number | null>(null);
  const hasEnteredViewRef = useRef(false);

  const [displayValue, setDisplayValue] = useState<string>(() =>
    enabled && parsed.animatable ? formatKpiCountUpFrame(0, parsed) : parsed.raw,
  );

  useEffect(() => {
    if (!enabled || !parsed.animatable) {
      previousTargetRef.current = null;
      setDisplayValue(parsed.raw);
      return;
    }

    if (shouldReduceMotion) {
      previousTargetRef.current = parsed.target;
      motionValue.set(parsed.target);
      setDisplayValue(formatKpiCountUpFrame(parsed.target, parsed));
      return;
    }

    if (!shouldStartKpiCountUp({
      enabled,
      animatable: parsed.animatable,
      reducedMotion: shouldReduceMotion,
      inView: isInView,
    })) {
      const standbyValue = previousTargetRef.current ?? 0;
      motionValue.set(standbyValue);
      setDisplayValue(formatKpiCountUpFrame(standbyValue, parsed));
      return;
    }

    const isInitialEntry = !hasEnteredViewRef.current;
    hasEnteredViewRef.current = true;

    const startValue = previousTargetRef.current ?? 0;
    previousTargetRef.current = parsed.target;
    motionValue.set(startValue);
    setDisplayValue(formatKpiCountUpFrame(startValue, parsed));

    const transition = getKpiCountUpTransition(
      isInitialEntry ? entranceIndex : 0,
      false,
    );
    const controls = animate(motionValue, parsed.target, {
      duration: transition.duration,
      delay: transition.delay,
      ease: transition.ease,
      onUpdate: (latest) => {
        setDisplayValue(formatKpiCountUpFrame(latest, parsed));
      },
      onComplete: () => {
        setDisplayValue(formatKpiCountUpFrame(parsed.target, parsed));
      },
    });

    return () => {
      controls.stop();
    };
  }, [enabled, entranceIndex, isInView, motionValue, parsed, shouldReduceMotion]);

  const inViewState =
    !enabled || !parsed.animatable || shouldReduceMotion
      ? 'ready'
      : isInView
        ? 'entered'
        : 'pending';

  return (
    <span
      ref={valueRef}
      aria-label={parsed.raw}
      data-kpi-countup={enabled && parsed.animatable ? 'active' : 'static'}
      data-kpi-inview={inViewState}
      data-kpi-target={parsed.raw}
      className="inline-block tabular-nums"
    >
      {displayValue}
    </span>
  );
}
