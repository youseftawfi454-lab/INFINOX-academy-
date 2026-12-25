'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { API_BASE_URL } from '@/lib/api/http-client';
import {
  THEME_COOKIE_NAME,
  normalizeThemeMode,
  type AcademyThemeMode,
} from './theme-utils';

export { THEME_COOKIE_NAME, normalizeThemeMode, type AcademyThemeMode };

interface ThemeContextValue {
  theme: AcademyThemeMode;
  isDark: boolean;
  isLight: boolean;
  syncing: boolean;
  setTheme: (next: AcademyThemeMode, options?: { syncApi?: boolean; portalHeader?: string }) => void;
  toggleTheme: (options?: { syncApi?: boolean; portalHeader?: string }) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const THEME_STORAGE_KEY = 'infinox_academy_theme';

function applyThemeToDocument(mode: AcademyThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'LIGHT') {
    root.dataset.theme = 'light';
    root.classList.remove('dark');
  } else {
    root.dataset.theme = 'dark';
    root.classList.add('dark');
  }
}

function persistThemeCookie(mode: AcademyThemeMode): void {
  if (typeof document !== 'undefined') {
    const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${THEME_COOKIE_NAME}=${mode}; Path=/; Max-Age=31536000; SameSite=Lax${secureFlag}`;
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
}

export function ThemeProvider({
  children,
  initialTheme = 'DARK',
}: {
  children: React.ReactNode;
  initialTheme?: AcademyThemeMode;
}) {
  const [theme, setThemeState] = useState<AcademyThemeMode>(() => normalizeThemeMode(initialTheme));
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useCallback(
    (next: AcademyThemeMode, options?: { syncApi?: boolean; portalHeader?: string }) => {
      const normalized = normalizeThemeMode(next);
      setThemeState(normalized);
      applyThemeToDocument(normalized);
      persistThemeCookie(normalized);

      // Sync to backend strictly when an authenticated portal/user session explicitly requests it.
      // Unauthenticated public visitors persist via infx_theme cookie only (avoids 401 console errors).
      if (options?.syncApi === true) {
        setSyncing(true);
        const headers: Record<string, string> = {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'INFINOX-Academy-Web',
        };
        if (options.portalHeader) {
          headers['X-Portal-Type'] = options.portalHeader;
        }
        void fetch(`${API_BASE_URL}/users/me/theme`, {
          method: 'PATCH',
          credentials: 'include',
          headers,
          body: JSON.stringify({ preferredTheme: normalized }),
        })
          .catch(() => {
            // Silent resilience if session expired concurrently; cookie already holds choice.
          })
          .finally(() => {
            setSyncing(false);
          });
      }
    },
    [],
  );

  const toggleTheme = useCallback(
    (options?: { syncApi?: boolean; portalHeader?: string }) => {
      const next: AcademyThemeMode = theme === 'DARK' ? 'LIGHT' : 'DARK';
      setTheme(next, options);
    },
    [setTheme, theme],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: theme === 'DARK',
      isLight: theme === 'LIGHT',
      syncing,
      setTheme,
      toggleTheme,
    }),
    [theme, syncing, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider.');
  }
  return ctx;
}
