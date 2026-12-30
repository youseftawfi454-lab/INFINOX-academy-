import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  AccountTierCode,
  CertificateDisplayMode,
  PortalType,
  SecuritySeverity,
  ThemeMode,
  TierSource,
  UserStatus,
} from '@prisma/client';
import { authenticator } from 'otplib';
import * as QRCode from 'qrcode';
import { randomUUID } from 'node:crypto';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { CryptoService } from '../../common/crypto/crypto.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AppEnv } from '../../config/env.schema';
import {
  getDefaultPortalForRole,
  getPortalConfig,
  isRoleAllowedInPortal,
  MANDATORY_MFA_ENFORCEMENT_ENABLED,
} from './constants/portal.constants';
import type {
  ChangePasswordDto,
  DisableMfaDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyMfaLoginDto,
} from './dto/auth.dto';
import type {
  AccessTokenPayload,
  AuthenticatedUser,
  MfaChallengePayload,
} from './interfaces/auth-user.interface';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
  requestId?: string;
  clientMode: 'web' | 'mobile';
}

export interface IssuedSession {
  portalType: PortalType;
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  sessionId: string;
  recommendMfa: boolean;
  requireMfa: boolean;
  mfaSetupRequired: boolean;
  user: Record<string, unknown>;
}

const MAX_FAILED_LOGINS = 8;
const LOCK_DURATION_MINUTES = 15;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly crypto: CryptoService,
    private readonly auditLog: AuditLogService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {
    authenticator.options = { step: 30, window: 1 };
  }

  private resolvePortalAudience(portalType: PortalType): string {
    if (portalType === PortalType.ADMINISTRATION) {
      return this.config.get('JWT_AUDIENCE_ADMIN', { infer: true });
    }
    if (portalType === PortalType.INSTRUCTORS) {
      return this.config.get('JWT_AUDIENCE_INSTRUCTOR', { infer: true });
    }
    return this.config.get('JWT_AUDIENCE_CLIENT', { infer: true });
  }

  private resolveChallengeAudiences(expectedPortal?: PortalType): string[] {
    if (expectedPortal) {
      const portalAud = this.resolvePortalAudience(expectedPortal);
      const legacyAud = this.config.get('JWT_AUDIENCE', { infer: true });
      return expectedPortal === PortalType.CLIENTS && portalAud !== legacyAud
        ? [portalAud, legacyAud]
        : [portalAud];
    }

    const set = new Set<string>([
      this.resolvePortalAudience(PortalType.ADMINISTRATION),
      this.resolvePortalAudience(PortalType.INSTRUCTORS),
      this.resolvePortalAudience(PortalType.CLIENTS),
      this.config.get('JWT_AUDIENCE', { infer: true }),
    ]);
    return Array.from(set);
  }

  private buildShortName(fullName: string): string {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length <= 1) return parts[0] ?? fullName;
    return `${parts[0]} ${parts[parts.length - 1][0]}.`;
  }

  private generateAcademyId(): string {
    return `INF-ST-${this.crypto.generateNumericCode(6)}`;
  }

  private async issueSession(
    userId: string,
    meta: RequestMeta,
    mfaVerified: boolean,
    portalType: PortalType,
    deviceLabel?: string,
    existingFamilyId?: string,
  ): Promise<IssuedSession> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
          },
        },
        accountTier: { include: { entitlement: true } },
        kycRecord: {
          select: { status: true, verifiedAt: true, expiresAt: true },
        },
        fxboLink: {
          select: {
            fxboClientId: true,
            accountType: true,
            tradingAccountType: true,
            accountStatus: true,
            kycSyncStatus: true,
            lastSyncedAt: true,
          },
        },
      },
    });

    if (!isRoleAllowedInPortal(user.role.code, portalType)) {
      throw new AppException({
        code: 'AUTH_PORTAL_ROLE_MISMATCH',
        title: 'Portal Access Denied',
        detail: 'This account role cannot initiate a session in the requested portal.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const isStaffOrInstructor = portalType !== PortalType.CLIENTS;
    const ttlDays = isStaffOrInstructor
      ? this.config.get('REFRESH_TOKEN_TTL_DAYS_STAFF', { infer: true })
      : this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });

    const familyId = existingFamilyId ?? randomUUID();
    const rawRefreshToken = this.crypto.generateOpaqueToken(48);
    const tokenHash = this.crypto.hashToken(rawRefreshToken);
    const refreshExpiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        portalType,
        tokenHash,
        familyId,
        deviceLabel: deviceLabel ?? null,
        ipHash: this.crypto.hashContext(meta.ip),
        userAgentHash: this.crypto.hashContext(meta.userAgent),
        expiresAt: refreshExpiresAt,
      },
    });

    const payload: AccessTokenPayload = {
      sub: user.id,
      sid: familyId,
      role: user.role.code,
      portalType,
      tier: user.accountTier.code,
      tierRank: user.accountTier.rank,
      mfa: mfaVerified,
      requireMfa: user.role.requireMfa,
      recommendMfa: user.role.recommendMfa,
      type: 'access',
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
      expiresIn: this.config.get('JWT_ACCESS_TTL', { infer: true }),
      issuer: this.config.get('JWT_ISSUER', { infer: true }),
      audience: this.resolvePortalAudience(portalType),
    });

    const mfaSetupRequired =
      MANDATORY_MFA_ENFORCEMENT_ENABLED && user.role.requireMfa && !user.mfaEnabled;

    return {
      portalType,
      accessToken,
      refreshToken: rawRefreshToken,
      refreshExpiresAt,
      sessionId: familyId,
      recommendMfa: user.role.recommendMfa && !user.mfaEnabled,
      requireMfa: user.role.requireMfa,
      mfaSetupRequired,
      user: this.serializeSafeUser(user, portalType),
    };
  }

  private serializeSafeUser(
    user: {
      id: string;
      academyId: string;
      email: string;
      fullName: string;
      shortName: string;
      preferredLocale: string;
      preferredTheme: ThemeMode;
      status: UserStatus;
      certificateDisplayMode: string;
      emailVerifiedAt: Date | null;
      mfaEnabled: boolean;
      role: {
        code: string;
        nameAr: string;
        nameEn: string;
        requireMfa: boolean;
        recommendMfa: boolean;
        rolePermissions?: Array<{ permission: { code: string } }>;
      };
      accountTier: {
        code: AccountTierCode;
        nameAr: string;
        nameEn: string;
        rank: number;
        entitlement?: Record<string, unknown> | null;
      };
      kycRecord?: {
        status: string;
        verifiedAt: Date | null;
        expiresAt: Date | null;
      } | null;
      fxboLink?: {
        fxboClientId: string | null;
        accountType: string;
        tradingAccountType: string;
        accountStatus: string;
        kycSyncStatus: string | null;
        lastSyncedAt: Date | null;
      } | null;
    },
    portalType?: PortalType,
  ) {
    const permissions = user.role.rolePermissions?.map((rp) => rp.permission.code) ?? [];

    return {
      id: user.id,
      academyId: user.academyId,
      email: user.email,
      fullName: user.fullName,
      shortName: user.shortName,
      preferredLocale: user.preferredLocale,
      preferredTheme: user.preferredTheme,
      portalType: portalType ?? getDefaultPortalForRole(user.role.code) ?? PortalType.CLIENTS,
      status: user.status,
      certificateDisplayMode: user.certificateDisplayMode,
      emailVerified: Boolean(user.emailVerifiedAt),
      mfaEnabled: user.mfaEnabled,
      requireMfa: user.role.requireMfa,
      mfaSetupRequired:
        MANDATORY_MFA_ENFORCEMENT_ENABLED && user.role.requireMfa && !user.mfaEnabled,
      recommendMfa: user.role.recommendMfa && !user.mfaEnabled,
      roleCode: user.role.code,
      accountTierCode: user.accountTier.code,
      tierRank: user.accountTier.rank,
      permissions,
      role: {
        code: user.role.code,
        nameAr: user.role.nameAr,
        nameEn: user.role.nameEn,
        permissions,
      },
      accountTier: {
        code: user.accountTier.code,
        nameAr: user.accountTier.nameAr,
        nameEn: user.accountTier.nameEn,
        rank: user.accountTier.rank,
        entitlement: user.accountTier.entitlement ?? null,
      },
      kycStatus: user.kycRecord?.status ?? 'NOT_STARTED',
      fxboLink: user.fxboLink ?? null,
    };
  }

  async issueVerifiedSsoSession(
    userId: string,
    meta: RequestMeta,
    deviceLabel = 'fxbo-sso',
    portalType: PortalType = PortalType.CLIENTS,
  ): Promise<IssuedSession> {
    if (portalType !== PortalType.CLIENTS) {
      throw new AppException({
        code: 'AUTH_SSO_PORTAL_FORBIDDEN',
        title: 'SSO Restricted to Clients Portal',
        detail: 'External FXBO SSO is exclusively enabled for the Clients portal.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { role: true },
    });

    if (!isRoleAllowedInPortal(user.role.code, PortalType.CLIENTS)) {
      throw new AppException({
        code: 'AUTH_PORTAL_ACCESS_DENIED',
        title: 'Portal Access Denied',
        detail: 'Staff and instructor accounts cannot authenticate via external client SSO.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.LOCKED) {
      throw new AppException({
        code: 'AUTH_ACCOUNT_DISABLED',
        title: 'Account Unavailable',
        detail: 'This account is suspended or locked and cannot start an SSO session.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    // Never allow passwordless external SSO to bypass enabled 2FA.
    if (user.mfaEnabled) {
      throw new AppException({
        code: 'AUTH_MFA_REQUIRED_FOR_SSO',
        title: 'Additional Verification Required',
        detail: 'Accounts with 2FA enabled must sign in via the Academy MFA login flow.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return this.issueSession(user.id, meta, false, PortalType.CLIENTS, deviceLabel);
  }

  async register(dto: RegisterDto, meta: RequestMeta, requestedPortal: PortalType = PortalType.CLIENTS) {
    if (!getPortalConfig(requestedPortal).allowSelfRegistration) {
      throw new AppException({
        code: 'PORTAL_REGISTRATION_DISABLED',
        title: 'Registration Disabled',
        detail:
          'Open registration is strictly disabled for Administration and Instructors portals. Accounts are provisioned by Academy Administration.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });
    if (existing) {
      throw new AppException({
        code: 'AUTH_EMAIL_IN_USE',
        title: 'Registration Error',
        detail: 'An account with this email address already exists.',
        status: HttpStatus.CONFLICT,
      });
    }

    const [studentRole, freeTier] = await Promise.all([
      this.prisma.role.findUniqueOrThrow({ where: { code: 'STUDENT' } }),
      this.prisma.accountTier.findUniqueOrThrow({ where: { code: AccountTierCode.ACADEMY_FREE } }),
    ]);

    const passwordHash = await this.crypto.hashPassword(dto.password);
    const verifyRawToken = this.crypto.generateOpaqueToken(32);
    const verifyTokenHash = this.crypto.hashToken(verifyRawToken);

    const user = await this.prisma.user.create({
      data: {
        academyId: this.generateAcademyId(),
        email: dto.email,
        passwordHash,
        fullName: dto.fullName,
        shortName: this.buildShortName(dto.fullName),
        preferredLocale: dto.preferredLocale ?? 'ar',
        preferredTheme: ThemeMode.DARK,
        certificateDisplayMode:
          dto.certificateDisplayMode === 'FIRST_NAME_INITIAL'
            ? CertificateDisplayMode.FIRST_NAME_INITIAL
            : CertificateDisplayMode.FULL_NAME,
        status: UserStatus.ACTIVE,
        roleId: studentRole.id,
        accountTierId: freeTier.id,
        tierSource: TierSource.SYSTEM_DEFAULT,
        fxboLink: { create: {} },
        kycRecord: { create: {} },
        emailVerificationTokens: {
          create: {
            tokenHash: verifyTokenHash,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        },
      },
    });

    await this.auditLog.record({
      actorId: user.id,
      actorRoleCode: 'STUDENT',
      action: 'AUTH_REGISTER',
      entityType: 'user',
      entityId: user.id,
      severity: SecuritySeverity.LOW,
      metadata: { portalType: PortalType.CLIENTS },
      ipHash: this.crypto.hashContext(meta.ip),
      userAgentHash: this.crypto.hashContext(meta.userAgent),
      requestId: meta.requestId,
    });

    const session = await this.issueSession(user.id, meta, false, PortalType.CLIENTS);
    const nodeEnv = this.config.get('NODE_ENV', { infer: true }) ?? process.env.NODE_ENV;
    const isDevOrTest =
      process.env.NODE_ENV !== 'production' && (nodeEnv === 'development' || nodeEnv === 'test');

    return {
      session,
      verificationRequired: true,
      ...(isDevOrTest ? { devEmailVerificationToken: verifyRawToken } : {}),
    };
  }

  async login(
    dto: LoginDto,
    meta: RequestMeta,
    requestedPortal?: PortalType,
  ): Promise<
    | { mfaRequired: true; mfaChallengeToken: string; recommendMfa: false; portalType: PortalType }
    | { mfaRequired: false; session: IssuedSession }
  > {
    const lookupEmail = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email: lookupEmail },
      include: { role: true },
    });

    if (!user) {
      // Constant-work deterrent against user-enumeration timing probes.
      await this.crypto.hashPassword('timing-mitigation-dummy-password');
      throw new AppException({
        code: 'AUTH_INVALID_CREDENTIALS',
        title: 'Invalid Credentials',
        detail: 'Email or password is incorrect.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new AppException({
        code: 'AUTH_ACCOUNT_LOCKED',
        title: 'Account Temporarily Locked',
        detail: 'Too many failed attempts. Please try again later.',
        status: HttpStatus.TOO_MANY_REQUESTS,
      });
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new AppException({
        code: 'AUTH_ACCOUNT_SUSPENDED',
        title: 'Account Suspended',
        detail: 'This account is currently suspended.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const passwordValid = await this.crypto.verifyPassword(user.passwordHash, dto.password);
    if (!passwordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGINS;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: shouldLock ? 0 : nextAttempts,
          lockedUntil: shouldLock
            ? new Date(Date.now() + LOCK_DURATION_MINUTES * 60 * 1000)
            : null,
        },
      });

      await this.auditLog.record({
        actorId: user.id,
        actorRoleCode: user.role.code,
        action: shouldLock ? 'AUTH_LOGIN_LOCKED' : 'AUTH_LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
        severity: shouldLock ? SecuritySeverity.HIGH : SecuritySeverity.MEDIUM,
        metadata: { requestedPortal: requestedPortal ?? null },
        ipHash: this.crypto.hashContext(meta.ip),
        userAgentHash: this.crypto.hashContext(meta.userAgent),
        requestId: meta.requestId,
      });

      throw new AppException({
        code: 'AUTH_INVALID_CREDENTIALS',
        title: 'Invalid Credentials',
        detail: 'Email or password is incorrect.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const targetPortal =
      requestedPortal ?? getDefaultPortalForRole(user.role.code) ?? PortalType.CLIENTS;

    if (!isRoleAllowedInPortal(user.role.code, targetPortal)) {
      await this.auditLog.record({
        actorId: user.id,
        actorRoleCode: user.role.code,
        action: 'AUTH_CROSS_PORTAL_LOGIN_DENIED',
        entityType: 'user',
        entityId: user.id,
        severity: SecuritySeverity.HIGH,
        metadata: { requestedPortal: targetPortal, roleCode: user.role.code },
        ipHash: this.crypto.hashContext(meta.ip),
        userAgentHash: this.crypto.hashContext(meta.userAgent),
        requestId: meta.requestId,
      });
      throw new AppException({
        code: 'AUTH_PORTAL_ACCESS_DENIED',
        title: 'Portal Login Restricted',
        detail: 'This account is not permitted to sign in through this portal.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    if (user.mfaEnabled) {
      const challengePayload: MfaChallengePayload = {
        sub: user.id,
        portalType: targetPortal,
        purpose: 'mfa_login_challenge',
        clientMode: meta.clientMode,
      };
      const mfaChallengeToken = await this.jwtService.signAsync(challengePayload, {
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
        expiresIn: '5m',
        issuer: this.config.get('JWT_ISSUER', { infer: true }),
        audience: this.resolvePortalAudience(targetPortal),
      });

      return {
        mfaRequired: true,
        mfaChallengeToken,
        recommendMfa: false,
        portalType: targetPortal,
      };
    }

    // Mandatory-2FA roles (SUPER_ADMIN / ACADEMY_MANAGER) receive a pre-MFA session (mfa=false)
    // strictly gated by MfaEnforcedGuard until /2fa/setup + /2fa/enable is completed.
    const session = await this.issueSession(user.id, meta, false, targetPortal, dto.deviceLabel);

    await this.auditLog.record({
      actorId: user.id,
      actorRoleCode: user.role.code,
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'user',
      entityId: user.id,
      severity: SecuritySeverity.LOW,
      metadata: {
        portalType: targetPortal,
        mfaSetupRequired: session.mfaSetupRequired,
        recommendMfa: session.recommendMfa,
        clientMode: meta.clientMode,
      },
      ipHash: this.crypto.hashContext(meta.ip),
      userAgentHash: this.crypto.hashContext(meta.userAgent),
      requestId: meta.requestId,
    });

    return {
      mfaRequired: false,
      session,
    };
  }

  async verifyMfaLogin(
    dto: VerifyMfaLoginDto,
    meta: RequestMeta,
    expectedPortal?: PortalType,
  ): Promise<IssuedSession> {
    const audiences = this.resolveChallengeAudiences(expectedPortal);
    let payload: MfaChallengePayload;
    try {
      payload = await this.jwtService.verifyAsync<MfaChallengePayload>(dto.mfaChallengeToken, {
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
        issuer: this.config.get('JWT_ISSUER', { infer: true }),
        audience: audiences.length === 1 ? audiences[0] : (audiences as [string, ...string[]]),
      });
    } catch {
      throw new AppException({
        code: 'AUTH_MFA_CHALLENGE_INVALID',
        title: 'MFA Challenge Expired',
        detail: 'The two-factor verification challenge is invalid, expired, or belongs to another portal.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    if (payload.purpose !== 'mfa_login_challenge' || !payload.sub) {
      throw new AppException({
        code: 'AUTH_MFA_CHALLENGE_INVALID',
        title: 'Invalid MFA Challenge',
        detail: 'Invalid verification challenge token.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { role: true },
    });

    if (!user || !user.mfaEnabled || !user.mfaSecretEncrypted) {
      throw new AppException({
        code: 'AUTH_MFA_NOT_ENABLED',
        title: 'MFA Unavailable',
        detail: 'Two-factor authentication is not active for this account.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const portalType =
      payload.portalType ?? expectedPortal ?? getDefaultPortalForRole(user.role.code) ?? PortalType.CLIENTS;

    if (
      (expectedPortal && portalType !== expectedPortal) ||
      !isRoleAllowedInPortal(user.role.code, portalType)
    ) {
      throw new AppException({
        code: 'PORTAL_ISOLATION_VIOLATION',
        title: 'Portal Boundary Violation',
        detail: 'MFA challenge does not match the target portal.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const verified = await this.verifyTotpOrRecovery(user, dto.code);
    if (!verified) {
      await this.auditLog.record({
        actorId: user.id,
        actorRoleCode: user.role.code,
        action: 'AUTH_MFA_VERIFY_FAILED',
        entityType: 'user',
        entityId: user.id,
        severity: SecuritySeverity.MEDIUM,
        metadata: { portalType },
        ipHash: this.crypto.hashContext(meta.ip),
        userAgentHash: this.crypto.hashContext(meta.userAgent),
        requestId: meta.requestId,
      });
      throw new AppException({
        code: 'AUTH_MFA_CODE_INVALID',
        title: 'Invalid Verification Code',
        detail: 'The provided verification code is invalid.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    return this.issueSession(
      user.id,
      { ...meta, clientMode: dto.clientMode ?? payload.clientMode },
      true,
      portalType,
      dto.deviceLabel,
    );
  }

  /**
   * Step-up live 6-digit TOTP verification for sensitive operations (e.g. encrypted backup restore).
   * Single-use recovery codes are intentionally NOT accepted for step-up administrative actions.
   */
  async verifyStepUpTotp(userId: string, totpCode: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, mfaEnabled: true, mfaSecretEncrypted: true },
    });

    if (!user || !user.mfaEnabled || !user.mfaSecretEncrypted) {
      throw new AppException({
        code: 'AUTH_STEP_UP_MFA_REQUIRED',
        title: '2FA Verification Required',
        detail: 'An active TOTP 2FA configuration is required before executing this privileged action.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const normalized = totpCode.trim();
    const secret = this.crypto.decryptSecret(user.mfaSecretEncrypted);
    const valid = /^\d{6}$/.test(normalized) && authenticator.verify({ token: normalized, secret });

    if (!valid) {
      throw new AppException({
        code: 'AUTH_STEP_UP_TOTP_INVALID',
        title: 'Step-Up Verification Failed',
        detail: 'The provided 6-digit TOTP code is invalid or expired.',
        status: HttpStatus.FORBIDDEN,
      });
    }
  }

  private async verifyTotpOrRecovery(
    user: { id: string; mfaSecretEncrypted: string | null; mfaRecoveryCodesHash: string[] },
    code: string,
  ): Promise<boolean> {
    if (!user.mfaSecretEncrypted) return false;
    const normalized = code.trim().toUpperCase();

    if (/^\d{6}$/.test(normalized)) {
      const secret = this.crypto.decryptSecret(user.mfaSecretEncrypted);
      return authenticator.verify({ token: normalized, secret });
    }

    // Recovery code check (single-use atomic removal with row lock).
    const candidateHash = this.crypto.hashToken(normalized);

    return this.prisma.$transaction(async (tx) => {
      const lockedUsers = await tx.$queryRaw<Array<{ mfa_recovery_codes_hash: string[] }>>`
        SELECT "mfa_recovery_codes_hash" FROM "users" WHERE id = ${user.id}::uuid FOR UPDATE
      `;
      const currentHashes = lockedUsers[0]?.mfa_recovery_codes_hash ?? [];
      const matchIndex = currentHashes.findIndex((hash) =>
        this.crypto.constantTimeEqual(hash, candidateHash),
      );
      if (matchIndex === -1) return false;

      const remaining = currentHashes.filter((_, idx) => idx !== matchIndex);
      await tx.user.update({
        where: { id: user.id },
        data: { mfaRecoveryCodesHash: remaining },
      });
      return true;
    });
  }

  async refresh(
    rawRefreshToken: string,
    meta: RequestMeta,
    expectedPortal?: PortalType,
  ): Promise<IssuedSession> {
    if (!rawRefreshToken) {
      throw new AppException({
        code: 'AUTH_REFRESH_MISSING',
        title: 'Refresh Token Missing',
        detail: 'A valid refresh token is required.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const tokenHash = this.crypto.hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            role: {
              include: { rolePermissions: { include: { permission: true } } },
            },
            accountTier: { include: { entitlement: true } },
            kycRecord: {
              select: { status: true, verifiedAt: true, expiresAt: true },
            },
            fxboLink: {
              select: {
                fxboClientId: true,
                accountType: true,
                tradingAccountType: true,
                accountStatus: true,
                kycSyncStatus: true,
                lastSyncedAt: true,
              },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new AppException({
        code: 'AUTH_REFRESH_INVALID',
        title: 'Invalid Refresh Token',
        detail: 'The refresh token is invalid.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    if (expectedPortal && existing.portalType !== expectedPortal) {
      await this.auditLog.record({
        actorId: existing.userId,
        actorRoleCode: existing.user.role.code,
        action: 'AUTH_REFRESH_PORTAL_MISMATCH',
        entityType: 'refresh_token_family',
        entityId: existing.familyId,
        severity: SecuritySeverity.HIGH,
        metadata: { tokenPortal: existing.portalType, expectedPortal },
        ipHash: this.crypto.hashContext(meta.ip),
        userAgentHash: this.crypto.hashContext(meta.userAgent),
        requestId: meta.requestId,
      });
      throw new AppException({
        code: 'AUTH_REFRESH_PORTAL_MISMATCH',
        title: 'Portal Session Mismatch',
        detail: 'Refresh token does not belong to the requested portal.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    if (!isRoleAllowedInPortal(existing.user.role.code, existing.portalType)) {
      throw new AppException({
        code: 'PORTAL_ISOLATION_VIOLATION',
        title: 'Portal Access Denied',
        detail: 'Account role is no longer authorized for this portal.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    // REUSE DETECTION: If a revoked/rotated token is presented again, revoke the ENTIRE family!
    if (existing.revokedAt !== null || existing.replacedById !== null) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'REUSE_DETECTED' },
      });

      await this.auditLog.record({
        actorId: existing.userId,
        actorRoleCode: existing.user.role.code,
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        entityType: 'refresh_token_family',
        entityId: existing.familyId,
        severity: SecuritySeverity.CRITICAL,
        reason: 'Previously rotated refresh token reused; entire session family revoked.',
        metadata: { portalType: existing.portalType },
        ipHash: this.crypto.hashContext(meta.ip),
        userAgentHash: this.crypto.hashContext(meta.userAgent),
        requestId: meta.requestId,
      });

      throw new AppException({
        code: 'AUTH_TOKEN_REUSE_DETECTED',
        title: 'Session Security Alert',
        detail: 'Suspicious token reuse detected. All sessions in this chain have been revoked.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    if (existing.expiresAt <= new Date()) {
      await this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date(), revokedReason: 'EXPIRED' },
      });
      throw new AppException({
        code: 'AUTH_REFRESH_EXPIRED',
        title: 'Refresh Token Expired',
        detail: 'Please sign in again.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    if (existing.user.status === UserStatus.SUSPENDED || existing.user.status === UserStatus.LOCKED) {
      throw new AppException({
        code: 'AUTH_ACCOUNT_RESTRICTED',
        title: 'Account Restricted',
        detail: 'This account is currently suspended or locked.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const portalType = existing.portalType;
    const isStaffOrInstructor = portalType !== PortalType.CLIENTS;
    const ttlDays = isStaffOrInstructor
      ? this.config.get('REFRESH_TOKEN_TTL_DAYS_STAFF', { infer: true })
      : this.config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });
    const nextRawRefresh = this.crypto.generateOpaqueToken(48);
    const nextTokenHash = this.crypto.hashToken(nextRawRefresh);
    const nextExpiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    const REUSE_RACE_ERR = 'REFRESH_TOKEN_CONCURRENT_REUSE';
    try {
      await this.prisma.$transaction(async (tx) => {
        const nextToken = await tx.refreshToken.create({
          data: {
            userId: existing.userId,
            portalType,
            tokenHash: nextTokenHash,
            familyId: existing.familyId,
            deviceLabel: existing.deviceLabel,
            ipHash: this.crypto.hashContext(meta.ip),
            userAgentHash: this.crypto.hashContext(meta.userAgent),
            expiresAt: nextExpiresAt,
          },
        });

        const rotated = await tx.refreshToken.updateMany({
          where: {
            id: existing.id,
            revokedAt: null,
            replacedById: null,
          },
          data: {
            revokedAt: new Date(),
            revokedReason: 'ROTATED',
            replacedById: nextToken.id,
          },
        });

        if (rotated.count !== 1) {
          throw new Error(REUSE_RACE_ERR);
        }
      });
    } catch (error) {
      if (error instanceof Error && error.message === REUSE_RACE_ERR) {
        await this.prisma.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: 'REUSE_DETECTED' },
        });

        await this.auditLog.record({
          actorId: existing.userId,
          actorRoleCode: existing.user.role.code,
          action: 'AUTH_REFRESH_REUSE_DETECTED',
          entityType: 'refresh_token_family',
          entityId: existing.familyId,
          severity: SecuritySeverity.CRITICAL,
          reason: 'Concurrent refresh token rotation race detected; entire session family revoked.',
          metadata: { portalType: existing.portalType },
          ipHash: this.crypto.hashContext(meta.ip),
          userAgentHash: this.crypto.hashContext(meta.userAgent),
          requestId: meta.requestId,
        });

        throw new AppException({
          code: 'AUTH_TOKEN_REUSE_DETECTED',
          title: 'Session Security Alert',
          detail: 'Suspicious token reuse detected. All sessions in this chain have been revoked.',
          status: HttpStatus.UNAUTHORIZED,
        });
      }
      throw error;
    }

    const payload: AccessTokenPayload = {
      sub: existing.user.id,
      sid: existing.familyId,
      role: existing.user.role.code,
      portalType,
      tier: existing.user.accountTier.code,
      tierRank: existing.user.accountTier.rank,
      mfa: existing.user.mfaEnabled,
      requireMfa: existing.user.role.requireMfa,
      recommendMfa: existing.user.role.recommendMfa,
      type: 'access',
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
      expiresIn: this.config.get('JWT_ACCESS_TTL', { infer: true }),
      issuer: this.config.get('JWT_ISSUER', { infer: true }),
      audience: this.resolvePortalAudience(portalType),
    });

    return {
      portalType,
      accessToken,
      refreshToken: nextRawRefresh,
      refreshExpiresAt: nextExpiresAt,
      sessionId: existing.familyId,
      recommendMfa: existing.user.role.recommendMfa && !existing.user.mfaEnabled,
      requireMfa: existing.user.role.requireMfa,
      mfaSetupRequired:
        MANDATORY_MFA_ENFORCEMENT_ENABLED &&
        existing.user.role.requireMfa &&
        !existing.user.mfaEnabled,
      user: this.serializeSafeUser(existing.user, portalType),
    };
  }

  async logout(user: AuthenticatedUser): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        userId: user.userId,
        familyId: user.sessionId,
        portalType: user.portalType,
        revokedAt: null,
      },
      data: { revokedAt: new Date(), revokedReason: 'USER_LOGOUT' },
    });
  }

  async logoutAll(user: AuthenticatedUser, meta: RequestMeta, scopePortalOnly = false): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        userId: user.userId,
        ...(scopePortalOnly ? { portalType: user.portalType } : {}),
        revokedAt: null,
      },
      data: { revokedAt: new Date(), revokedReason: 'USER_LOGOUT_ALL' },
    });
    await this.auditLog.record({
      actorId: user.userId,
      actorRoleCode: user.roleCode,
      action: 'AUTH_LOGOUT_ALL',
      entityType: 'user',
      entityId: user.userId,
      severity: SecuritySeverity.MEDIUM,
      metadata: { portalType: scopePortalOnly ? user.portalType : 'ALL' },
      ipHash: this.crypto.hashContext(meta.ip),
      userAgentHash: this.crypto.hashContext(meta.userAgent),
      requestId: meta.requestId,
    });
  }

  async getMe(userId: string, activePortal?: PortalType) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
          },
        },
        accountTier: { include: { entitlement: true } },
        kycRecord: {
          select: { status: true, verifiedAt: true, expiresAt: true },
        },
        fxboLink: {
          select: {
            fxboClientId: true,
            accountType: true,
            tradingAccountType: true,
            accountStatus: true,
            kycSyncStatus: true,
            lastSyncedAt: true,
          },
        },
      },
    });
    return this.serializeSafeUser(user, activePortal);
  }

  async verifyEmail(rawToken: string) {
    const tokenHash = this.crypto.hashToken(rawToken);
    const record = await this.prisma.emailVerificationToken.findUnique({ where: { tokenHash } });
    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new AppException({
        code: 'AUTH_VERIFY_TOKEN_INVALID',
        title: 'Invalid Verification Link',
        detail: 'The verification token is invalid or expired.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      }),
    ]);

    return { verified: true };
  }

  async resendVerification(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerifiedAt) {
      return { sent: true };
    }

    const rawToken = this.crypto.generateOpaqueToken(32);
    const tokenHash = this.crypto.hashToken(rawToken);
    await this.prisma.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    const nodeEnv = this.config.get('NODE_ENV', { infer: true }) ?? process.env.NODE_ENV;
    const isDevOrTest =
      process.env.NODE_ENV !== 'production' && (nodeEnv === 'development' || nodeEnv === 'test');
    return {
      sent: true,
      ...(isDevOrTest ? { devEmailVerificationToken: rawToken } : {}),
    };
  }

  async forgotPassword(email: string, meta: RequestMeta) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      return { requested: true };
    }

    const rawToken = this.crypto.generateOpaqueToken(32);
    const tokenHash = this.crypto.hashToken(rawToken);
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        requestedIpHash: this.crypto.hashContext(meta.ip),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    await this.auditLog.record({
      actorId: user.id,
      action: 'AUTH_PASSWORD_RESET_REQUESTED',
      entityType: 'user',
      entityId: user.id,
      severity: SecuritySeverity.MEDIUM,
      ipHash: this.crypto.hashContext(meta.ip),
      userAgentHash: this.crypto.hashContext(meta.userAgent),
      requestId: meta.requestId,
    });

    const nodeEnv = this.config.get('NODE_ENV', { infer: true }) ?? process.env.NODE_ENV;
    const isDevOrTest =
      process.env.NODE_ENV !== 'production' && (nodeEnv === 'development' || nodeEnv === 'test');
    return {
      requested: true,
      ...(isDevOrTest ? { devPasswordResetToken: rawToken } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto, meta: RequestMeta) {
    const tokenHash = this.crypto.hashToken(dto.token);
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!record || record.usedAt || record.expiresAt <= new Date()) {
      throw new AppException({
        code: 'AUTH_RESET_TOKEN_INVALID',
        title: 'Invalid Reset Link',
        detail: 'The password reset token is invalid or expired.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const newHash = await this.crypto.hashPassword(dto.newPassword);
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash: newHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'PASSWORD_RESET' },
      }),
    ]);

    await this.auditLog.record({
      actorId: record.userId,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      entityType: 'user',
      entityId: record.userId,
      severity: SecuritySeverity.HIGH,
      ipHash: this.crypto.hashContext(meta.ip),
      userAgentHash: this.crypto.hashContext(meta.userAgent),
      requestId: meta.requestId,
    });

    return { reset: true };
  }

  async changePassword(user: AuthenticatedUser, dto: ChangePasswordDto, meta: RequestMeta) {
    if (dto.newPassword === dto.currentPassword) {
      throw new AppException({
        code: 'AUTH_PASSWORD_SAME_AS_CURRENT',
        title: 'Invalid New Password',
        detail: 'New password must be different from your current password.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const dbUser = await this.prisma.user.findUniqueOrThrow({ where: { id: user.userId } });
    const currentValid = await this.crypto.verifyPassword(dbUser.passwordHash, dto.currentPassword);
    if (!currentValid) {
      throw new AppException({
        code: 'AUTH_INVALID_CREDENTIALS',
        title: 'Invalid Password',
        detail: 'Current password is incorrect.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const newHash = await this.crypto.hashPassword(dto.newPassword);
    const revoked = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.userId },
        data: { passwordHash: newHash, failedLoginAttempts: 0, lockedUntil: null },
      });

      return tx.refreshToken.updateMany({
        where: {
          userId: user.userId,
          revokedAt: null,
          ...(user.sessionId ? { familyId: { not: user.sessionId } } : {}),
        },
        data: { revokedAt: new Date(), revokedReason: 'PASSWORD_CHANGED' },
      });
    });

    await this.auditLog.record({
      actorId: user.userId,
      actorRoleCode: user.roleCode,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'user',
      entityId: user.userId,
      severity: SecuritySeverity.MEDIUM,
      metadata: {
        portalType: user.portalType,
        revokedOtherSessions: revoked.count,
      },
      ipHash: this.crypto.hashContext(meta.ip),
      userAgentHash: this.crypto.hashContext(meta.userAgent),
      requestId: meta.requestId,
    });

    return { changed: true, revokedOtherSessions: revoked.count };
  }

  async setupMfa(user: AuthenticatedUser) {
    const dbUser = await this.prisma.user.findUniqueOrThrow({ where: { id: user.userId } });
    if (dbUser.mfaEnabled) {
      throw new AppException({
        code: 'AUTH_MFA_ALREADY_ENABLED',
        title: '2FA Already Enabled',
        detail: 'Two-factor authentication is already enabled on this account.',
        status: HttpStatus.CONFLICT,
      });
    }

    const secret = authenticator.generateSecret(20);
    const encrypted = this.crypto.encryptSecret(secret);
    const issuer = this.config.get('TOTP_ISSUER', { infer: true });
    const otpauthUrl = authenticator.keyuri(dbUser.email, issuer, secret);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

    await this.prisma.user.update({
      where: { id: dbUser.id },
      data: { mfaSecretEncrypted: encrypted },
    });

    return {
      otpauthUrl,
      qrCodeDataUrl,
      manualEntryKey: secret,
    };
  }

  async enableMfa(user: AuthenticatedUser, totpCode: string, meta: RequestMeta): Promise<{
    enabled: true;
    recoveryCodes: string[];
    session: IssuedSession;
  }> {
    const dbUser = await this.prisma.user.findUniqueOrThrow({ where: { id: user.userId } });
    if (!dbUser.mfaSecretEncrypted) {
      throw new AppException({
        code: 'AUTH_MFA_SETUP_REQUIRED',
        title: 'Setup Required',
        detail: 'Run 2FA setup before attempting to enable it.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const secret = this.crypto.decryptSecret(dbUser.mfaSecretEncrypted);
    const isValid = authenticator.verify({ token: totpCode.trim(), secret });
    if (!isValid) {
      throw new AppException({
        code: 'AUTH_MFA_CODE_INVALID',
        title: 'Invalid TOTP Code',
        detail: 'The 6-digit verification code is incorrect.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const recoveryCodes = Array.from({ length: 10 }, () => this.crypto.generateNumericCode(10));
    const recoveryCodesHash = recoveryCodes.map((code) => this.crypto.hashToken(code));

    await this.prisma.user.update({
      where: { id: dbUser.id },
      data: { mfaEnabled: true, mfaRecoveryCodesHash: recoveryCodesHash },
    });

    await this.auditLog.record({
      actorId: user.userId,
      actorRoleCode: user.roleCode,
      action: 'AUTH_MFA_ENABLED',
      entityType: 'user',
      entityId: user.userId,
      severity: SecuritySeverity.HIGH,
      metadata: { portalType: user.portalType },
      ipHash: this.crypto.hashContext(meta.ip),
      userAgentHash: this.crypto.hashContext(meta.userAgent),
      requestId: meta.requestId,
    });

    const session = await this.issueSession(
      user.userId,
      meta,
      true,
      user.portalType,
      undefined,
      user.sessionId,
    );

    return {
      enabled: true,
      recoveryCodes,
      session,
    };
  }

  async disableMfa(user: AuthenticatedUser, dto: DisableMfaDto, meta: RequestMeta) {
    if (MANDATORY_MFA_ENFORCEMENT_ENABLED && user.requireMfa) {
      throw new AppException({
        code: 'AUTH_MFA_MANDATORY',
        title: 'Cannot Disable Mandatory 2FA',
        detail: 'Two-factor authentication is mandatory for your role and cannot be disabled.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const dbUser = await this.prisma.user.findUniqueOrThrow({ where: { id: user.userId } });
    const passwordOk = await this.crypto.verifyPassword(dbUser.passwordHash, dto.currentPassword);
    if (!passwordOk || !dbUser.mfaEnabled || !dbUser.mfaSecretEncrypted) {
      throw new AppException({
        code: 'AUTH_INVALID_CREDENTIALS',
        title: 'Verification Failed',
        detail: 'Invalid password or 2FA is not currently enabled.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const secret = this.crypto.decryptSecret(dbUser.mfaSecretEncrypted);
    if (!authenticator.verify({ token: dto.code.trim(), secret })) {
      throw new AppException({
        code: 'AUTH_MFA_CODE_INVALID',
        title: 'Invalid TOTP Code',
        detail: 'The 6-digit verification code is incorrect.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    await this.prisma.user.update({
      where: { id: dbUser.id },
      data: { mfaEnabled: false, mfaSecretEncrypted: null, mfaRecoveryCodesHash: [] },
    });

    await this.auditLog.record({
      actorId: user.userId,
      actorRoleCode: user.roleCode,
      action: 'AUTH_MFA_DISABLED',
      entityType: 'user',
      entityId: user.userId,
      severity: SecuritySeverity.HIGH,
      metadata: { portalType: user.portalType },
      ipHash: this.crypto.hashContext(meta.ip),
      userAgentHash: this.crypto.hashContext(meta.userAgent),
      requestId: meta.requestId,
    });

    return { disabled: true };
  }
}
