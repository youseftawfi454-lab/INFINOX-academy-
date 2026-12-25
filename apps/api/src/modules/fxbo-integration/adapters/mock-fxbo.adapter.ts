import { Injectable } from '@nestjs/common';
import {
  FxboAccountStatus,
  FxboAccountType,
  KycStatus,
  TradingAccountSubtype,
} from '@prisma/client';
import { createHmac, randomUUID } from 'node:crypto';
import {
  resolveTierFromTradingSubtype,
  type FxBackOfficeAdapter,
  type FxboAccountOpeningInput,
  type FxboAccountOpeningResult,
  type FxboClientProfileSnapshot,
  type FxboHealthCheckResult,
  type FxboSsoStartInput,
  type FxboSsoStartResult,
  type FxboSsoVerifyInput,
  type FxboSsoVerifyResult,
  type FxboSyncableTierCode,
} from './fxbo.adapter.interface';

export interface SignedMockWebhookEnvelope {
  rawBody: string;
  headers: {
    'x-fxbo-event-id': string;
    'x-fxbo-timestamp': string;
    'x-fxbo-signature': string;
    'content-type': string;
  };
}

/**
 * Full-featured development & automated-testing adapter for FXBackOffice.
 * Strictly forbidden in NODE_ENV=production via env.schema.ts Fail-Fast policy.
 */
@Injectable()
export class MockFxBackOfficeAdapter implements FxBackOfficeAdapter {
  readonly mode = 'MOCK' as const;
  private readonly clients = new Map<string, FxboClientProfileSnapshot>();
  private readonly authCodes = new Map<string, { fxboClientId: string; nonce: string; expiresAt: number }>();
  private simulateOutage = false;

  constructor(private readonly webhookSecret: string) {
    this.clients.set('FXBO-MOCK-DEMO-1001', {
      fxboClientId: 'FXBO-MOCK-DEMO-1001',
      fullName: 'Tariq Sandbox Trader',
      email: 'tariq.sandbox@infinox-local.test',
      countryCode: 'AE',
      accountType: FxboAccountType.DEMO,
      tradingAccountType: TradingAccountSubtype.DEMO,
      accountStatus: FxboAccountStatus.ACTIVE,
      tierCode: 'DEMO_TRADER',
      kycStatus: KycStatus.VERIFIED,
      externalKycRef: 'KYC-MOCK-1001',
      ibPartnerRef: null,
      emailVerified: true,
      updatedAtIso: new Date().toISOString(),
    });
    this.clients.set('FXBO-MOCK-LIVE-2001', {
      fxboClientId: 'FXBO-MOCK-LIVE-2001',
      fullName: 'Layla Sandbox Live',
      email: 'layla.sandbox@infinox-local.test',
      countryCode: 'SA',
      accountType: FxboAccountType.LIVE,
      tradingAccountType: TradingAccountSubtype.STP,
      accountStatus: FxboAccountStatus.ACTIVE,
      tierCode: 'LIVE_CLIENT',
      kycStatus: KycStatus.VERIFIED,
      externalKycRef: 'KYC-MOCK-2001',
      ibPartnerRef: 'IB-GCC-01',
      emailVerified: true,
      updatedAtIso: new Date().toISOString(),
    });
    this.clients.set('FXBO-MOCK-ECN-3001', {
      fxboClientId: 'FXBO-MOCK-ECN-3001',
      fullName: 'Khalid VIP ECN',
      email: 'khalid.vip@infinox-local.test',
      countryCode: 'AE',
      accountType: FxboAccountType.VIP,
      tradingAccountType: TradingAccountSubtype.ECN,
      accountStatus: FxboAccountStatus.ACTIVE,
      tierCode: 'VIP_CLIENT',
      kycStatus: KycStatus.VERIFIED,
      externalKycRef: 'KYC-MOCK-3001',
      ibPartnerRef: 'IB-VIP-01',
      emailVerified: true,
      updatedAtIso: new Date().toISOString(),
    });
  }

  setSimulatedOutage(enabled: boolean): void {
    this.simulateOutage = enabled;
  }

  upsertMockClient(profile: FxboClientProfileSnapshot): void {
    this.clients.set(profile.fxboClientId, profile);
  }

  registerMockSsoCode(code: string, fxboClientId: string, nonce: string, ttlSeconds = 180): void {
    this.authCodes.set(code, {
      fxboClientId,
      nonce,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  private assertAvailable(): void {
    if (this.simulateOutage) {
      throw new Error('FXBO_MOCK_SIMULATED_OUTAGE');
    }
  }

  async initiateAccountOpening(input: FxboAccountOpeningInput): Promise<FxboAccountOpeningResult> {
    this.assertAvailable();
    const tradingAccountType =
      input.tradingAccountType ??
      (input.accountType === FxboAccountType.LIVE
        ? TradingAccountSubtype.STP
        : TradingAccountSubtype.DEMO);
    const fxboClientId = `FXBO-MOCK-${input.accountType}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const externalRequestId = `REQ-${randomUUID().slice(0, 12).toUpperCase()}`;
    const status =
      input.accountType === FxboAccountType.LIVE
        ? FxboAccountStatus.PENDING
        : FxboAccountStatus.ACTIVE;
    const tierCode: FxboSyncableTierCode = resolveTierFromTradingSubtype(
      input.accountType,
      tradingAccountType,
      status,
    );

    this.clients.set(fxboClientId, {
      fxboClientId,
      fullName: input.fullName,
      email: input.email.toLowerCase(),
      countryCode: null,
      accountType: input.accountType,
      tradingAccountType,
      accountStatus: status,
      tierCode,
      kycStatus: input.accountType === FxboAccountType.LIVE ? KycStatus.PENDING : KycStatus.NOT_STARTED,
      externalKycRef: null,
      ibPartnerRef: input.ibPartnerRef ?? null,
      emailVerified: true,
      updatedAtIso: new Date().toISOString(),
    });

    const expiresAtIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const redirectUrl =
      `https://fxbo-sandbox.infinox.internal/${input.preferredLocale}/open-account` +
      `?req=${encodeURIComponent(externalRequestId)}&type=${input.accountType}&subtype=${encodeURIComponent(tradingAccountType)}&clientRef=${encodeURIComponent(fxboClientId)}`;

    return {
      externalRequestId,
      fxboClientId,
      redirectUrl,
      accountType: input.accountType,
      tradingAccountType,
      status,
      expiresAtIso,
      adapterMode: this.mode,
    };
  }

  async initiateSso(input: FxboSsoStartInput): Promise<FxboSsoStartResult> {
    this.assertAvailable();
    const expiresAtIso = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const authorizationUrl =
      `https://fxbo-sandbox.infinox.internal/${input.preferredLocale}/sso/authorize` +
      `?state=${encodeURIComponent(input.state)}&nonce=${encodeURIComponent(input.nonce)}` +
      `&redirect_uri=${encodeURIComponent(input.redirectUri)}`;

    return {
      authorizationUrl,
      expiresAtIso,
      adapterMode: this.mode,
    };
  }

  async verifySsoCallback(input: FxboSsoVerifyInput): Promise<FxboSsoVerifyResult> {
    this.assertAvailable();

    const stored = this.authCodes.get(input.code);
    if (stored) {
      if (stored.expiresAt < Date.now()) {
        this.authCodes.delete(input.code);
        throw new Error('FXBO_SSO_CODE_EXPIRED');
      }
      this.authCodes.delete(input.code);
      const profile = this.clients.get(stored.fxboClientId);
      if (!profile) {
        throw new Error('FXBO_CLIENT_NOT_FOUND');
      }
      return {
        verified: true,
        nonceEcho: stored.nonce,
        profile,
      };
    }

    if (input.code.startsWith('mock:')) {
      const fxboClientId = input.code.slice(5).trim();
      const profile = this.clients.get(fxboClientId);
      if (!profile) {
        throw new Error('FXBO_CLIENT_NOT_FOUND');
      }
      return {
        verified: true,
        nonceEcho: input.nonce,
        profile,
      };
    }

    throw new Error('FXBO_SSO_CODE_INVALID');
  }

  async getClientTierStatus(fxboClientId: string) {
    this.assertAvailable();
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
    this.assertAvailable();
    const profile = this.clients.get(fxboClientId);
    if (!profile) {
      throw new Error('FXBO_CLIENT_NOT_FOUND');
    }
    return { ...profile };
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
        errorCode: 'SIMULATED_OUTAGE',
      };
    }
    return {
      healthy: true,
      adapterMode: this.mode,
      configured: true,
      latencyMs: Date.now() - start,
      checkedAtIso: new Date().toISOString(),
    };
  }

  buildSignedWebhook(params: {
    eventType:
      | 'client.registered'
      | 'client.verified'
      | 'account.demo_opened'
      | 'account.live_activated'
      | 'account.vip_upgraded'
      | 'account.status_changed'
      | 'client.profile_updated'
      | 'kyc.status_updated';
    fxboClientId: string;
    academyUserId?: string;
    eventId?: string;
    timestampEpochSeconds?: number;
    extraData?: Record<string, unknown>;
  }): SignedMockWebhookEnvelope {
    const eventId = params.eventId ?? `evt_mock_${randomUUID()}`;
    const timestamp = String(params.timestampEpochSeconds ?? Math.floor(Date.now() / 1000));
    const profile = this.clients.get(params.fxboClientId);

    const payload = {
      eventId,
      eventType: params.eventType,
      occurredAt: new Date(Number(timestamp) * 1000).toISOString(),
      data: {
        fxboClientId: params.fxboClientId,
        academyUserId: params.academyUserId ?? null,
        accountType: profile?.accountType ?? FxboAccountType.NONE,
        tradingAccountType: profile?.tradingAccountType ?? TradingAccountSubtype.DEMO,
        accountStatus: profile?.accountStatus ?? FxboAccountStatus.PENDING,
        kycStatus: profile?.kycStatus ?? KycStatus.NOT_STARTED,
        tierCode: profile?.tierCode ?? 'ACADEMY_FREE',
        ...(params.extraData ?? {}),
      },
    };

    const rawBody = JSON.stringify(payload);
    const signature = createHmac('sha256', this.webhookSecret)
      .update(`${timestamp}.${rawBody}`)
      .digest('hex');

    return {
      rawBody,
      headers: {
        'x-fxbo-event-id': eventId,
        'x-fxbo-timestamp': timestamp,
        'x-fxbo-signature': `sha256=${signature}`,
        'content-type': 'application/json',
      },
    };
  }
}
