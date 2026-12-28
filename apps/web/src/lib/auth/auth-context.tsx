'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { authApi } from '@/lib/api/services';
import { isProblemDetailsError, setSessionExpiredListener } from '@/lib/api/http-client';
import { ENFORCE_MANDATORY_MFA, type AccountTierCode, type AuthUserProfile } from '@/lib/api/types';
import { getTierRank } from '@/lib/security/safe-text';

const MANDATORY_MFA_ROLES = new Set(['SUPER_ADMIN', 'ACADEMY_MANAGER']);
const LEGACY_PROTECTED_ROUTE_PATTERN = /^\/(ar|en)\/(admin|dashboard|mfa|quizzes)(\/|$)/;

interface AuthContextValue {
  user: AuthUserProfile | null;
  loading: boolean;
  mfaSetupRequired: boolean;
  refreshUser: () => Promise<AuthUserProfile | null>;
  setAuthenticatedUser: (user: AuthUserProfile | null) => void;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  hasTierAtLeast: (requiredTier: AccountTierCode) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const shouldCheckLegacySession = Boolean(pathname && LEGACY_PROTECTED_ROUTE_PATTERN.test(pathname));
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [loading, setLoading] = useState(shouldCheckLegacySession);

  const refreshUser = useCallback(async (): Promise<AuthUserProfile | null> => {
    try {
      const profile = await authApi.me();
      setUser(profile);
      return profile;
    } catch (error) {
      if (isProblemDetailsError(error) && (error.status === 401 || error.status === 0)) {
        setUser(null);
      } else {
        setUser(null);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setSessionExpiredListener(() => {
      setUser(null);
    });
    if (shouldCheckLegacySession) {
      setLoading(true);
      void refreshUser();
    } else {
      setLoading(false);
    }
    return () => {
      setSessionExpiredListener(null);
    };
  }, [refreshUser, shouldCheckLegacySession]);

  const setAuthenticatedUser = useCallback((next: AuthUserProfile | null) => {
    setUser(next);
    setLoading(false);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await authApi.logoutAll();
    } finally {
      setUser(null);
    }
  }, []);

  const hasTierAtLeast = useCallback(
    (requiredTier: AccountTierCode) => {
      if (!user) return requiredTier === 'ACADEMY_FREE';
      if (user.roleCode === 'SUPER_ADMIN' || user.roleCode === 'ACADEMY_MANAGER') return true;
      return getTierRank(user.accountTierCode) >= getTierRank(requiredTier);
    },
    [user],
  );

  const mfaSetupRequired = Boolean(
    ENFORCE_MANDATORY_MFA && user && MANDATORY_MFA_ROLES.has(user.roleCode) && !user.mfaEnabled,
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      mfaSetupRequired,
      refreshUser,
      setAuthenticatedUser,
      logout,
      logoutAll,
      hasTierAtLeast,
    }),
    [user, loading, mfaSetupRequired, refreshUser, setAuthenticatedUser, logout, logoutAll, hasTierAtLeast],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}

export function useRequireAuth(options: {
  locale: 'ar' | 'en';
  requireMfaForStaff?: boolean;
  redirectTo?: string;
}) {
  const auth = useAuth();
  const router = useRouter();
  const { locale, requireMfaForStaff = true, redirectTo } = options;

  useEffect(() => {
    if (auth.loading) return;
    if (!auth.user) {
      const target = redirectTo || `/${locale}/login`;
      router.replace(target);
      return;
    }
    if (ENFORCE_MANDATORY_MFA && requireMfaForStaff && auth.mfaSetupRequired) {
      router.replace(`/${locale}/mfa?setup=required`);
    }
  }, [auth.loading, auth.user, auth.mfaSetupRequired, locale, redirectTo, requireMfaForStaff, router]);

  return auth;
}
