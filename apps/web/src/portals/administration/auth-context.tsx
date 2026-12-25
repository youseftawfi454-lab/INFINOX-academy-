'use client';

import { createContext, useContext } from 'react';
import { adminHttpClient } from './api';
import { usePortalAuthController, type PortalAuthState } from '@/portals/shared/PortalAuthCore';

const AdminAuthContext = createContext<PortalAuthState | null>(null);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const value = usePortalAuthController('ADMINISTRATION', adminHttpClient);
  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth(): PortalAuthState {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used inside AdminAuthProvider.');
  }
  return ctx;
}
