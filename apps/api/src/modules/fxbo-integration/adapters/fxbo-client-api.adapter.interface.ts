import type { TradingAccountSubtype } from '@prisma/client';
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

export interface FxboClientWidgetTokenResult {
  fxboClientId: string;
  widgetToken: string;
  allowedActions: Array<'OPEN_DEMO' | 'OPEN_LIVE' | 'UPGRADE_ACCOUNT' | 'KYC_PORTAL'>;
  tradingAccountType: TradingAccountSubtype;
  expiresAtIso: string;
  adapterMode: 'MOCK' | 'HTTP';
}

/**
 * FXBackOffice Client API Adapter Contract.
 * Responsible for client-facing operations: account opening, account type upgrades,
 * SSO login initiation/verification, and scoped Client Portal widget tokens.
 */
export interface FxboClientApiAdapter {
  readonly mode: 'MOCK' | 'HTTP';

  initiateAccountOpening(input: FxboAccountOpeningInput): Promise<FxboAccountOpeningResult>;

  requestTradingAccountUpgrade(input: FxboAccountUpgradeInput): Promise<FxboAccountUpgradeResult>;

  initiateSso(input: FxboSsoStartInput): Promise<FxboSsoStartResult>;

  verifySsoCallback(input: FxboSsoVerifyInput): Promise<FxboSsoVerifyResult>;

  getClientWidgetToken(params: {
    academyUserId: string;
    fxboClientId: string;
    preferredLocale: 'ar' | 'en';
  }): Promise<FxboClientWidgetTokenResult>;

  healthCheck(): Promise<FxboHealthCheckResult>;
}

export const FXBO_CLIENT_API_ADAPTER = Symbol('FXBO_CLIENT_API_ADAPTER');
