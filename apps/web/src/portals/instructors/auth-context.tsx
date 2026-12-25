'use client';

import { createContext, useContext } from 'react';
import { instructorHttpClient } from './api';
import { usePortalAuthController, type PortalAuthState } from '@/portals/shared/PortalAuthCore';

const InstructorAuthContext = createContext<PortalAuthState | null>(null);

export function InstructorAuthProvider({ children }: { children: React.ReactNode }) {
  const value = usePortalAuthController('INSTRUCTORS', instructorHttpClient);
  return <InstructorAuthContext.Provider value={value}>{children}</InstructorAuthContext.Provider>;
}

export function useInstructorAuth(): PortalAuthState {
  const ctx = useContext(InstructorAuthContext);
  if (!ctx) {
    throw new Error('useInstructorAuth must be used inside InstructorAuthProvider.');
  }
  return ctx;
}
