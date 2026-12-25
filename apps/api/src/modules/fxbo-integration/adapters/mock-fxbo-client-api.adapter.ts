import { Injectable } from '@nestjs/common';
import { FxboAccountStatus, TradingAccountSubtype } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import type {
  FxboAccountOpeningInput,
  FxboAccountOpeningResult,
  FxboAccountUpgradeInput,
  FxboAccountUpgradeResult,
  FxboHealthCheckResult,
  FxboSsoStartInput,
  FxboSsoStartResult,
  FxboSsoVerifyInput,
  FxboSsoVerifyResult,
} from './fxbo.adapter.interface';
import type {
  FxboClientApiAdapter,
  FxboClientWidgetTokenResult,
} from './fxbo-client-api.adapter.interface';
import { MockFxBackOfficeAdapter } from './mock-fxbo.adapter';

/**
 * Sandbox implementation of the FXBackOffice Client API adapter.
 */
@Injectable()
export class MockFxboClientApiAdapter implements FxboClientApiAdapter {
  readonly mode = 'MOCK' as const;
  private simulateOutage = false;

  constructor(private readonly sharedStore: MockFxBackOfficeAdapter) {}

  setSimulatedOutage(enabled: boolean): void {
    this.simulateOutage = enabled;
    this.sharedStore.setSimulatedOutage(enabled);
  }

  initiateAccountOpening(input: FxboAccountOpeningInput): Promise<FxboAccountOpeningResult> {
    if (this.simulateOutage) {
      return Promise.reject(new Error('FXBO_CLIENT_API_SIMULATED_OUTAGE'));
    }
    return this.sharedStore.initiateAccountOpening(input);
  }

  async requestTradingAccountUpgrade(
    input: FxboAccountUpgradeInput,
  ): Promise<FxboAccountUpgradeResult> {
    if (this.simulateOutage) {
      throw new Error('FXBO_CLIENT_API_SIMULATED_OUTAGE');
    }
    const existing = await this.sharedStore.syncClientProfile(input.fxboClientId);
    const nextStatus =
      input.targetTradingAccountType === TradingAccountSubtype.DEMO
        ? FxboAccountStatus.ACTIVE
        : FxboAccountStatus.PENDING;

    this.sharedStore.upsertMockClient({
      ...existing,
      tradingAccountType: input.targetTradingAccountType,
      updatedAtIso: new Date().toISOString(),
    });

    const reqId = `UPG-${randomUUID().slice(0, 10).toUpperCase()}`;
    return {
      externalRequestId: reqId,
      fxboClientId: input.fxboClientId,
      targetTradingAccountType: input.targetTradingAccountType,
      status: nextStatus,
      redirectUrl:
        `https://fxbo-sandbox.infinox.internal/${input.preferredLocale}/upgrade` +
        `?req=${encodeURIComponent(reqId)}&subtype=${encodeURIComponent(input.targetTradingAccountType)}`,
      adapterMode: this.mode,
    };
  }

  initiateSso(input: FxboSsoStartInput): Promise<FxboSsoStartResult> {
    if (this.simulateOutage) {
      return Promise.reject(new Error('FXBO_CLIENT_API_SIMULATED_OUTAGE'));
    }
    return this.sharedStore.initiateSso(input);
  }

  verifySsoCallback(input: FxboSsoVerifyInput): Promise<FxboSsoVerifyResult> {
    if (this.simulateOutage) {
      return Promise.reject(new Error('FXBO_CLIENT_API_SIMULATED_OUTAGE'));
    }
    return this.sharedStore.verifySsoCallback(input);
  }

  async getClientWidgetToken(params: {
    academyUserId: string;
    fxboClientId: string;
    preferredLocale: 'ar' | 'en';
  }): Promise<FxboClientWidgetTokenResult> {
    if (this.simulateOutage) {
      throw new Error('FXBO_CLIENT_API_SIMULATED_OUTAGE');
    }
    const profile = await this.sharedStore.syncClientProfile(params.fxboClientId);
    const widgetToken = createHash('sha256')
      .update(`${params.academyUserId}:${params.fxboClientId}:${Date.now()}`)
      .digest('base64url');
    return {
      fxboClientId: params.fxboClientId,
      widgetToken,
      allowedActions: ['OPEN_DEMO', 'OPEN_LIVE', 'UPGRADE_ACCOUNT', 'KYC_PORTAL'],
      tradingAccountType: profile.tradingAccountType,
      expiresAtIso: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      adapterMode: this.mode,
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
        errorCode: 'CLIENT_API_SIMULATED_OUTAGE',
      };
    }
    return this.sharedStore.healthCheck();
  }
}
