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

export interface HttpFxboRestAdapterConfig {
  baseUrl: string;
  apiKey: string;
  timeoutMs: number;
  maxRetries: number;
  endpoints: {
    clientStatusPath: string;
    clientSyncPath: string;
    healthPath: string;
    kycStatusPath?: string;
  };
}

/**
 * Production HTTP adapter for FXBackOffice Admin/Server REST API.
 * Enforces HTTPS-only base URL, AbortController timeouts, bounded retries,
 * strict non-sensitive field allowlists, and zero guessed endpoints.
 */
@Injectable()
export class HttpFxboRestAdapter implements FxboRestAdapter {
  readonly mode = 'HTTP' as const;

  constructor(private readonly cfg: HttpFxboRestAdapterConfig) {
    if (cfg.baseUrl && !cfg.baseUrl.startsWith('https://')) {
      throw new Error('FXBO_BASE_URL must use HTTPS in HttpFxboRestAdapter.');
    }
  }

  private assertEndpointConfigured(pathValue: string | undefined, envVarName: string): string {
    if (!this.cfg.baseUrl) {
      throw new Error('FXBO_BASE_URL is not configured.');
    }
    if (!pathValue || !pathValue.startsWith('/')) {
      throw new Error(`FXBO REST endpoint path "${envVarName}" is not configured.`);
    }
    return `${this.cfg.baseUrl.replace(/\/+$/, '')}${pathValue}`;
  }

  private buildHeaders(requestId: string): Record<string, string> {
    if (!this.cfg.apiKey) {
      throw new Error('FXBO_API_KEY is not configured.');
    }
    return {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Request-Id': requestId,
      Authorization: `Bearer ${this.cfg.apiKey}`,
    };
  }

  private async requestWithRetry<T>(url: string): Promise<T> {
    const maxAttempts = Math.max(1, this.cfg.maxRetries + 1);
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
      try {
        const response = await fetch(url, {
          method: 'GET',
          headers: this.buildHeaders(randomUUID()),
          signal: controller.signal,
          redirect: 'error',
        });
        clearTimeout(timeoutHandle);

        if (response.ok) {
          return (await response.json()) as T;
        }

        const isRetriable = response.status === 429 || response.status >= 500;
        if (!isRetriable || attempt === maxAttempts) {
          throw new Error(`FXBO_REST_HTTP_${response.status}`);
        }
        lastError = new Error(`FXBO_REST_HTTP_${response.status}`);
      } catch (err) {
        clearTimeout(timeoutHandle);
        const error = err instanceof Error ? err : new Error('FXBO_REST_NETWORK_ERROR');
        if (
          error.message.startsWith('FXBO_REST_HTTP_4') &&
          !error.message.startsWith('FXBO_REST_HTTP_429')
        ) {
          throw error;
        }
        lastError = error.name === 'AbortError' ? new Error('FXBO_REST_TIMEOUT') : error;
        if (attempt === maxAttempts) {
          throw lastError;
        }
      }

      const baseDelayMs = Math.min(2000, 150 * 2 ** (attempt - 1));
      const jitterMs = Math.floor(Math.random() * 100);
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs + jitterMs));
    }

    throw lastError ?? new Error('FXBO_REST_REQUEST_FAILED');
  }

  private mapAccountType(raw: unknown): FxboAccountType {
    const val = String(raw ?? 'NONE').toUpperCase();
    if (val === 'VIP') return FxboAccountType.VIP;
    if (val === 'LIVE') return FxboAccountType.LIVE;
    if (val === 'DEMO') return FxboAccountType.DEMO;
    return FxboAccountType.NONE;
  }

  private mapTradingAccountSubtype(
    raw: unknown,
    accountType: FxboAccountType,
  ): TradingAccountSubtype {
    const val = String(raw ?? '').toUpperCase().replace(/[^A-Z_]/g, '');
    if (val === 'STP') return TradingAccountSubtype.STP;
    if (val === 'ECN') return TradingAccountSubtype.ECN;
    if (val === 'PAMM') return TradingAccountSubtype.PAMM;
    if (val === 'SWAPFREE' || val === 'SWAP_FREE' || val === 'ISLAMIC') {
      return TradingAccountSubtype.SWAP_FREE;
    }
    if (val === 'DEMO') return TradingAccountSubtype.DEMO;
    if (accountType === FxboAccountType.VIP) return TradingAccountSubtype.ECN;
    if (accountType === FxboAccountType.LIVE) return TradingAccountSubtype.STP;
    return TradingAccountSubtype.DEMO;
  }

  private mapAccountStatus(raw: unknown): FxboAccountStatus {
    const val = String(raw ?? 'PENDING').toUpperCase();
    if (val === 'ACTIVE') return FxboAccountStatus.ACTIVE;
    if (val === 'RESTRICTED') return FxboAccountStatus.RESTRICTED;
    if (val === 'SUSPENDED') return FxboAccountStatus.SUSPENDED;
    if (val === 'CLOSED') return FxboAccountStatus.CLOSED;
    if (val === 'UNLINKED') return FxboAccountStatus.UNLINKED;
    return FxboAccountStatus.PENDING;
  }

  private mapKycStatus(raw: unknown): KycStatus {
    const val = String(raw ?? 'NOT_STARTED').toUpperCase();
    if (val === 'VERIFIED' || val === 'APPROVED') return KycStatus.VERIFIED;
    if (val === 'PENDING' || val === 'IN_REVIEW') return KycStatus.PENDING;
    if (val === 'REJECTED' || val === 'DECLINED') return KycStatus.REJECTED;
    if (val === 'EXPIRED') return KycStatus.EXPIRED;
    return KycStatus.NOT_STARTED;
  }

  async getClientTierStatus(fxboClientId: string): Promise<FxboRestClientStatusResult> {
    const pathTemplate = this.cfg.endpoints.clientStatusPath.replace(
      ':fxboClientId',
      encodeURIComponent(fxboClientId),
    );
    const url = this.assertEndpointConfigured(pathTemplate, 'FXBO_PATH_CLIENT_STATUS');
    const raw = await this.requestWithRetry<Record<string, unknown>>(url);
    const accountType = this.mapAccountType(raw.accountType);
    const tradingAccountType = this.mapTradingAccountSubtype(
      raw.tradingAccountType ?? raw.accountSubtype,
      accountType,
    );
    const accountStatus = this.mapAccountStatus(raw.accountStatus ?? raw.status);
    const kycStatus = this.mapKycStatus(raw.kycStatus);
    return {
      fxboClientId: String(raw.clientId ?? fxboClientId),
      accountType,
      tradingAccountType,
      accountStatus,
      tierCode: resolveTierFromTradingSubtype(accountType, tradingAccountType, accountStatus),
      kycStatus,
      updatedAtIso: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    };
  }

  async syncClientProfile(fxboClientId: string): Promise<FxboClientProfileSnapshot> {
    const pathTemplate = this.cfg.endpoints.clientSyncPath.replace(
      ':fxboClientId',
      encodeURIComponent(fxboClientId),
    );
    const url = this.assertEndpointConfigured(pathTemplate, 'FXBO_PATH_CLIENT_SYNC');
    const raw = await this.requestWithRetry<Record<string, unknown>>(url);

    const resolvedClientId = String(raw.clientId ?? raw.id ?? '').trim();
    const email = String(raw.email ?? '').trim().toLowerCase();
    const fullName = String(raw.fullName ?? raw.name ?? '').trim();
    if (!resolvedClientId || !email || !fullName) {
      throw new Error('FXBO_REST_INVALID_PROFILE_CONTRACT');
    }

    const accountType = this.mapAccountType(raw.accountType);
    const tradingAccountType = this.mapTradingAccountSubtype(
      raw.tradingAccountType ?? raw.accountSubtype,
      accountType,
    );
    const accountStatus = this.mapAccountStatus(raw.accountStatus ?? raw.status);
    const kycStatus = this.mapKycStatus(raw.kycStatus);
    const countryRaw = typeof raw.countryCode === 'string' ? raw.countryCode.trim().toUpperCase() : '';

    return {
      fxboClientId: resolvedClientId,
      fullName,
      email,
      countryCode: /^[A-Z]{2}$/.test(countryRaw) ? countryRaw : null,
      accountType,
      tradingAccountType,
      accountStatus,
      tierCode: resolveTierFromTradingSubtype(accountType, tradingAccountType, accountStatus),
      kycStatus,
      externalKycRef: typeof raw.externalKycRef === 'string' ? raw.externalKycRef.slice(0, 128) : null,
      ibPartnerRef: typeof raw.ibPartnerRef === 'string' ? raw.ibPartnerRef.slice(0, 64) : null,
      emailVerified: Boolean(raw.emailVerified),
      updatedAtIso: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    };
  }

  async fetchKycStatus(fxboClientId: string): Promise<FxboKycSnapshot> {
    const template = this.cfg.endpoints.kycStatusPath || this.cfg.endpoints.clientSyncPath;
    const pathTemplate = template.replace(':fxboClientId', encodeURIComponent(fxboClientId));
    const url = this.assertEndpointConfigured(pathTemplate, 'FXBO_PATH_CLIENT_SYNC');
    const raw = await this.requestWithRetry<Record<string, unknown>>(url);
    const kycStatus = this.mapKycStatus(raw.kycStatus);
    return {
      fxboClientId: String(raw.clientId ?? fxboClientId),
      kycStatus,
      externalKycRef: typeof raw.externalKycRef === 'string' ? raw.externalKycRef.slice(0, 128) : null,
      sanitizedRejectReason:
        typeof raw.kycRejectReason === 'string' ? raw.kycRejectReason.slice(0, 240) : null,
      verifiedAtIso: typeof raw.kycVerifiedAt === 'string' ? raw.kycVerifiedAt : null,
      expiresAtIso: typeof raw.kycExpiresAt === 'string' ? raw.kycExpiresAt : null,
      syncedAtIso: new Date().toISOString(),
    };
  }

  async healthCheck(): Promise<FxboHealthCheckResult> {
    const started = Date.now();
    const configured = Boolean(this.cfg.baseUrl && this.cfg.apiKey && this.cfg.endpoints.healthPath);
    if (!configured) {
      return {
        healthy: false,
        adapterMode: this.mode,
        configured: false,
        latencyMs: Date.now() - started,
        checkedAtIso: new Date().toISOString(),
        errorCode: 'REST_NOT_CONFIGURED',
      };
    }

    try {
      const url = this.assertEndpointConfigured(this.cfg.endpoints.healthPath, 'FXBO_PATH_HEALTH');
      await this.requestWithRetry(url);
      return {
        healthy: true,
        adapterMode: this.mode,
        configured: true,
        latencyMs: Date.now() - started,
        checkedAtIso: new Date().toISOString(),
      };
    } catch (err) {
      return {
        healthy: false,
        adapterMode: this.mode,
        configured: true,
        latencyMs: Date.now() - started,
        checkedAtIso: new Date().toISOString(),
        errorCode: err instanceof Error ? err.message.slice(0, 64) : 'REST_HEALTH_FAILED',
      };
    }
  }
}
