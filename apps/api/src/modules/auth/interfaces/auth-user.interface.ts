import type { AccountTierCode, PortalType, ThemeMode, UserStatus } from '@prisma/client';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  role: string;
  portalType: PortalType;
  tier: AccountTierCode;
  tierRank: number;
  mfa: boolean;
  requireMfa: boolean;
  recommendMfa: boolean;
  type: 'access';
}

export interface MfaChallengePayload {
  sub: string;
  portalType: PortalType;
  purpose: 'mfa_login_challenge';
  clientMode: 'web' | 'mobile';
}

export interface AuthenticatedUser {
  userId: string;
  academyId: string;
  sessionId: string;
  portalType: PortalType;
  roleCode: string;
  permissions: string[];
  accountTierCode: AccountTierCode;
  tierRank: number;
  status: UserStatus;
  preferredTheme: ThemeMode;
  mfaEnabled: boolean;
  mfaVerified: boolean;
  requireMfa: boolean;
  recommendMfa: boolean;
}
