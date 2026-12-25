'use client';

import { Moon, Sun } from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';

export function PortalThemeToggle({
  variant = 'portal',
  syncApi = false,
  portalHeader,
  className = '',
}: {
  variant?: 'portal' | 'hero';
  syncApi?: boolean;
  portalHeader?: string;
  className?: string;
}) {
  const { messages } = useLocale();
  const { isDark, toggleTheme, syncing } = useTheme();

  const ariaLabel = isDark ? messages.theme.toggleToLight : messages.theme.toggleToDark;
  const baseClass =
    variant === 'hero'
      ? 'inline-flex h-10 w-10 items-center justify-center rounded-cta border border-white/20 text-white transition-colors hover:border-gold-cta hover:text-gold-cta shrink-0'
      : 'inline-flex h-9 w-9 items-center justify-center rounded-cta border border-portal-border bg-portal-card text-portal-ink transition-colors hover:border-gold-cta hover:text-gold-cta shrink-0';

  return (
    <button
      type="button"
      onClick={() => toggleTheme({ syncApi, portalHeader })}
      aria-label={ariaLabel}
      title={ariaLabel}
      aria-pressed={!isDark}
      disabled={syncing}
      className={`${baseClass} ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-gold-cta" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-copper-core" aria-hidden="true" />
      )}
    </button>
  );
}
