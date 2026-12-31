'use client';

import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export const CERT_BADGE_SPRING = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 24,
  mass: 0.7,
};

export interface CertificateBadgeRevealProps {
  children: ReactNode;
  index?: number;
  className?: string;
  sheen?: boolean;
  hoverScale?: number;
}

export function CertificateBadgeReveal({
  children,
  index = 0,
  className = '',
  sheen = false,
  hoverScale = 1.03,
}: CertificateBadgeRevealProps) {
  const shouldReduceMotion = Boolean(useReducedMotion());
  const delay = Math.min(index * 0.055, 0.35);

  if (shouldReduceMotion) {
    return <span className={`inline-flex ${className}`}>{children}</span>;
  }

  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.82, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ ...CERT_BADGE_SPRING, delay }}
      whileHover={{ scale: hoverScale }}
      whileTap={{ scale: 0.97 }}
      className={`relative inline-flex overflow-hidden will-change-transform ${className}`}
    >
      {children}
      {sheen ? (
        <motion.span
          aria-hidden="true"
          initial={{ x: '-120%', opacity: 0 }}
          animate={{ x: '220%', opacity: [0, 0.55, 0] }}
          transition={{ duration: 0.85, delay: delay + 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-gold-cta/35 to-transparent"
        />
      ) : null}
    </motion.span>
  );
}
