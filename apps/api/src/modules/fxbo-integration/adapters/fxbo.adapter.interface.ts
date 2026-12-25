import type {
  AccountTierCode,
  FxboAccountStatus,
  FxboAccountType,
  KycStatus,
  TradingAccountSubtype,
} from '@prisma/client';

export type FxboSyncableTierCode = Exclude<AccountTierCode, 'GUEST'>;

export interface FxboAccountOpeningInput {
  academyUserId: string;
  email: string;
  fullName: string;
  accountType: Extract<FxboAccountType, 'DEMO' | 'LIVE'>;
  tradingAccountType?: TradingAccountSubtype;
  preferredLocale: 'ar' | 'en';
  preferredPlatform?: string;
  ibPartnerRef?: string;
}

export interface FxboAccountOpeningResult {
  externalRequestId: string;
  fxboClientId?: string;
  redirectUrl: string;
  accountType: Extract<FxboAccountType, 'DEMO' | 'LIVE'>;
  tradingAccountType: TradingAccountSubtype;
  status: Extract<FxboAccountStatus, 'PENDING' | 'ACTIVE'>;
  expiresAtIso: string;
  adapterMode: 'MOCK' | 'HTTP';
}

export interface FxboAccountUpgradeInput {
  academyUserId: string;
  fxboClientId: string;
  targetTradingAccountType: TradingAccountSubtype;
  preferredLocale: 'ar' | 'en';
  preferredPlatform?: string;
}

export interface FxboAccountUpgradeResult {
  externalRequestId: string;
  fxboClientId: string;
  targetTradingAccountType: TradingAccountSubtype;
  status: FxboAccountStatus;
  redirectUrl: string;
  adapterMode: 'MOCK' | 'HTTP';
}

export interface FxboSsoStartInput {
  state: string;
  nonce: string;
  redirectUri: string;
  preferredLocale: 'ar' | 'en';
}

export interface FxboSsoStartResult {
  authorizationUrl: string;
  expiresAtIso: string;
  adapterMode: 'MOCK' | 'HTTP';
}

export interface FxboSsoVerifyInput {
  code: string;
  state: string;
  nonce: string;
  redirectUri: string;
}

/**
 * STRICT ALLOWLIST: Only non-sensitive client profile, trading account subtype, KYC status ref,
 * and tier fields permitted in Academy DB.
 * Trading passwords, bank account numbers, payment cards, and raw KYC identity documents are
 * strictly excluded at the adapter boundary.
 */
export interface FxboClientProfileSnapshot {
  fxboClientId: string;
  fullName: string;
  email: string;
  countryCode: string | null;
  accountType: FxboAccountType;
  tradingAccountType: TradingAccountSubtype;
  accountStatus: FxboAccountStatus;
  tierCode: FxboSyncableTierCode;
  kycStatus: KycStatus;
  externalKycRef: string | null;
  ibPartnerRef: string | null;
  emailVerified: boolean;
  updatedAtIso: string;
}

export interface FxboSsoVerifyResult {
  verified: boolean;
  nonceEcho: string;
  profile: FxboClientProfileSnapshot;
}

export interface FxboHealthCheckResult {
  healthy: boolean;
  adapterMode: 'MOCK' | 'HTTP';
  configured: boolean;
  latencyMs: number;
  checkedAtIso: string;
  errorCode?: string;
}

export interface FxBackOfficeAdapter {
  readonly mode: 'MOCK' | 'HTTP';

  initiateAccountOpening(input: FxboAccountOpeningInput): Promise<FxboAccountOpeningResult>;

  initiateSso(input: FxboSsoStartInput): Promise<FxboSsoStartResult>;

  verifySsoCallback(input: FxboSsoVerifyInput): Promise<FxboSsoVerifyResult>;

  getClientTierStatus(fxboClientId: string): Promise<{
    fxboClientId: string;
    accountType: FxboAccountType;
    tradingAccountType: TradingAccountSubtype;
    accountStatus: FxboAccountStatus;
    tierCode: FxboSyncableTierCode;
    kycStatus: KycStatus;
    updatedAtIso: string;
  }>;

  syncClientProfile(fxboClientId: string): Promise<FxboClientProfileSnapshot>;

  healthCheck(): Promise<FxboHealthCheckResult>;
}

export const FXBO_ADAPTER = Symbol('FXBO_ADAPTER');

export const FORBIDDEN_FXBO_FIELDS = new Set([
  'password',
  'tradingpassword',
  'mt4password',
  'mt5password',
  'investorpassword',
  'iban',
  'swift',
  'bankaccount',
  'bankaccountnumber',
  'cardnumber',
  'cvv',
  'passport',
  'passportnumber',
  'nationalid',
  'kycdocument',
  'kycdocuments',
  'kycblob',
  'idfront',
  'idback',
  'proofofaddress',
  'selfie',
  'apikey',
  'webhooksecret',
  'clientsecret',
  'secret',
  'accesstoken',
  'refreshtoken',
]);

/**
 * Maps explicit FXBackOffice trading account subtype + status to Academy account tier.
 */
export function resolveTierFromTradingSubtype(
  accountType: FxboAccountType,
  tradingAccountType: TradingAccountSubtype,
  accountStatus: FxboAccountStatus,
): FxboSyncableTierCode {
  if (accountStatus !== 'ACTIVE') {
    return 'ACADEMY_FREE';
  }
  if (accountType === 'VIP' || tradingAccountType === 'PAMM') {
    return 'VIP_CLIENT';
  }
  if (
    accountType === 'LIVE' ||
    tradingAccountType === 'STP' ||
    tradingAccountType === 'ECN' ||
    tradingAccountType === 'SWAP_FREE'
  ) {
    return 'LIVE_CLIENT';
  }
  if (accountType === 'DEMO' || tradingAccountType === 'DEMO') {
    return 'DEMO_TRADER';
  }
  return 'ACADEMY_FREE';
}

/**
 * Recursively strips any sensitive trading, banking, KYC document, or secret keys before storing
 * webhook payloads or diagnostic metadata in PostgreSQL.
 */
export function sanitizeFxboPayload(input: unknown, depth = 0): unknown {
  if (depth > 6 || input === null || input === undefined) {
    return input ?? null;
  }
  if (typeof input === 'string') {
    return input.length > 512 ? `${input.slice(0, 512)}…` : input;
  }
  if (typeof input === 'number' || typeof input === 'boolean') {
    return input;
  }
  if (Array.isArray(input)) {
    return input.slice(0, 50).map((item) => sanitizeFxboPayload(item, depth + 1));
  }
  if (typeof input === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (FORBIDDEN_FXBO_FIELDS.has(normalizedKey)) {
        clean[key] = '[REDACTED]';
      } else if (normalizedKey === 'email' && typeof value === 'string') {
        const [local, domain] = value.split('@');
        clean[key] = local && domain ? `${local.slice(0, 1)}***@${domain}` : '[REDACTED]';
      } else {
        clean[key] = sanitizeFxboPayload(value, depth + 1);
      }
    }
    return clean;
  }
  return '[UNSUPPORTED]';
}
