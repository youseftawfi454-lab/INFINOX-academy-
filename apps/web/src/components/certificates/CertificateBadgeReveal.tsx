'use client';

import type { ReactNode } from 'react';
import { motion, useReducedMotion, type Variants } from 'framer-motion';

export const CERT_BADGE_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 24,
  mass: 0.7,
};

export const CERT_BADGE_STAGGER_STEP = 0.055;
export const CERT_BADGE_MAX_DELAY = 0.45;

export function getCertBadgeStaggerDelay(index: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.min(index * CERT_BADGE_STAGGER_STEP, CERT_BADGE_MAX_DELAY);
}

export const CERT_BADGE_STAGGER_VARIANTS: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.04,
    },
  },
};

export const CERT_BADGE_ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 10, scale: 0.92 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: CERT_BADGE_SPRING,
  },
};

export interface CertificateBadgeStaggerGroupProps {
  children: ReactNode;
  className?: string;
  staggerStep?: number;
  delayChildren?: number;
}

export function CertificateBadgeStaggerGroup({
  children,
  className = '',
  staggerStep = 0.06,
  delayChildren = 0.04,
}: CertificateBadgeStaggerGroupProps) {
  const shouldReduceMotion = Boolean(useReducedMotion());

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  const variants: Variants = {
    hidden: { opacity: 1 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: staggerStep,
        delayChildren,
      },
    },
  };

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={variants}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface CertificateBadgeRevealProps {
  children: ReactNode;
  index?: number;
  delay?: number;
  className?: string;
  sheen?: boolean;
  glow?: boolean;
  hoverScale?: number;
  inGroup?: boolean;
}

export function CertificateBadgeReveal({
  children,
  index = 0,
  delay,
  className = '',
  sheen = false,
  glow = false,
  hoverScale = 1.03,
  inGroup = false,
}: CertificateBadgeRevealProps) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const resolvedDelay = delay !== undefined ? Math.max(0, delay) : getCertBadgeStaggerDelay(index);

  if (shouldReduceMotion) {
    return <span className={`inline-flex ${className}`}>{children}</span>;
  }

  const glowElement = glow ? (
    <motion.span
      aria-hidden="true"
      initial={{ opacity: 0, scale: 0.92 }}
      animate={{ opacity: [0, 0.55, 0], scale: [0.92, 1.14, 1.24] }}
      transition={{ duration: 0.72, delay: resolvedDelay + 0.08, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-none absolute -inset-1 rounded-[inherit] bg-gold-cta/25 blur-sm"
    />
  ) : null;

  const sheenElement = sheen ? (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
    >
      <motion.span
        initial={{ x: '-120%', opacity: 0 }}
        animate={{ x: '220%', opacity: [0, 0.55, 0] }}
        transition={{ duration: 0.85, delay: resolvedDelay + 0.18, ease: [0.16, 1, 0.3, 1] }}
        className="absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-gold-cta/35 to-transparent"
      />
    </span>
  ) : null;

  if (inGroup) {
    return (
      <motion.span
        variants={CERT_BADGE_ITEM_VARIANTS}
        whileHover={{ scale: hoverScale }}
        whileTap={{ scale: 0.97 }}
        className={`relative inline-flex will-change-transform ${className}`}
      >
        {glowElement}
        {children}
        {sheenElement}
      </motion.span>
    );
  }

  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.84, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ ...CERT_BADGE_SPRING, delay: resolvedDelay }}
      whileHover={{ scale: hoverScale }}
      whileTap={{ scale: 0.97 }}
      className={`relative inline-flex will-change-transform ${className}`}
    >
      {glowElement}
      {children}
      {sheenElement}
    </motion.span>
  );
}
