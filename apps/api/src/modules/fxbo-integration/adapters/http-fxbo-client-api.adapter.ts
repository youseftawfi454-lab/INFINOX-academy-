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
  type FxboAccountOpeningInput,
  type FxboAccountOpeningResult,
  type FxboAccountUpgradeInput,
  type FxboAccountUpgradeResult,
  type FxboClientProfileSnapshot,
  type FxboHealthCheckResult,
  type FxboSsoStartInput,
  type FxboSsoStartResult,
  type FxboSsoVerifyInput,
  type FxboSsoVerifyResult,
} from './fxbo.adapter.interface';
import type {
  FxboClientApiAdapter,
  FxboClientWidgetTokenResult,
} from './fxbo-client-api.adapter.interface';

export interface HttpFxboClientApiAdapterConfig {
  baseUrl: string;
  apiKey: string;
  timeoutMs: number;
  maxRetries: number;
  endpoints: {
    accountOpenPath: string;
    ssoAuthorizePath: string;
    ssoTokenExchangePath: string;
    clientWidgetTokenPath: string;
    healthPath?: string;
  };
}

/**
 * Production HTTP adapter for FXBackOffice Client API.
 * Never guesses undocumented endpoints; uses explicit .env configuration only.
 */
@Injectable()
export class HttpFxboClientApiAdapter implements FxboClientApiAdapter {
  readonly mode = 'HTTP' as const;

  constructor(private readonly cfg: HttpFxboClientApiAdapterConfig) {
    if (cfg.baseUrl && !cfg.baseUrl.startsWith('https://')) {
      throw new Error('FXBO_CLIENT_API_BASE_URL must use HTTPS in HttpFxboClientApiAdapter.');
    }
  }

  private assertEndpointConfigured(pathValue: string | undefined, envVarName: string): string {
    if (!this.cfg.baseUrl) {
      throw new Error('FXBO_CLIENT_API_BASE_URL is not configured.');
    }
    if (!pathValue || !pathValue.startsWith('/')) {
      throw new Error(`FXBO Client API path "${envVarName}" is not configured.`);
    }
    return `${this.cfg.baseUrl.replace(/\/+$/, '')}${pathValue}`;
  }

  private buildHeaders(requestId: string): Record<string, string> {
    if (!this.cfg.apiKey) {
      throw new Error('FXBO_CLIENT_API_KEY is not configured.');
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
          throw new Error(`FXBO_CLIENT_HTTP_${response.status}`);
        }
        lastError = new Error(`FXBO_CLIENT_HTTP_${response.status}`);
      } catch (err) {
        clearTimeout(timeoutHandle);
        const error = err instanceof Error ? err : new Error('FXBO_CLIENT_NETWORK_ERROR');
        if (
          error.message.startsWith('FXBO_CLIENT_HTTP_4') &&
          !error.message.startsWith('FXBO_CLIENT_HTTP_429')
        ) {
          throw error;
        }
        lastError = error.name === 'AbortError' ? new Error('FXBO_CLIENT_TIMEOUT') : error;
        if (attempt === maxAttempts) {
          throw lastError;
        }
      }

      const baseDelayMs = Math.min(2000, 150 * 2 ** (attempt - 1));
      const jitterMs = Math.floor(Math.random() * 100);
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs + jitterMs));
    }

    throw lastError ?? new Error('FXBO_CLIENT_REQUEST_FAILED');
  }

  private mapSubtype(raw: unknown, fallback: TradingAccountSubtype): TradingAccountSubtype {
    const val = String(raw ?? '').toUpperCase().replace(/[^A-Z_]/g, '');
    if (val === 'STP') return TradingAccountSubtype.STP;
    if (val === 'ECN') return TradingAccountSubtype.ECN;
    if (val === 'PAMM') return TradingAccountSubtype.PAMM;
    if (val === 'SWAP_FREE' || val === 'SWAPFREE') return TradingAccountSubtype.SWAP_FREE;
    if (val === 'DEMO') return TradingAccountSubtype.DEMO;
    return fallback;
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
      tradingAccountType: this.mapSubtype(payload.tradingAccountType, defaultSubtype),
      status:
        String(payload.status ?? 'PENDING').toUpperCase() === 'ACTIVE'
          ? FxboAccountStatus.ACTIVE
          : FxboAccountStatus.PENDING,
      expiresAtIso:
        typeof payload.expiresAt === 'string'
          ? payload.expiresAt
          : new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      adapterMode: this.mode,
    };
  }

  async requestTradingAccountUpgrade(
    input: FxboAccountUpgradeInput,
  ): Promise<FxboAccountUpgradeResult> {
    const url = this.assertEndpointConfigured(
      this.cfg.endpoints.accountOpenPath,
      'FXBO_PATH_ACCOUNT_OPEN',
    );
    const payload = await this.requestWithRetry<Record<string, unknown>>(url, {
      method: 'POST',
      body: {
        action: 'UPGRADE_SUBTYPE',
        externalUserRef: input.academyUserId,
        fxboClientId: input.fxboClientId,
        targetTradingAccountType: input.targetTradingAccountType,
        locale: input.preferredLocale,
        preferredPlatform: input.preferredPlatform ?? 'MT5',
      },
    });

    const redirectUrl = String(payload.redirectUrl ?? '');
    if (!redirectUrl.startsWith('https://')) {
      throw new Error('FXBO_UNSAFE_REDIRECT_URL');
    }

    return {
      externalRequestId: String(payload.requestId ?? ''),
      fxboClientId: input.fxboClientId,
      targetTradingAccountType: this.mapSubtype(
        payload.tradingAccountType,
        input.targetTradingAccountType,
      ),
      status: FxboAccountStatus.PENDING,
      redirectUrl,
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

    const raw = (response.profile ?? response) as Record<string, unknown>;
    const fxboClientId = String(raw.clientId ?? raw.id ?? '').trim();
    const email = String(raw.email ?? '').trim().toLowerCase();
    const fullName = String(raw.fullName ?? raw.name ?? '').trim();
    if (!fxboClientId || !email || !fullName) {
      throw new Error('FXBO_CLIENT_INVALID_PROFILE_CONTRACT');
    }

    const accountTypeRaw = String(raw.accountType ?? 'NONE').toUpperCase();
    const accountType =
      accountTypeRaw === 'VIP'
        ? FxboAccountType.VIP
        : accountTypeRaw === 'LIVE'
          ? FxboAccountType.LIVE
          : accountTypeRaw === 'DEMO'
            ? FxboAccountType.DEMO
            : FxboAccountType.NONE;
    const tradingAccountType = this.mapSubtype(
      raw.tradingAccountType ?? raw.accountSubtype,
      accountType === FxboAccountType.LIVE ? TradingAccountSubtype.STP : TradingAccountSubtype.DEMO,
    );
    const statusRaw = String(raw.accountStatus ?? raw.status ?? 'ACTIVE').toUpperCase();
    const accountStatus =
      statusRaw === 'ACTIVE' ? FxboAccountStatus.ACTIVE : FxboAccountStatus.PENDING;
    const kycRaw = String(raw.kycStatus ?? 'NOT_STARTED').toUpperCase();
    const kycStatus =
      kycRaw === 'VERIFIED'
        ? KycStatus.VERIFIED
        : kycRaw === 'PENDING'
          ? KycStatus.PENDING
          : kycRaw === 'REJECTED'
            ? KycStatus.REJECTED
            : kycRaw === 'EXPIRED'
              ? KycStatus.EXPIRED
              : KycStatus.NOT_STARTED;

    const profile: FxboClientProfileSnapshot = {
      fxboClientId,
      fullName,
      email,
      countryCode:
        typeof raw.countryCode === 'string' && /^[A-Z]{2}$/i.test(raw.countryCode)
          ? raw.countryCode.toUpperCase()
          : null,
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

    return {
      verified: Boolean(response.verified ?? true),
      nonceEcho: String(response.nonce ?? ''),
      profile,
    };
  }

  async getClientWidgetToken(params: {
    academyUserId: string;
    fxboClientId: string;
    preferredLocale: 'ar' | 'en';
  }): Promise<FxboClientWidgetTokenResult> {
    const url = this.assertEndpointConfigured(
      this.cfg.endpoints.clientWidgetTokenPath,
      'FXBO_PATH_CLIENT_WIDGET_TOKEN',
    );
    const response = await this.requestWithRetry<Record<string, unknown>>(url, {
      method: 'POST',
      body: {
        externalUserRef: params.academyUserId,
        fxboClientId: params.fxboClientId,
        locale: params.preferredLocale,
      },
    });
    return {
      fxboClientId: params.fxboClientId,
      widgetToken: String(response.token ?? response.widgetToken ?? ''),
      allowedActions: ['OPEN_DEMO', 'OPEN_LIVE', 'UPGRADE_ACCOUNT', 'KYC_PORTAL'],
      tradingAccountType: this.mapSubtype(
        response.tradingAccountType,
        TradingAccountSubtype.DEMO,
      ),
      expiresAtIso:
        typeof response.expiresAt === 'string'
          ? response.expiresAt
          : new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      adapterMode: this.mode,
    };
  }

  async healthCheck(): Promise<FxboHealthCheckResult> {
    const started = Date.now();
    const configured = Boolean(
      this.cfg.baseUrl &&
        this.cfg.apiKey &&
        (this.cfg.endpoints.healthPath || this.cfg.endpoints.ssoAuthorizePath),
    );
    if (!configured) {
      return {
        healthy: false,
        adapterMode: this.mode,
        configured: false,
        latencyMs: Date.now() - started,
        checkedAtIso: new Date().toISOString(),
        errorCode: 'CLIENT_API_NOT_CONFIGURED',
      };
    }

    if (!this.cfg.endpoints.healthPath) {
      return {
        healthy: true,
        adapterMode: this.mode,
        configured: true,
        latencyMs: Date.now() - started,
        checkedAtIso: new Date().toISOString(),
      };
    }

    try {
      const url = this.assertEndpointConfigured(
        this.cfg.endpoints.healthPath,
        'FXBO_PATH_HEALTH',
      );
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
        errorCode: err instanceof Error ? err.message.slice(0, 64) : 'CLIENT_API_HEALTH_FAILED',
      };
    }
  }
}
