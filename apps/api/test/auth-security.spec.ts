import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AccountTierCode, PortalType, ThemeMode, UserStatus } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { AppException } from '../src/common/exceptions/app.exception';
import { AuthService } from '../src/modules/auth/auth.service';
import { MANDATORY_MFA_ENFORCEMENT_ENABLED } from '../src/modules/auth/constants/portal.constants';
import { validateEnv } from '../src/config/env.schema';

describe('Env Validation & Auth Security', () => {
  const testConfig = {
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_ACCESS_TTL: '15m',
    JWT_ISSUER: 'infinox-academy-api',
    JWT_AUDIENCE: 'infinox-academy-clients',
    REFRESH_TOKEN_TTL_DAYS: 14,
    REFRESH_TOKEN_TTL_DAYS_STAFF: 7,
    HASH_PEPPER_SECRET: randomBytes(32).toString('hex'),
    MFA_ENCRYPTION_KEY_HEX: randomBytes(32).toString('hex'),
    TOTP_ISSUER: 'INFINOX Trading Academy',
  };

  const configService = new ConfigService(testConfig) as unknown as ConfigService<any, true>;

  it('rejects mock/sandbox settings in production env (Fail-Fast)', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        CORS_ALLOWED_ORIGINS: 'https://academy.infinox.com',
        DATABASE_URL: 'postgresql://user:pass@db:5432/infinox',
        REDIS_URL: 'rediss://redis:6379',
        JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
        HASH_PEPPER_SECRET: randomBytes(32).toString('hex'),
        MFA_ENCRYPTION_KEY_HEX: randomBytes(32).toString('hex'),
        FXBO_ADAPTER_MODE: 'sandbox_contract',
        VIDEO_PROVIDER_MODE: 'hls_aes_128',
        EMAIL_PROVIDER_MODE: 'ses',
      }),
    ).toThrow(/sandbox_contract/i);
  });

  it('hashes passwords with Argon2id and encrypts/decrypts TOTP secrets via AES-256-GCM', async () => {
    const crypto = new CryptoService(configService);
    const hash = await crypto.hashPassword('Str0ng!Passw0rd');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await crypto.verifyPassword(hash, 'Str0ng!Passw0rd')).toBe(true);
    expect(await crypto.verifyPassword(hash, 'WrongPass!')).toBe(false);

    const encrypted = crypto.encryptSecret('JBSWY3DPEHPK3PXP');
    expect(encrypted).not.toContain('JBSWY3DPEHPK3PXP');
    expect(crypto.decryptSecret(encrypted)).toBe('JBSWY3DPEHPK3PXP');
  });

  it('detects refresh token reuse and revokes entire session family', async () => {
    const crypto = new CryptoService(configService);
    const auditRecord = jest.fn().mockResolvedValue(undefined);
    const updateMany = jest.fn().mockResolvedValue({ count: 3 });

    const prismaMock = {
      refreshToken: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'tok-old',
          userId: 'usr-1',
          familyId: 'fam-1',
          revokedAt: new Date(Date.now() - 60_000),
          replacedById: 'tok-new',
          expiresAt: new Date(Date.now() + 60_000),
          user: {
            id: 'usr-1',
            status: UserStatus.ACTIVE,
            role: { code: 'STUDENT', requireMfa: false, recommendMfa: false, rolePermissions: [] },
            accountTier: { code: AccountTierCode.ACADEMY_FREE, rank: 1 },
          },
        }),
        updateMany,
      },
    };

    const service = new AuthService(
      prismaMock as any,
      new JwtService({}),
      crypto,
      { record: auditRecord } as any,
      configService,
    );

    await expect(
      service.refresh('reused-refresh-token-value', {
        ip: '127.0.0.1',
        userAgent: 'jest',
        clientMode: 'mobile',
      }),
    ).rejects.toMatchObject({
      code: 'AUTH_TOKEN_REUSE_DETECTED',
    });

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { familyId: 'fam-1', revokedAt: null },
      }),
    );
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        severity: 'CRITICAL',
      }),
    );
  });

  it('flags mfaSetupRequired for SUPER_ADMIN and recommendMfa for INSTRUCTOR on login', async () => {
    const crypto = new CryptoService(configService);
    const passwordHash = await crypto.hashPassword('Str0ng!Passw0rd');

    const buildPrismaForRole = (role: {
      code: string;
      requireMfa: boolean;
      recommendMfa: boolean;
    }) => ({
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'usr-role',
          passwordHash,
          status: UserStatus.ACTIVE,
          failedLoginAttempts: 0,
          lockedUntil: null,
          mfaEnabled: false,
          role,
        }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'usr-role',
          academyId: 'INF-ST-0001',
          email: 'staff@infinox.example',
          fullName: 'Staff User',
          shortName: 'Staff U.',
          preferredLocale: 'ar',
          status: UserStatus.ACTIVE,
          certificateDisplayMode: 'FULL_NAME',
          emailVerifiedAt: new Date(),
          mfaEnabled: false,
          role: {
            ...role,
            nameAr: role.code,
            nameEn: role.code,
            rolePermissions: [],
          },
          accountTier: {
            code: AccountTierCode.VIP_CLIENT,
            nameAr: 'VIP',
            nameEn: 'VIP',
            rank: 4,
            entitlement: null,
          },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      refreshToken: {
        create: jest.fn().mockResolvedValue({ id: 'rt-1' }),
      },
    });

    // 1. SUPER_ADMIN -> requireMfa remains metadata; mfaSetupRequired follows MANDATORY_MFA_ENFORCEMENT_ENABLED
    const adminService = new AuthService(
      buildPrismaForRole({ code: 'SUPER_ADMIN', requireMfa: true, recommendMfa: true }) as any,
      new JwtService({}),
      crypto,
      { record: jest.fn().mockResolvedValue(undefined) } as any,
      configService,
    );
    const adminLogin = await adminService.login(
      { email: 'admin@infinox.example', password: 'Str0ng!Passw0rd' },
      { clientMode: 'mobile' },
    );
    expect(adminLogin.mfaRequired).toBe(false);
    if (!adminLogin.mfaRequired) {
      expect(adminLogin.session.requireMfa).toBe(true);
      expect(adminLogin.session.mfaSetupRequired).toBe(MANDATORY_MFA_ENFORCEMENT_ENABLED);
    }

    // 2. INSTRUCTOR -> recommendMfa = true, mfaSetupRequired = false
    const instructorService = new AuthService(
      buildPrismaForRole({ code: 'INSTRUCTOR', requireMfa: false, recommendMfa: true }) as any,
      new JwtService({}),
      crypto,
      { record: jest.fn().mockResolvedValue(undefined) } as any,
      configService,
    );
    const instructorLogin = await instructorService.login(
      { email: 'instructor@infinox.example', password: 'Str0ng!Passw0rd' },
      { clientMode: 'mobile' },
    );
    expect(instructorLogin.mfaRequired).toBe(false);
    if (!instructorLogin.mfaRequired) {
      expect(instructorLogin.session.requireMfa).toBe(false);
      expect(instructorLogin.session.recommendMfa).toBe(true);
      expect(instructorLogin.session.mfaSetupRequired).toBe(false);
    }

    // When mandatory enforcement is active, SUPER_ADMIN cannot disable 2FA.
    if (MANDATORY_MFA_ENFORCEMENT_ENABLED) {
      await expect(
        adminService.disableMfa(
          {
            userId: 'usr-role',
            academyId: 'INF-AD-01',
            sessionId: 'fam-1',
            portalType: PortalType.ADMINISTRATION,
            roleCode: 'SUPER_ADMIN',
            permissions: [],
            accountTierCode: AccountTierCode.VIP_CLIENT,
            tierRank: 4,
            status: UserStatus.ACTIVE,
            preferredTheme: ThemeMode.DARK,
            mfaEnabled: true,
            mfaVerified: true,
            requireMfa: true,
            recommendMfa: true,
          },
          { currentPassword: 'Str0ng!Passw0rd', code: '123456' },
          { clientMode: 'mobile' },
        ),
      ).rejects.toBeInstanceOf(AppException);
    }
  });
});
