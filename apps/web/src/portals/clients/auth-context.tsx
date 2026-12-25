'use client';

import { createContext, useCallback, useContext, useMemo } from 'react';
import {
  usePortalAuthController,
  type PortalAuthState,
} from '@/portals/shared/PortalAuthCore';
import type { AuthSessionResponse } from '@/lib/api/types';
import { clientHttpClient, clientsApi } from './api';
import type {
  ClientFxboSsoCallbackResponse,
  ClientRegisterPayload,
  FxboSsoInitiateResponse,
} from './types';

export interface ClientAuthContextValue extends PortalAuthState {
  register: (payload: ClientRegisterPayload) => Promise<AuthSessionResponse>;
  initiateFxboSso: (payload: { locale: 'ar' | 'en'; returnTo: string }) => Promise<FxboSsoInitiateResponse>;
  completeFxboSso: (payload: { code: string; state: string; nonce: string }) => Promise<ClientFxboSsoCallbackResponse>;
}

const ClientAuthContext = createContext<ClientAuthContextValue | null>(null);

export function ClientAuthProvider({ children }: { children: React.ReactNode }) {
  const baseAuth = usePortalAuthController('CLIENTS', clientHttpClient);

  const register = useCallback(
    async (payload: ClientRegisterPayload) => {
      const res = await clientsApi.register(payload);
      if (res.user) {
        baseAuth.setAuthenticatedUser(res.user);
      }
      return res;
    },
    [baseAuth],
  );

  const initiateFxboSso = useCallback(
    (payload: { locale: 'ar' | 'en'; returnTo: string }) =>
      clientsApi.initiateFxboSso(payload),
    [],
  );

  const completeFxboSso = useCallback(
    async (payload: { code: string; state: string; nonce: string }) => {
      const res = await clientsApi.completeFxboSso(payload);
      if (res.user) {
        baseAuth.setAuthenticatedUser(res.user);
      } else {
        await baseAuth.refreshSession();
      }
      return res;
    },
    [baseAuth],
  );

  const value = useMemo<ClientAuthContextValue>(
    () => ({
      ...baseAuth,
      register,
      initiateFxboSso,
      completeFxboSso,
    }),
    [baseAuth, register, initiateFxboSso, completeFxboSso],
  );

  return (
    <ClientAuthContext.Provider value={value}>
      {children}
    </ClientAuthContext.Provider>
  );
}

export function useClientAuth(): ClientAuthContextValue {
  const ctx = useContext(ClientAuthContext);
  if (!ctx) {
    throw new Error('useClientAuth must be used inside <ClientAuthProvider>.');
  }
  return ctx;
}
