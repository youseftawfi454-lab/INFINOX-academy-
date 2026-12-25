export type AcademyThemeMode = 'DARK' | 'LIGHT';

export const THEME_COOKIE_NAME = 'infx_theme';

export function normalizeThemeMode(value: string | null | undefined): AcademyThemeMode {
  if (!value) return 'DARK';
  return value.toUpperCase() === 'LIGHT' ? 'LIGHT' : 'DARK';
}
