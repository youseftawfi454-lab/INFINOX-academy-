import { PortalType } from '@prisma/client';

export type PortalSlug = 'administration' | 'instructors' | 'clients';

export interface PortalAuthConfig {
  portalType: PortalType;
  slug: PortalSlug;
  accessCookieName: 'infx_admin_at' | 'infx_instructor_at' | 'infx_client_at';
  refreshCookieName: 'infx_admin_rt' | 'infx_instructor_rt' | 'infx_client_rt';
  refreshCookiePath: string;
  jwtAudience: string;
  allowedRoleCodes: readonly string[];
  allowSelfRegistration: boolean;
}

export const THEME_COOKIE_NAME = 'infx_theme';
export const LEGACY_ACCESS_TOKEN_COOKIE_NAME = 'infinox_at';
export const LEGACY_REFRESH_TOKEN_COOKIE_NAME = 'infinox_rt';

/**
 * Temporary toggle to pause mandatory 2FA / TOTP setup enforcement without
 * removing MFA endpoints, guards, or optional per-user 2FA challenges.
 * Set back to `true` to re-enable mandatory 2FA enforcement.
 */
export const MANDATORY_MFA_ENFORCEMENT_ENABLED: boolean = false;

export const PORTAL_AUTH_CONFIG: Record<PortalType, PortalAuthConfig> = {
  [PortalType.ADMINISTRATION]: {
    portalType: PortalType.ADMINISTRATION,
    slug: 'administration',
    accessCookieName: 'infx_admin_at',
    refreshCookieName: 'infx_admin_rt',
    refreshCookiePath: '/api/v1/auth/portals/administration/refresh',
    jwtAudience: 'infinox-academy-admin',
    allowedRoleCodes: ['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'SUPPORT_AGENT'],
    allowSelfRegistration: false,
  },
  [PortalType.INSTRUCTORS]: {
    portalType: PortalType.INSTRUCTORS,
    slug: 'instructors',
    accessCookieName: 'infx_instructor_at',
    refreshCookieName: 'infx_instructor_rt',
    refreshCookiePath: '/api/v1/auth/portals/instructors/refresh',
    jwtAudience: 'infinox-academy-instructor',
    allowedRoleCodes: ['INSTRUCTOR'],
    allowSelfRegistration: false,
  },
  [PortalType.CLIENTS]: {
    portalType: PortalType.CLIENTS,
    slug: 'clients',
    accessCookieName: 'infx_client_at',
    refreshCookieName: 'infx_client_rt',
    refreshCookiePath: '/api/v1/auth/portals/clients/refresh',
    jwtAudience: 'infinox-academy-client',
    allowedRoleCodes: ['STUDENT'],
    allowSelfRegistration: true,
  },
};

export const PORTAL_ORDERED_LIST: readonly PortalType[] = [
  PortalType.ADMINISTRATION,
  PortalType.INSTRUCTORS,
  PortalType.CLIENTS,
];

export const ALL_PORTAL_ACCESS_COOKIES: readonly string[] = [
  PORTAL_AUTH_CONFIG[PortalType.ADMINISTRATION].accessCookieName,
  PORTAL_AUTH_CONFIG[PortalType.INSTRUCTORS].accessCookieName,
  PORTAL_AUTH_CONFIG[PortalType.CLIENTS].accessCookieName,
  LEGACY_ACCESS_TOKEN_COOKIE_NAME,
];

export const ALL_PORTAL_REFRESH_COOKIES: readonly string[] = [
  PORTAL_AUTH_CONFIG[PortalType.ADMINISTRATION].refreshCookieName,
  PORTAL_AUTH_CONFIG[PortalType.INSTRUCTORS].refreshCookieName,
  PORTAL_AUTH_CONFIG[PortalType.CLIENTS].refreshCookieName,
  LEGACY_REFRESH_TOKEN_COOKIE_NAME,
];

export const ALL_PORTAL_COOKIE_NAMES: readonly string[] = [
  ...ALL_PORTAL_ACCESS_COOKIES,
  ...ALL_PORTAL_REFRESH_COOKIES,
];

export const ROLE_DEFAULT_PORTAL: Record<string, PortalType> = {
  SUPER_ADMIN: PortalType.ADMINISTRATION,
  ACADEMY_MANAGER: PortalType.ADMINISTRATION,
  CONTENT_EDITOR: PortalType.ADMINISTRATION,
  SUPPORT_AGENT: PortalType.ADMINISTRATION,
  INSTRUCTOR: PortalType.INSTRUCTORS,
  STUDENT: PortalType.CLIENTS,
};

export function parsePortalIdentifier(raw?: string | string[] | null): PortalType | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || typeof value !== 'string') return null;
  const parts = value
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (parts.length === 0) return null;

  let resolved: PortalType | null = null;
  for (const normalized of parts) {
    let current: PortalType | null = null;
    if (normalized === 'administration' || normalized === 'admin') {
      current = PortalType.ADMINISTRATION;
    } else if (normalized === 'instructors' || normalized === 'instructor') {
      current = PortalType.INSTRUCTORS;
    } else if (
      normalized === 'clients' ||
      normalized === 'client' ||
      normalized === 'students' ||
      normalized === 'student'
    ) {
      current = PortalType.CLIENTS;
    }
    if (!current) return null;
    if (resolved && resolved !== current) return null;
    resolved = current;
  }

  return resolved;
}

export function getPortalConfig(portal: PortalType): PortalAuthConfig {
  return PORTAL_AUTH_CONFIG[portal];
}

export function isRoleAllowedInPortal(roleCode: string, portal: PortalType): boolean {
  return PORTAL_AUTH_CONFIG[portal].allowedRoleCodes.includes(roleCode);
}

export function getDefaultPortalForRole(roleCode: string): PortalType | null {
  return ROLE_DEFAULT_PORTAL[roleCode] ?? null;
}
