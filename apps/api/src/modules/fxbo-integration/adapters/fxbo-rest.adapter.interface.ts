import type { FxboAccountStatus, FxboAccountType, KycStatus, TradingAccountSubtype } from '@prisma/client';
import type {
  FxboClientProfileSnapshot,
  FxboHealthCheckResult,
  FxboSyncableTierCode,
} from './fxbo.adapter.interface';

export interface FxboKycSnapshot {
  fxboClientId: string;
  kycStatus: KycStatus;
  externalKycRef: string | null;
  sanitizedRejectReason: string | null;
  verifiedAtIso: string | null;
  expiresAtIso: string | null;
  syncedAtIso: string;
}

export interface FxboRestClientStatusResult {
  fxboClientId: string;
  accountType: FxboAccountType;
  tradingAccountType: TradingAccountSubtype;
  accountStatus: FxboAccountStatus;
  tierCode: FxboSyncableTierCode;
  kycStatus: KycStatus;
  updatedAtIso: string;
}

/**
 * FXBackOffice Admin/Server REST API Adapter Contract.
 * Responsible for authoritative CRM account status, KYC state synchronization,
 * trading account subtype synchronization, and system health checks.
 */
export interface FxboRestAdapter {
  readonly mode: 'MOCK' | 'HTTP';

  getClientTierStatus(fxboClientId: string): Promise<FxboRestClientStatusResult>;

  syncClientProfile(fxboClientId: string): Promise<FxboClientProfileSnapshot>;

  fetchKycStatus(fxboClientId: string): Promise<FxboKycSnapshot>;

  healthCheck(): Promise<FxboHealthCheckResult>;
}

export const FXBO_REST_ADAPTER = Symbol('FXBO_REST_ADAPTER');
