import { HttpStatus, Inject, Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AccountTierCode,
  FxboAccountStatus,
  FxboAccountType,
  Prisma,
  SecuritySeverity,
  TierSource,
  TradingAccountSubtype,
  UserStatus,
  WebhookSource,
  WebhookStatus,
} from '@prisma/client';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { CryptoService } from '../../common/crypto/crypto.service';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PinoLoggerService } from '../../common/logger/pino-logger.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import type { AppEnv } from '../../config/env.schema';
import { AuthService } from '../auth/auth.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  FXBO_ADAPTER,
  sanitizeFxboPayload,
  type FxBackOfficeAdapter,
  type FxboClientProfileSnapshot,
} from './adapters/fxbo.adapter.interface';
import {
  FXBO_CLIENT_API_ADAPTER,
  type FxboClientApiAdapter,
} from './adapters/fxbo-client-api.adapter.interface';
import {
  FXBO_REST_ADAPTER,
  type FxboRestAdapter,
} from './adapters/fxbo-rest.adapter.interface';
import { MockFxBackOfficeAdapter } from './adapters/mock-fxbo.adapter';
import type {
  InitiateSsoDto,
  ListWebhookEventsQueryDto,
  OpenTradingAccountDto,
  SimulateFxboWebhookDto,
  UpgradeTradingAccountDto,
  VerifySsoCallbackDto,
} from './dto/fxbo.dto';
import {
  FXBO_CLIENT_CIRCUIT_BREAKER,
  FXBO_REST_CIRCUIT_BREAKER,
  FxboCircuitBreaker,
  FxboCircuitOpenError,
} from './resilience/circuit-breaker';
import { FxboWebhookQueueService } from './webhooks/fxbo-webhook-queue.service';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
  requestId?: string;
  clientMode?: 'web' | 'mobile';
}

export interface FxboWebhookHeaders {
  signature?: string;
  timestamp?: string;
  eventId?: string;
}

const REPLAY_WINDOW_SECONDS = 300;
const SSO_STATE_TTL_SECONDS = 300;

@Injectable()
export class FxboIntegrationService implements OnModuleInit {
  private readonly webhookSecret: string;
  private readonly ssoRedirectUri: string;
  private readonly restAdapter: FxboRestAdapter;
  private readonly clientApiAdapter: FxboClientApiAdapter;
  private readonly restCircuitBreaker: FxboCircuitBreaker;
  private readonly clientCircuitBreaker: FxboCircuitBreaker;

  constructor(
    @Inject(FXBO_ADAPTER) private readonly adapter: FxBackOfficeAdapter,
    private readonly circuitBreaker: FxboCircuitBreaker,
    private readonly webhookQueue: FxboWebhookQueueService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly crypto: CryptoService,
    private readonly auditLog: AuditLogService,
    private readonly authService: AuthService,
    private readonly logger: PinoLoggerService,
    private readonly config: ConfigService<AppEnv, true>,
    @Optional() @Inject(FXBO_REST_ADAPTER) restAdapter?: FxboRestAdapter,
    @Optional() @Inject(FXBO_CLIENT_API_ADAPTER) clientApiAdapter?: FxboClientApiAdapter,
    @Optional() @Inject(FXBO_REST_CIRCUIT_BREAKER) restCircuitBreaker?: FxboCircuitBreaker,
    @Optional() @Inject(FXBO_CLIENT_CIRCUIT_BREAKER) clientCircuitBreaker?: FxboCircuitBreaker,
  ) {
    this.webhookSecret = (this.config.get('FXBO_WEBHOOK_SECRET', { infer: true }) || '').trim();
    this.ssoRedirectUri =
      this.config.get('FXBO_SSO_REDIRECT_URI', { infer: true }) ||
      'http://localhost:3000/api/fxbo/sso/callback';

    this.restAdapter =
      restAdapter ??
      ({
        mode: this.adapter.mode,
        getClientTierStatus: (fxboClientId: string) => this.adapter.getClientTierStatus(fxboClientId),
        syncClientProfile: (fxboClientId: string) => this.adapter.syncClientProfile(fxboClientId),
        fetchKycStatus: async (fxboClientId: string) => {
          const snapshot = await this.adapter.syncClientProfile(fxboClientId);
          return {
            fxboClientId: snapshot.fxboClientId,
            kycStatus: snapshot.kycStatus,
            externalKycRef: snapshot.externalKycRef,
            sanitizedRejectReason: null,
            verifiedAtIso: snapshot.kycStatus === 'VERIFIED' ? snapshot.updatedAtIso : null,
            expiresAtIso: null,
            syncedAtIso: new Date().toISOString(),
          };
        },
        healthCheck: () => this.adapter.healthCheck(),
      } satisfies FxboRestAdapter);

    this.clientApiAdapter =
      clientApiAdapter ??
      ({
        mode: this.adapter.mode,
        initiateAccountOpening: (input) => this.adapter.initiateAccountOpening(input),
        requestTradingAccountUpgrade: async (input) => {
          const opened = await this.adapter.initiateAccountOpening({
            academyUserId: input.academyUserId,
            email: `${input.fxboClientId.toLowerCase()}@infinox-local.test`,
            fullName: 'INFINOX Client',
            accountType:
              input.targetTradingAccountType === TradingAccountSubtype.DEMO
                ? FxboAccountType.DEMO
                : FxboAccountType.LIVE,
            tradingAccountType: input.targetTradingAccountType,
            preferredLocale: input.preferredLocale,
            preferredPlatform: input.preferredPlatform,
          });
          return {
            externalRequestId: opened.externalRequestId,
            fxboClientId: input.fxboClientId,
            targetTradingAccountType: input.targetTradingAccountType,
            status: opened.status,
            redirectUrl: opened.redirectUrl,
            adapterMode: opened.adapterMode,
          };
        },
        initiateSso: (input) => this.adapter.initiateSso(input),
        verifySsoCallback: (input) => this.adapter.verifySsoCallback(input),
        getClientWidgetToken: async (params) => ({
          fxboClientId: params.fxboClientId,
          widgetToken: randomBytes(18).toString('base64url'),
          allowedActions: ['OPEN_DEMO', 'OPEN_LIVE', 'UPGRADE_ACCOUNT', 'KYC_PORTAL'],
          tradingAccountType: TradingAccountSubtype.DEMO,
          expiresAtIso: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          adapterMode: this.adapter.mode,
        }),
        healthCheck: () => this.adapter.healthCheck(),
      } satisfies FxboClientApiAdapter);

    this.restCircuitBreaker = restCircuitBreaker ?? this.circuitBreaker;
    this.clientCircuitBreaker = clientCircuitBreaker ?? this.circuitBreaker;
  }

  onModuleInit(): void {
    this.webhookQueue.registerProcessor(async (webhookEventId) => {
      await this.processWebhookEvent(webhookEventId);
    });
  }

  private extractSignatureHex(headerValue: string): string | null {
    const trimmed = headerValue.trim();
    const rawHex = trimmed.toLowerCase().startsWith('sha256=') ? trimmed.slice(7).trim() : trimmed;
    if (!/^[0-9a-f]{64}$/i.test(rawHex)) {
      return null;
    }
    return rawHex.toLowerCase();
  }

  /**
   * Constant-time HMAC-SHA256 verification over `${timestamp}.${rawBody}` with strict ±5m replay window.
   */
  verifyWebhookSignature(
    rawBody: string,
    signatureHeader: string | undefined,
    timestampHeader: string | undefined,
  ): {
    valid: boolean;
    reason?:
      | 'WEBHOOK_SECRET_UNCONFIGURED'
      | 'MISSING_HEADERS'
      | 'INVALID_TIMESTAMP'
      | 'TIMESTAMP_EXPIRED'
      | 'SIGNATURE_MISMATCH';
    timestampSeconds?: number;
  } {
    if (!this.webhookSecret) {
      return { valid: false, reason: 'WEBHOOK_SECRET_UNCONFIGURED' };
    }

    if (!signatureHeader || !timestampHeader) {
      return { valid: false, reason: 'MISSING_HEADERS' };
    }

    if (!/^\d{10,13}$/.test(timestampHeader.trim())) {
      return { valid: false, reason: 'INVALID_TIMESTAMP' };
    }

    const rawTs = Number(timestampHeader.trim());
    const timestampSeconds = rawTs > 1_000_000_000_000 ? Math.floor(rawTs / 1000) : rawTs;
    const nowSeconds = Math.floor(Date.now() / 1000);

    if (Math.abs(nowSeconds - timestampSeconds) > REPLAY_WINDOW_SECONDS) {
      return { valid: false, reason: 'TIMESTAMP_EXPIRED', timestampSeconds };
    }

    const providedHex = this.extractSignatureHex(signatureHeader);
    if (!providedHex) {
      return { valid: false, reason: 'SIGNATURE_MISMATCH', timestampSeconds };
    }

    const expectedHex = createHmac('sha256', this.webhookSecret)
      .update(`${timestampHeader.trim()}.${rawBody}`)
      .digest('hex')
      .toLowerCase();

    const bufProvided = Buffer.from(providedHex, 'hex');
    const bufExpected = Buffer.from(expectedHex, 'hex');
    if (bufProvided.length !== bufExpected.length || !timingSafeEqual(bufProvided, bufExpected)) {
      return { valid: false, reason: 'SIGNATURE_MISMATCH', timestampSeconds };
    }

    return { valid: true, timestampSeconds };
  }

  async openTradingAccount(
    actor: AuthenticatedUser,
    dto: OpenTradingAccountDto,
    meta: RequestMeta,
  ) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: { id: true, email: true, fullName: true, preferredLocale: true },
    });

    const locale = dto.locale ?? (user.preferredLocale === 'en' ? 'en' : 'ar');
    const requestedSubtype =
      dto.tradingAccountType ??
      (dto.accountType === 'LIVE' ? TradingAccountSubtype.STP : TradingAccountSubtype.DEMO);

    let result;
    try {
      result = await this.clientCircuitBreaker.execute(() =>
        this.clientApiAdapter.initiateAccountOpening({
          academyUserId: user.id,
          email: user.email,
          fullName: user.fullName,
          accountType: dto.accountType,
          tradingAccountType: requestedSubtype,
          preferredLocale: locale,
          preferredPlatform: dto.preferredPlatform,
          ibPartnerRef: dto.ibPartnerRef,
        }),
      );
    } catch (err) {
      this.handleDegradedError(err);
    }

    await this.prisma.fxboLink.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        fxboClientId: result.fxboClientId ?? null,
        accountType: dto.accountType as FxboAccountType,
        tradingAccountType: result.tradingAccountType ?? requestedSubtype,
        accountStatus: result.status as FxboAccountStatus,
        ibPartnerRef: dto.ibPartnerRef ?? null,
      },
      update: {
        ...(result.fxboClientId ? { fxboClientId: result.fxboClientId } : {}),
        accountType: dto.accountType as FxboAccountType,
        tradingAccountType: result.tradingAccountType ?? requestedSubtype,
        accountStatus: result.status as FxboAccountStatus,
        ...(dto.ibPartnerRef ? { ibPartnerRef: dto.ibPartnerRef } : {}),
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'FXBO_ACCOUNT_OPEN_REQUESTED',
      entityType: 'fxbo_link',
      entityId: user.id,
      severity: SecuritySeverity.MEDIUM,
      metadata: {
        accountType: dto.accountType,
        tradingAccountType: result.tradingAccountType ?? requestedSubtype,
        externalRequestId: result.externalRequestId,
        adapterMode: result.adapterMode,
      },
      ipHash: this.crypto.hashContext(meta.ip),
      userAgentHash: this.crypto.hashContext(meta.userAgent),
      requestId: meta.requestId,
    });

    return result;
  }

  async requestTradingAccountUpgrade(
    actor: AuthenticatedUser,
    dto: UpgradeTradingAccountDto,
    meta: RequestMeta,
  ) {
    const link = await this.prisma.fxboLink.findUnique({
      where: { userId: actor.userId },
      select: { fxboClientId: true, user: { select: { preferredLocale: true } } },
    });

    if (!link?.fxboClientId) {
      throw new AppException({
        code: 'FXBO_LINK_NOT_FOUND',
        title: 'FXBO Account Not Linked',
        detail: 'Open or link an FXBackOffice trading account before requesting a subtype upgrade.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const locale = dto.locale ?? (link.user.preferredLocale === 'en' ? 'en' : 'ar');
    let upgradeResult;
    try {
      upgradeResult = await this.clientCircuitBreaker.execute(() =>
        this.clientApiAdapter.requestTradingAccountUpgrade({
          academyUserId: actor.userId,
          fxboClientId: link.fxboClientId!,
          targetTradingAccountType: dto.targetTradingAccountType,
          preferredLocale: locale,
          preferredPlatform: dto.preferredPlatform,
        }),
      );
    } catch (err) {
      this.handleDegradedError(err);
    }

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'FXBO_ACCOUNT_UPGRADE_REQUESTED',
      entityType: 'fxbo_link',
      entityId: actor.userId,
      severity: SecuritySeverity.MEDIUM,
      metadata: {
        fxboClientId: link.fxboClientId,
        targetTradingAccountType: dto.targetTradingAccountType,
        externalRequestId: upgradeResult.externalRequestId,
      },
      ipHash: this.crypto.hashContext(meta.ip),
      userAgentHash: this.crypto.hashContext(meta.userAgent),
      requestId: meta.requestId,
    });

    return upgradeResult;
  }

  async getClientWidgetToken(actor: AuthenticatedUser) {
    const [user, link] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: actor.userId },
        select: { preferredLocale: true },
      }),
      this.prisma.fxboLink.findUnique({
        where: { userId: actor.userId },
        select: { fxboClientId: true },
      }),
    ]);

    if (!link?.fxboClientId) {
      throw new AppException({
        code: 'FXBO_LINK_NOT_FOUND',
        title: 'FXBO Account Not Linked',
        detail: 'No FXBackOffice client ID is linked to your profile.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    try {
      return await this.clientCircuitBreaker.execute(() =>
        this.clientApiAdapter.getClientWidgetToken({
          academyUserId: actor.userId,
          fxboClientId: link.fxboClientId!,
          preferredLocale: user.preferredLocale === 'en' ? 'en' : 'ar',
        }),
      );
    } catch (err) {
      this.handleDegradedError(err);
    }
  }

  async initiateSso(dto: InitiateSsoDto, meta: RequestMeta) {
    const state = randomBytes(24).toString('base64url');
    const nonce = randomBytes(24).toString('base64url');
    const stateHash = this.crypto.hashToken(`fxbo-state:${state}`);
    const nonceHash = this.crypto.hashToken(`fxbo-nonce:${nonce}`);
    const locale = dto.locale ?? 'ar';
    const returnTo = dto.returnTo ?? '/dashboard';

    await this.redis.setWithTtl(
      `fxbo:sso:${stateHash}`,
      JSON.stringify({
        nonceHash,
        returnTo,
        ipHash: this.crypto.hashContext(meta.ip),
        createdAtIso: new Date().toISOString(),
      }),
      SSO_STATE_TTL_SECONDS,
    );

    let ssoResult;
    try {
      ssoResult = await this.clientCircuitBreaker.execute(() =>
        this.clientApiAdapter.initiateSso({
          state,
          nonce,
          redirectUri: this.ssoRedirectUri,
          preferredLocale: locale,
        }),
      );
    } catch (err) {
      await this.redis.delKey(`fxbo:sso:${stateHash}`);
      this.handleDegradedError(err);
    }

    return {
      authorizationUrl: ssoResult.authorizationUrl,
      state,
      nonce,
      expiresAtIso: ssoResult.expiresAtIso,
      adapterMode: ssoResult.adapterMode,
    };
  }

  async completeSso(dto: VerifySsoCallbackDto, meta: RequestMeta) {
    const stateHash = this.crypto.hashToken(`fxbo-state:${dto.state}`);
    const redisKey = `fxbo:sso:${stateHash}`;

    const storedRaw = await this.redis.getString(redisKey);
    if (!storedRaw) {
      throw new AppException({
        code: 'FXBO_SSO_STATE_INVALID',
        title: 'Invalid or Expired SSO State',
        detail: 'The SSO transaction state is invalid, expired, or already consumed.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }
    await this.redis.delKey(redisKey);

    const stored = JSON.parse(storedRaw) as {
      nonceHash: string;
      returnTo: string;
      ipHash: string;
    };

    const providedNonceHash = this.crypto.hashToken(`fxbo-nonce:${dto.nonce}`);
    if (!this.crypto.constantTimeEqual(stored.nonceHash, providedNonceHash)) {
      throw new AppException({
        code: 'FXBO_SSO_NONCE_MISMATCH',
        title: 'SSO Nonce Verification Failed',
        detail: 'The SSO nonce does not match the initiated session.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    let verifiedResult;
    try {
      verifiedResult = await this.clientCircuitBreaker.execute(() =>
        this.clientApiAdapter.verifySsoCallback({
          code: dto.code,
          state: dto.state,
          nonce: dto.nonce,
          redirectUri: this.ssoRedirectUri,
        }),
      );
    } catch (err) {
      this.handleDegradedError(err);
    }

    if (!verifiedResult.verified || !this.crypto.constantTimeEqual(verifiedResult.nonceEcho, dto.nonce)) {
      throw new AppException({
        code: 'FXBO_SSO_VERIFICATION_FAILED',
        title: 'SSO Verification Failed',
        detail: 'FXBackOffice could not verify this SSO callback.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const profile = verifiedResult.profile;
    const { user, tierUpdated } = await this.upsertUserAndSyncProfile(profile);

    const session = await this.authService.issueVerifiedSsoSession(
      user.id,
      { ...meta, clientMode: meta.clientMode ?? 'web' },
      `fxbo-sso:${this.clientApiAdapter.mode}`,
    );

    await this.auditLog.record({
      actorId: user.id,
      action: 'FXBO_SSO_LOGIN_COMPLETED',
      entityType: 'fxbo_link',
      entityId: user.id,
      severity: SecuritySeverity.MEDIUM,
      metadata: {
        fxboClientId: profile.fxboClientId,
        tradingAccountType: profile.tradingAccountType,
        kycStatus: profile.kycStatus,
        tierCode: profile.tierCode,
        tierUpdated,
        adapterMode: this.clientApiAdapter.mode,
      },
      ipHash: this.crypto.hashContext(meta.ip),
      userAgentHash: this.crypto.hashContext(meta.userAgent),
      requestId: meta.requestId,
    });

    return {
      session,
      returnTo: stored.returnTo,
      tierUpdated,
      fxboClientId: profile.fxboClientId,
      accountType: profile.accountType,
      tradingAccountType: profile.tradingAccountType,
      accountStatus: profile.accountStatus,
      kycStatus: profile.kycStatus,
    };
  }

  /**
   * Smart tier & KYC synchronization:
   * - Updates `accountTierId` + `tierSource = FXBO_SYNC` + `fxbo_links` metadata (including `tradingAccountType` & `kycSyncStatus`).
   * - Syncs `kycRecord` safely unless unlocked for manual admin review (`manualEditLocked === false`).
   * - NEVER alters RBAC `roleId` or overwrites an active admin `MANUAL_OVERRIDE` tier lock.
   */
  private async applySyncedProfileToUser(
    userId: string,
    profile: FxboClientProfileSnapshot,
  ): Promise<{ tierUpdated: boolean; lockedByAdminOverride: boolean; appliedTierCode: AccountTierCode }> {
    const now = new Date();
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { accountTier: true },
    });

    const isOverrideActive =
      user.tierSource === TierSource.MANUAL_OVERRIDE &&
      (user.tierOverrideExpiresAt === null || user.tierOverrideExpiresAt > now);

    let tierUpdated = false;
    let appliedTierCode = user.accountTier.code;

    const shouldVerifyEmail = Boolean(profile.emailVerified && !user.emailVerifiedAt);
    const shouldUpdateTier = !isOverrideActive && user.accountTier.code !== profile.tierCode;

    if (shouldUpdateTier) {
      const targetTier = await this.prisma.accountTier.findUniqueOrThrow({
        where: { code: profile.tierCode as AccountTierCode },
      });
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          accountTierId: targetTier.id,
          tierSource: TierSource.FXBO_SYNC,
          tierOverrideExpiresAt: null,
          ...(shouldVerifyEmail
            ? {
                emailVerifiedAt: now,
                status: user.status === UserStatus.PENDING_VERIFICATION ? UserStatus.ACTIVE : user.status,
              }
            : {}),
        },
      });
      tierUpdated = true;
      appliedTierCode = targetTier.code;
    } else if (shouldVerifyEmail) {
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          emailVerifiedAt: now,
          status: user.status === UserStatus.PENDING_VERIFICATION ? UserStatus.ACTIVE : user.status,
        },
      });
    }

    const tradingAccountType = profile.tradingAccountType ?? TradingAccountSubtype.DEMO;
    const kycSyncStatus = profile.kycStatus ?? null;

    await this.prisma.fxboLink.upsert({
      where: { userId },
      create: {
        userId,
        fxboClientId: profile.fxboClientId,
        accountType: profile.accountType,
        tradingAccountType,
        accountStatus: profile.accountStatus,
        kycSyncStatus,
        ibPartnerRef: profile.ibPartnerRef,
        lastSyncedAt: now,
        nextSyncAt: new Date(now.getTime() + 60 * 60 * 1000),
        syncErrorCount: 0,
        lastSyncErrorCode: null,
      },
      update: {
        fxboClientId: profile.fxboClientId,
        accountType: profile.accountType,
        tradingAccountType,
        accountStatus: profile.accountStatus,
        kycSyncStatus,
        ibPartnerRef: profile.ibPartnerRef ?? undefined,
        lastSyncedAt: now,
        nextSyncAt: new Date(now.getTime() + 60 * 60 * 1000),
        syncErrorCount: 0,
        lastSyncErrorCode: null,
      },
    });

    if (profile.kycStatus && this.prisma.kycRecord) {
      const existingKyc = await this.prisma.kycRecord.findUnique({
        where: { userId },
        select: { id: true, manualEditLocked: true },
      });
      if (!existingKyc) {
        await this.prisma.kycRecord.create({
          data: {
            userId,
            status: profile.kycStatus,
            providerName: 'FXBACKOFFICE',
            externalKycRef: profile.externalKycRef ?? null,
            fxboSyncedAt: now,
            verifiedAt: profile.kycStatus === 'VERIFIED' ? now : null,
          },
        });
      } else if (existingKyc.manualEditLocked) {
        await this.prisma.kycRecord.update({
          where: { id: existingKyc.id },
          data: {
            status: profile.kycStatus,
            externalKycRef: profile.externalKycRef ?? undefined,
            fxboSyncedAt: now,
            verifiedAt: profile.kycStatus === 'VERIFIED' ? now : null,
          },
        });
      }
    }

    return {
      tierUpdated,
      lockedByAdminOverride: isOverrideActive,
      appliedTierCode,
    };
  }

  private async upsertUserAndSyncProfile(profile: FxboClientProfileSnapshot) {
    const existingLink = await this.prisma.fxboLink.findUnique({
      where: { fxboClientId: profile.fxboClientId },
      include: { user: true },
    });

    let user = existingLink?.user ?? null;
    if (!user) {
      const emailMatch = await this.prisma.user.findUnique({
        where: { email: profile.email.toLowerCase() },
      });
      if (emailMatch) {
        if (!profile.emailVerified || !emailMatch.emailVerifiedAt) {
          throw new AppException({
            code: 'FXBO_EMAIL_LINK_REQUIRES_VERIFICATION',
            title: 'Email Verification Required',
            detail:
              'Auto-linking an existing Academy account via FXBO SSO requires verified email ownership on both sides.',
            status: HttpStatus.CONFLICT,
          });
        }
        user = emailMatch;
      }
    }

    if (!user) {
      const [studentRole, freeTier] = await Promise.all([
        this.prisma.role.findUniqueOrThrow({ where: { code: 'STUDENT' } }),
        this.prisma.accountTier.findUniqueOrThrow({ where: { code: AccountTierCode.ACADEMY_FREE } }),
      ]);
      const shortNameParts = profile.fullName.trim().split(/\s+/);
      const shortName =
        shortNameParts.length > 1
          ? `${shortNameParts[0]} ${shortNameParts[shortNameParts.length - 1][0]}.`
          : profile.fullName.slice(0, 80);

      user = await this.prisma.user.create({
        data: {
          academyId: `INF-ST-${this.crypto.generateNumericCode(6)}`,
          email: profile.email.toLowerCase(),
          passwordHash: `$disabled-sso$${this.crypto.generateOpaqueToken(24)}`,
          fullName: profile.fullName,
          shortName,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: profile.emailVerified ? new Date() : null,
          roleId: studentRole.id,
          accountTierId: freeTier.id,
          tierSource: TierSource.FXBO_SYNC,
        },
      });
    }

    const syncResult = await this.applySyncedProfileToUser(user.id, profile);
    return { user, ...syncResult };
  }

  async syncClientByUserId(userId: string, actor?: AuthenticatedUser, reason = 'manual_sync') {
    const link = await this.prisma.fxboLink.findUnique({
      where: { userId },
      include: { user: { include: { accountTier: true } } },
    });

    if (!link || !link.fxboClientId) {
      throw new AppException({
        code: 'FXBO_LINK_NOT_FOUND',
        title: 'FXBO Account Not Linked',
        detail: 'This user does not have a linked FXBackOffice client ID.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    try {
      const profile = await this.restCircuitBreaker.execute(() =>
        this.restAdapter.syncClientProfile(link.fxboClientId!),
      );
      const syncResult = await this.applySyncedProfileToUser(userId, profile);

      await this.auditLog.record({
        actorId: actor?.userId,
        actorRoleCode: actor?.roleCode,
        action: 'FXBO_CLIENT_SYNCED',
        entityType: 'fxbo_link',
        entityId: link.id,
        severity: SecuritySeverity.LOW,
        reason,
        metadata: {
          fxboClientId: link.fxboClientId,
          tradingAccountType: profile.tradingAccountType,
          kycStatus: profile.kycStatus,
          tierUpdated: syncResult.tierUpdated,
          lockedByAdminOverride: syncResult.lockedByAdminOverride,
          appliedTierCode: syncResult.appliedTierCode,
        },
      });

      return {
        degraded: false,
        fxboClientId: link.fxboClientId,
        tradingAccountType: profile.tradingAccountType,
        kycStatus: profile.kycStatus,
        ...syncResult,
      };
    } catch (err) {
      const errorCode =
        err instanceof FxboCircuitOpenError
          ? 'FXBO_CIRCUIT_OPEN'
          : err instanceof Error
            ? err.message.slice(0, 64)
            : 'FXBO_SYNC_FAILED';

      await this.prisma.fxboLink.update({
        where: { id: link.id },
        data: {
          syncErrorCount: { increment: 1 },
          lastSyncErrorCode: errorCode,
        },
      });

      return {
        degraded: true,
        errorCode,
        fxboClientId: link.fxboClientId,
        cachedTierCode: link.user.accountTier.code,
        cachedAccountType: link.accountType,
        cachedTradingAccountType: link.tradingAccountType,
        cachedAccountStatus: link.accountStatus,
        lastSyncedAt: link.lastSyncedAt?.toISOString() ?? null,
      };
    }
  }

  async syncKycFromRest(fxboClientId: string) {
    return this.restCircuitBreaker.execute(() => this.restAdapter.fetchKycStatus(fxboClientId));
  }

  async getMyStatus(actor: AuthenticatedUser) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: {
        tierSource: true,
        accountTier: { select: { code: true, nameAr: true, nameEn: true } },
        kycRecord: {
          select: {
            status: true,
            providerName: true,
            fxboSyncedAt: true,
            verifiedAt: true,
          },
        },
        fxboLink: {
          select: {
            fxboClientId: true,
            accountType: true,
            tradingAccountType: true,
            accountStatus: true,
            kycSyncStatus: true,
            lastSyncedAt: true,
            lastSyncErrorCode: true,
          },
        },
      },
    });

    const restCb = this.restCircuitBreaker.getSnapshot();
    const clientCb = this.clientCircuitBreaker.getSnapshot();
    return {
      adapterMode: this.restAdapter.mode,
      fxboAvailable: restCb.state !== 'OPEN' && clientCb.state !== 'OPEN',
      restApiAvailable: restCb.state !== 'OPEN',
      clientApiAvailable: clientCb.state !== 'OPEN',
      tier: user.accountTier,
      tierSource: user.tierSource,
      kyc: user.kycRecord,
      link: user.fxboLink,
    };
  }

  async ingestWebhook(rawBody: string, headers: FxboWebhookHeaders) {
    const verification = this.verifyWebhookSignature(rawBody, headers.signature, headers.timestamp);

    let parsedBody: Record<string, unknown> = {};
    try {
      parsedBody = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      throw new AppException({
        code: 'INVALID_WEBHOOK_JSON',
        title: 'Invalid Payload',
        detail: 'Webhook body must be valid JSON.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const eventType = String(parsedBody.eventType ?? parsedBody.type ?? 'unknown').slice(0, 120);
    const idempotencyKey =
      headers.eventId?.trim().slice(0, 160) ||
      (typeof parsedBody.eventId === 'string' && parsedBody.eventId.trim().slice(0, 160)) ||
      createHash('sha256').update(`${headers.timestamp ?? ''}.${rawBody}`).digest('hex');

    const sanitizedPayload = sanitizeFxboPayload(parsedBody) as Prisma.InputJsonValue;

    if (!verification.valid) {
      await this.prisma.webhookEvent
        .create({
          data: {
            source: WebhookSource.FXBO,
            idempotencyKey: `rejected:${Date.now()}:${idempotencyKey.slice(0, 100)}`,
            eventType,
            signatureValid: false,
            status: WebhookStatus.REJECTED,
            sanitizedPayload,
            lastError: verification.reason,
          },
        })
        .catch(() => undefined);

      throw new AppException({
        code: `FXBO_WEBHOOK_${verification.reason ?? 'UNAUTHORIZED'}`,
        title: 'Webhook Verification Failed',
        detail: 'Signature or timestamp verification failed for FXBO webhook.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const existing = await this.prisma.webhookEvent.findUnique({
      where: { idempotencyKey },
      select: { id: true, status: true },
    });
    if (existing) {
      return {
        accepted: true,
        deduplicated: true,
        eventId: existing.id,
        status: existing.status,
      };
    }

    const created = await this.prisma.webhookEvent.create({
      data: {
        source: WebhookSource.FXBO,
        idempotencyKey,
        eventType,
        signatureValid: true,
        status: WebhookStatus.PENDING,
        sanitizedPayload,
      },
    });

    const job = await this.webhookQueue.enqueue(created.id, 1);

    return {
      accepted: true,
      deduplicated: false,
      eventId: created.id,
      jobId: job.jobId,
      status: WebhookStatus.PENDING,
    };
  }

  async processWebhookEvent(webhookEventId: string): Promise<void> {
    const event = await this.prisma.webhookEvent.findUniqueOrThrow({
      where: { id: webhookEventId },
    });
    const payload = (event.sanitizedPayload ?? {}) as Record<string, unknown>;
    const data = (payload.data ?? payload) as Record<string, unknown>;
    const fxboClientId = typeof data.fxboClientId === 'string' ? data.fxboClientId : null;
    const academyUserId = typeof data.academyUserId === 'string' ? data.academyUserId : null;

    if (!fxboClientId && !academyUserId) {
      this.logger.warn(
        { event: 'fxbo_webhook_missing_identifiers', webhookEventId },
        'FxboIntegrationService',
      );
      return;
    }

    let userId = academyUserId;
    if (!userId && fxboClientId) {
      const link = await this.prisma.fxboLink.findUnique({
        where: { fxboClientId },
        select: { userId: true },
      });
      userId = link?.userId ?? null;
    }

    if (!userId) {
      return;
    }

    if (fxboClientId) {
      const existingByUser = await this.prisma.fxboLink.findUnique({
        where: { userId },
        select: { fxboClientId: true },
      });
      if (existingByUser?.fxboClientId && existingByUser.fxboClientId !== fxboClientId) {
        this.logger.warn(
          {
            event: 'fxbo_webhook_client_id_mismatch',
            webhookEventId,
            userId,
          },
          'FxboIntegrationService',
        );
        throw new Error('FXBO_CLIENT_ID_MISMATCH');
      }

      const existingByClient = await this.prisma.fxboLink.findUnique({
        where: { fxboClientId },
        select: { userId: true },
      });
      if (existingByClient && existingByClient.userId !== userId) {
        this.logger.warn(
          {
            event: 'fxbo_webhook_client_id_conflict',
            webhookEventId,
            userId,
          },
          'FxboIntegrationService',
        );
        throw new Error('FXBO_CLIENT_ID_MISMATCH');
      }

      if (!existingByUser) {
        await this.prisma.fxboLink.create({
          data: {
            userId,
            fxboClientId,
            accountType: FxboAccountType.NONE,
            accountStatus: FxboAccountStatus.PENDING,
          },
        });
      } else if (!existingByUser.fxboClientId) {
        await this.prisma.fxboLink.update({
          where: { userId },
          data: { fxboClientId },
        });
      }
    }

    const syncResult = await this.syncClientByUserId(userId, undefined, `webhook:${event.eventType}`);
    if (syncResult.degraded) {
      throw new Error(syncResult.errorCode ?? 'FXBO_DEGRADED_RETRY');
    }
  }

  // ---------- Admin Monitoring Endpoints (Zero Secrets Exposed) ----------

  async getAdminStatus() {
    const [restHealth, clientApiHealth, counts] = await Promise.all([
      this.restAdapter.healthCheck(),
      this.clientApiAdapter.healthCheck(),
      this.prisma.webhookEvent.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
    ]);

    const statusCounts: Record<string, number> = {};
    for (const row of counts) {
      statusCounts[row.status] = row._count._all;
    }

    return {
      adapterMode: this.restAdapter.mode,
      health: restHealth,
      circuitBreaker: this.restCircuitBreaker.getSnapshot(),
      restApi: {
        mode: this.restAdapter.mode,
        health: restHealth,
        circuitBreaker: this.restCircuitBreaker.getSnapshot(),
      },
      clientApi: {
        mode: this.clientApiAdapter.mode,
        health: clientApiHealth,
        circuitBreaker: this.clientCircuitBreaker.getSnapshot(),
      },
      webhookCounts: statusCounts,
      configurationChecklist: {
        baseUrlConfigured: Boolean(this.config.get('FXBO_BASE_URL', { infer: true })),
        apiKeyConfigured: Boolean(this.config.get('FXBO_API_KEY', { infer: true })),
        clientApiBaseUrlConfigured: Boolean(
          this.config.get('FXBO_CLIENT_API_BASE_URL', { infer: true }),
        ),
        clientApiKeyConfigured: Boolean(this.config.get('FXBO_CLIENT_API_KEY', { infer: true })),
        webhookSecretConfigured: Boolean(this.config.get('FXBO_WEBHOOK_SECRET', { infer: true })),
        ssoRedirectUriConfigured: Boolean(this.config.get('FXBO_SSO_REDIRECT_URI', { infer: true })),
      },
    };
  }

  async listWebhookEvents(query: ListWebhookEventsQueryDto) {
    const where: Prisma.WebhookEventWhereInput = { source: WebhookSource.FXBO };
    if (query.status) where.status = query.status;
    if (query.eventType) where.eventType = query.eventType;

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.webhookEvent.findMany({
        where,
        orderBy: { receivedAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.webhookEvent.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }

  async retryWebhookEvent(webhookEventId: string, actor: AuthenticatedUser) {
    const event = await this.prisma.webhookEvent.findUnique({ where: { id: webhookEventId } });
    if (!event) {
      throw new AppException({
        code: 'WEBHOOK_EVENT_NOT_FOUND',
        title: 'Webhook Event Not Found',
        detail: 'The specified webhook event does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    if (!event.signatureValid) {
      throw new AppException({
        code: 'WEBHOOK_SIGNATURE_INVALID',
        title: 'Cannot Retry Rejected Event',
        detail: 'Events that failed cryptographic signature verification cannot be retried.',
        status: HttpStatus.CONFLICT,
      });
    }

    await this.prisma.webhookEvent.update({
      where: { id: event.id },
      data: { status: WebhookStatus.PENDING, lastError: null },
    });
    const job = await this.webhookQueue.enqueue(event.id, 1);

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'FXBO_WEBHOOK_MANUAL_RETRY',
      entityType: 'webhook_event',
      entityId: event.id,
      severity: SecuritySeverity.MEDIUM,
    });

    return { retried: true, webhookEventId: event.id, jobId: job.jobId };
  }

  async simulateSandboxWebhook(dto: SimulateFxboWebhookDto, actor: AuthenticatedUser) {
    if (
      this.config.get('NODE_ENV', { infer: true }) === 'production' ||
      !(this.adapter instanceof MockFxBackOfficeAdapter)
    ) {
      throw new AppException({
        code: 'FXBO_SANDBOX_DISABLED',
        title: 'Sandbox Disabled',
        detail: 'Webhook simulation is only available in non-production sandbox_contract mode.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const envelope = this.adapter.buildSignedWebhook({
      eventType: dto.eventType,
      fxboClientId: dto.fxboClientId,
      academyUserId: dto.academyUserId,
    });

    const result = await this.ingestWebhook(envelope.rawBody, {
      signature: envelope.headers['x-fxbo-signature'],
      timestamp: envelope.headers['x-fxbo-timestamp'],
      eventId: envelope.headers['x-fxbo-event-id'],
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'FXBO_SANDBOX_WEBHOOK_SIMULATED',
      entityType: 'webhook_event',
      entityId: result.eventId,
      severity: SecuritySeverity.LOW,
      metadata: { eventType: dto.eventType, fxboClientId: dto.fxboClientId },
    });

    return result;
  }

  private handleDegradedError(err: unknown): never {
    if (err instanceof FxboCircuitOpenError) {
      throw new AppException({
        code: 'FXBO_TEMPORARILY_UNAVAILABLE',
        title: 'Trading Portal Temporarily Unavailable',
        detail: 'FXBackOffice is temporarily unreachable. Academy courses remain available.',
        status: HttpStatus.SERVICE_UNAVAILABLE,
      });
    }
    throw new AppException({
      code: 'FXBO_UPSTREAM_ERROR',
      title: 'FXBackOffice Communication Error',
      detail: 'Could not complete the request with FXBackOffice at this time.',
      status: HttpStatus.BAD_GATEWAY,
    });
  }
}
