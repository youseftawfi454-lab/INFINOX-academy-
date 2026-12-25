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
  type FxBackOfficeAdapter,
  type FxboAccountOpeningInput,
  type FxboAccountOpeningResult,
  type FxboClientProfileSnapshot,
  type FxboHealthCheckResult,
  type FxboSsoStartInput,
  type FxboSsoStartResult,
  type FxboSsoVerifyInput,
  type FxboSsoVerifyResult,
} from './fxbo.adapter.interface';

export interface HttpFxboAdapterConfig {
  baseUrl: string;
  apiKey: string;
  timeoutMs: number;
  maxRetries: number;
  endpoints: {
    accountOpenPath: string;
    ssoAuthorizePath: string;
    ssoTokenExchangePath: string;
    clientStatusPath: string;
    clientSyncPath: string;
    healthPath: string;
  };
}

/**
 * Production-hardened HTTP adapter for FXBackOffice.
 * Enforces HTTPS-only base URL, AbortController timeouts, bounded exponential-backoff retries,
 * strict non-sensitive field mapping, and zero secret logging.
 */
@Injectable()
export class HttpFxBackOfficeAdapter implements FxBackOfficeAdapter {
  readonly mode = 'HTTP' as const;

  constructor(private readonly cfg: HttpFxboAdapterConfig) {
    if (cfg.baseUrl && !cfg.baseUrl.startsWith('https://')) {
      throw new Error('FXBO_BASE_URL must use HTTPS in HttpFxBackOfficeAdapter.');
    }
  }

  private assertEndpointConfigured(pathValue: string, envVarName: string): string {
    if (!this.cfg.baseUrl) {
      throw new Error('FXBO_BASE_URL is not configured.');
    }
    if (!pathValue || !pathValue.startsWith('/')) {
      throw new Error(
        `FXBO endpoint path "${envVarName}" is not configured. Refer to docs/fxbo-client-handover.md.`,
      );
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

  private async requestWithRetry<T>(
    url: string,
    options: { method: 'GET' | 'POST'; body?: unknown },
  ): Promise<T> {
    const maxAttempts = Math.max(1, this.cfg.maxRetries + 1);
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
      try {
        const response = await fetch(url, {
          method: options.method,
          headers: this.buildHeaders(randomUUID()),
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
          signal: controller.signal,
          redirect: 'error',
        });

        clearTimeout(timeoutHandle);

        if (response.ok) {
          return (await response.json()) as T;
        }

        const isRetriable = response.status === 429 || response.status >= 500;
        if (!isRetriable || attempt === maxAttempts) {
          throw new Error(`FXBO_HTTP_${response.status}`);
        }
        lastError = new Error(`FXBO_HTTP_${response.status}`);
      } catch (err) {
        clearTimeout(timeoutHandle);
        const error = err instanceof Error ? err : new Error('FXBO_NETWORK_ERROR');
        if (error.message.startsWith('FXBO_HTTP_4') && !error.message.startsWith('FXBO_HTTP_429')) {
          throw error;
        }
        lastError = error.name === 'AbortError' ? new Error('FXBO_TIMEOUT') : error;
        if (attempt === maxAttempts) {
          throw lastError;
        }
      }

      const baseDelayMs = Math.min(2000, 150 * 2 ** (attempt - 1));
      const jitterMs = Math.floor(Math.random() * 100);
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs + jitterMs));
    }

    throw lastError ?? new Error('FXBO_REQUEST_FAILED');
  }

  private mapAccountType(raw: unknown): FxboAccountType {
    const val = String(raw ?? 'NONE').toUpperCase();
    if (val === 'VIP') return FxboAccountType.VIP;
    if (val === 'LIVE') return FxboAccountType.LIVE;
    if (val === 'DEMO') return FxboAccountType.DEMO;
    return FxboAccountType.NONE;
  }

  private mapTradingAccountSubtype(raw: unknown, accountType: FxboAccountType): TradingAccountSubtype {
    const val = String(raw ?? '').toUpperCase().replace(/[^A-Z_]/g, '');
    if (val === 'STP') return TradingAccountSubtype.STP;
    if (val === 'ECN') return TradingAccountSubtype.ECN;
    if (val === 'PAMM') return TradingAccountSubtype.PAMM;
    if (val === 'SWAP_FREE' || val === 'SWAPFREE') return TradingAccountSubtype.SWAP_FREE;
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

  private mapClientProfile(raw: Record<string, unknown>): FxboClientProfileSnapshot {
    const fxboClientId = String(raw.clientId ?? raw.id ?? '').trim();
    const email = String(raw.email ?? '').trim().toLowerCase();
    const fullName = String(raw.fullName ?? raw.name ?? '').trim();
    if (!fxboClientId || !email || !fullName) {
      throw new Error('FXBO_INVALID_PROFILE_CONTRACT');
    }
    const accountType = this.mapAccountType(raw.accountType);
    const tradingAccountType = this.mapTradingAccountSubtype(
      raw.tradingAccountType ?? raw.accountSubtype,
      accountType,
    );
    const accountStatus = this.mapAccountStatus(raw.accountStatus ?? raw.status);
    const countryRaw = typeof raw.countryCode === 'string' ? raw.countryCode.trim().toUpperCase() : '';

    return {
      fxboClientId,
      fullName,
      email,
      countryCode: /^[A-Z]{2}$/.test(countryRaw) ? countryRaw : null,
      accountType,
      tradingAccountType,
      accountStatus,
      tierCode: resolveTierFromTradingSubtype(accountType, tradingAccountType, accountStatus),
      kycStatus: this.mapKycStatus(raw.kycStatus),
      externalKycRef: typeof raw.externalKycRef === 'string' ? raw.externalKycRef.slice(0, 128) : null,
      ibPartnerRef: typeof raw.ibPartnerRef === 'string' ? raw.ibPartnerRef.slice(0, 64) : null,
      emailVerified: Boolean(raw.emailVerified),
      updatedAtIso:
        typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    };
  }

  async initiateAccountOpening(input: FxboAccountOpeningInput): Promise<FxboAccountOpeningResult> {
    const url = this.assertEndpointConfigured(
      this.cfg.endpoints.accountOpenPath,
      'FXBO_PATH_ACCOUNT_OPEN',
    );
    const defaultSubtype =
      input.tradingAccountType ??
      (input.accountType === FxboAccountType.LIVE
        ? TradingAccountSubtype.STP
        : TradingAccountSubtype.DEMO);

    const payload = await this.requestWithRetry<Record<string, unknown>>(url, {
      method: 'POST',
      body: {
        externalUserRef: input.academyUserId,
        email: input.email,
        fullName: input.fullName,
        accountType: input.accountType,
        tradingAccountType: defaultSubtype,
        locale: input.preferredLocale,
        preferredPlatform: input.preferredPlatform ?? 'MT5',
        ibPartnerRef: input.ibPartnerRef ?? null,
      },
    });

    const redirectUrl = String(payload.redirectUrl ?? '');
    if (!redirectUrl.startsWith('https://')) {
      throw new Error('FXBO_UNSAFE_REDIRECT_URL');
    }

    return {
      externalRequestId: String(payload.requestId ?? ''),
      fxboClientId: typeof payload.clientId === 'string' ? payload.clientId : undefined,
      redirectUrl,
      accountType: input.accountType,
      tradingAccountType: this.mapTradingAccountSubtype(payload.tradingAccountType, input.accountType),
      status:
        this.mapAccountStatus(payload.status) === FxboAccountStatus.ACTIVE
          ? FxboAccountStatus.ACTIVE
          : FxboAccountStatus.PENDING,
      expiresAtIso:
        typeof payload.expiresAt === 'string'
          ? payload.expiresAt
          : new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      adapterMode: this.mode,
    };
  }

  async initiateSso(input: FxboSsoStartInput): Promise<FxboSsoStartResult> {
    const baseAuthorizeUrl = this.assertEndpointConfigured(
      this.cfg.endpoints.ssoAuthorizePath,
      'FXBO_PATH_SSO_AUTHORIZE',
    );
    const authorizeUrl = new URL(baseAuthorizeUrl);
    authorizeUrl.searchParams.set('state', input.state);
    authorizeUrl.searchParams.set('nonce', input.nonce);
    authorizeUrl.searchParams.set('redirect_uri', input.redirectUri);
    authorizeUrl.searchParams.set('locale', input.preferredLocale);

    return {
      authorizationUrl: authorizeUrl.toString(),
      expiresAtIso: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      adapterMode: this.mode,
    };
  }

  async verifySsoCallback(input: FxboSsoVerifyInput): Promise<FxboSsoVerifyResult> {
    const url = this.assertEndpointConfigured(
      this.cfg.endpoints.ssoTokenExchangePath,
      'FXBO_PATH_SSO_TOKEN_EXCHANGE',
    );
    const response = await this.requestWithRetry<Record<string, unknown>>(url, {
      method: 'POST',
      body: {
        code: input.code,
        state: input.state,
        nonce: input.nonce,
        redirectUri: input.redirectUri,
      },
    });

    const profileRaw = (response.profile ?? response) as Record<string, unknown>;
    return {
      verified: Boolean(response.verified ?? true),
      nonceEcho: String(response.nonce ?? ''),
      profile: this.mapClientProfile(profileRaw),
    };
  }

  async getClientTierStatus(fxboClientId: string) {
    const pathTemplate = this.cfg.endpoints.clientStatusPath.replace(
      ':fxboClientId',
      encodeURIComponent(fxboClientId),
    );
    const url = this.assertEndpointConfigured(pathTemplate, 'FXBO_PATH_CLIENT_STATUS');
    const raw = await this.requestWithRetry<Record<string, unknown>>(url, { method: 'GET' });
    const accountType = this.mapAccountType(raw.accountType);
    const tradingAccountType = this.mapTradingAccountSubtype(
      raw.tradingAccountType ?? raw.accountSubtype,
      accountType,
    );
    const accountStatus = this.mapAccountStatus(raw.accountStatus ?? raw.status);
    return {
      fxboClientId: String(raw.clientId ?? fxboClientId),
      accountType,
      tradingAccountType,
      accountStatus,
      tierCode: resolveTierFromTradingSubtype(accountType, tradingAccountType, accountStatus),
      kycStatus: this.mapKycStatus(raw.kycStatus),
      updatedAtIso:
        typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    };
  }

  async syncClientProfile(fxboClientId: string): Promise<FxboClientProfileSnapshot> {
    const pathTemplate = this.cfg.endpoints.clientSyncPath.replace(
      ':fxboClientId',
      encodeURIComponent(fxboClientId),
    );
    const url = this.assertEndpointConfigured(pathTemplate, 'FXBO_PATH_CLIENT_SYNC');
    const raw = await this.requestWithRetry<Record<string, unknown>>(url, { method: 'GET' });
    return this.mapClientProfile(raw);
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
        errorCode: 'NOT_FULLY_CONFIGURED',
      };
    }

    try {
      const url = this.assertEndpointConfigured(this.cfg.endpoints.healthPath, 'FXBO_PATH_HEALTH');
      await this.requestWithRetry(url, { method: 'GET' });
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
        errorCode: err instanceof Error ? err.message.slice(0, 64) : 'HEALTH_CHECK_FAILED',
      };
    }
  }
}
