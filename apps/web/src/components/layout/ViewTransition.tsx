'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import {
  getViewTransitionProps,
  normalizeRouteKey,
  shouldAnimateViewChange,
  type ViewTransitionVariant,
} from './view-transition-motion';

export function ViewTransition({
  children,
  variant = 'public',
  className = '',
}: {
  children: React.ReactNode;
  variant?: ViewTransitionVariant;
  className?: string;
}) {
  const pathname = usePathname();
  const routeKey = normalizeRouteKey(pathname);
  const shouldReduceMotion = Boolean(useReducedMotion());

  const initialPathRef = useRef<string>(routeKey);
  const hasNavigatedRef = useRef<boolean>(false);

  const shouldAnimate = shouldAnimateViewChange(
    initialPathRef.current,
    routeKey,
    hasNavigatedRef.current,
    shouldReduceMotion,
  );

  useEffect(() => {
    if (routeKey !== initialPathRef.current) {
      hasNavigatedRef.current = true;
    }
  }, [routeKey]);

  const preset = getViewTransitionProps(variant, shouldReduceMotion);

  return (
    <motion.div
      key={routeKey}
      initial={shouldAnimate ? preset.initial : false}
      animate={preset.animate}
      transition={preset.transition}
      className={className || undefined}
    >
      {children}
    </motion.div>
  );
}
