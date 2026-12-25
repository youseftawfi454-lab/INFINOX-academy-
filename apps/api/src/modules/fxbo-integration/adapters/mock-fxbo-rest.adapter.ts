import { Injectable } from '@nestjs/common';
import {
  FxboAccountStatus,
  FxboAccountType,
  KycStatus,
  TradingAccountSubtype,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import {
  resolveTierFromTradingSubtype,
  type FxboClientProfileSnapshot,
  type FxboHealthCheckResult,
} from './fxbo.adapter.interface';
import type {
  FxboKycSnapshot,
  FxboRestAdapter,
  FxboRestClientStatusResult,
} from './fxbo-rest.adapter.interface';
import type { MockFxBackOfficeAdapter } from './mock-fxbo.adapter';

/**
 * Sandbox implementation of the FXBackOffice Server/Admin REST API adapter.
 * Delegates cleanly to a shared deterministic sandbox store when present.
 */
@Injectable()
export class MockFxboRestAdapter implements FxboRestAdapter {
  readonly mode = 'MOCK' as const;
  private simulateOutage = false;
  private readonly kycOverrides = new Map<string, FxboKycSnapshot>();

  constructor(private readonly sharedStore?: MockFxBackOfficeAdapter) {}

  setSimulatedOutage(enabled: boolean): void {
    this.simulateOutage = enabled;
    this.sharedStore?.setSimulatedOutage(enabled);
  }

  setMockKycStatus(snapshot: FxboKycSnapshot): void {
    this.kycOverrides.set(snapshot.fxboClientId, snapshot);
  }

  async getClientTierStatus(fxboClientId: string): Promise<FxboRestClientStatusResult> {
    if (this.simulateOutage) {
      throw new Error('FXBO_REST_SIMULATED_OUTAGE');
    }
    const profile = await this.syncClientProfile(fxboClientId);
    return {
      fxboClientId: profile.fxboClientId,
      accountType: profile.accountType,
      tradingAccountType: profile.tradingAccountType,
      accountStatus: profile.accountStatus,
      tierCode: profile.tierCode,
      kycStatus: profile.kycStatus,
      updatedAtIso: profile.updatedAtIso,
    };
  }

  async syncClientProfile(fxboClientId: string): Promise<FxboClientProfileSnapshot> {
    if (this.simulateOutage) {
      throw new Error('FXBO_REST_SIMULATED_OUTAGE');
    }
    if (this.sharedStore) {
      const profile = await this.sharedStore.syncClientProfile(fxboClientId);
      const kycOverride = this.kycOverrides.get(fxboClientId);
      return kycOverride
        ? {
            ...profile,
            kycStatus: kycOverride.kycStatus,
            externalKycRef: kycOverride.externalKycRef,
          }
        : profile;
    }

    const fallbackAccountType = fxboClientId.includes('VIP')
      ? FxboAccountType.VIP
      : fxboClientId.includes('LIVE')
        ? FxboAccountType.LIVE
        : FxboAccountType.DEMO;
    const fallbackSubtype =
      fallbackAccountType === FxboAccountType.VIP
        ? TradingAccountSubtype.ECN
        : fallbackAccountType === FxboAccountType.LIVE
          ? TradingAccountSubtype.STP
          : TradingAccountSubtype.DEMO;
    const kycOverride = this.kycOverrides.get(fxboClientId);

    return {
      fxboClientId,
      fullName: 'INFINOX Sandbox Client',
      email: `${fxboClientId.toLowerCase()}@infinox-local.test`,
      countryCode: 'AE',
      accountType: fallbackAccountType,
      tradingAccountType: fallbackSubtype,
      accountStatus: FxboAccountStatus.ACTIVE,
      tierCode: resolveTierFromTradingSubtype(
        fallbackAccountType,
        fallbackSubtype,
        FxboAccountStatus.ACTIVE,
      ),
      kycStatus: kycOverride?.kycStatus ?? KycStatus.VERIFIED,
      externalKycRef: kycOverride?.externalKycRef ?? `KYC-${randomUUID().slice(0, 8).toUpperCase()}`,
      ibPartnerRef: null,
      emailVerified: true,
      updatedAtIso: new Date().toISOString(),
    };
  }

  async fetchKycStatus(fxboClientId: string): Promise<FxboKycSnapshot> {
    if (this.simulateOutage) {
      throw new Error('FXBO_REST_SIMULATED_OUTAGE');
    }
    const existing = this.kycOverrides.get(fxboClientId);
    if (existing) {
      return existing;
    }
    const profile = await this.syncClientProfile(fxboClientId);
    const nowIso = new Date().toISOString();
    return {
      fxboClientId: profile.fxboClientId,
      kycStatus: profile.kycStatus,
      externalKycRef: profile.externalKycRef ?? `KYC-MOCK-${profile.fxboClientId.slice(-6)}`,
      sanitizedRejectReason: null,
      verifiedAtIso: profile.kycStatus === KycStatus.VERIFIED ? nowIso : null,
      expiresAtIso:
        profile.kycStatus === KycStatus.VERIFIED
          ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
          : null,
      syncedAtIso: nowIso,
    };
  }

  async healthCheck(): Promise<FxboHealthCheckResult> {
    const start = Date.now();
    if (this.simulateOutage) {
      return {
        healthy: false,
        adapterMode: this.mode,
        configured: true,
        latencyMs: Date.now() - start,
        checkedAtIso: new Date().toISOString(),
        errorCode: 'REST_SIMULATED_OUTAGE',
      };
    }
    return this.sharedStore
      ? this.sharedStore.healthCheck()
      : {
          healthy: true,
          adapterMode: this.mode,
          configured: true,
          latencyMs: Date.now() - start,
          checkedAtIso: new Date().toISOString(),
        };
  }
}
