import { HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountTierCode, PortalType, ThemeMode, UserStatus } from '@prisma/client';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { ALLOWED_PORTALS_KEY, IS_PUBLIC_KEY } from '../src/modules/auth/decorators/auth.decorators';
import { PortalGuard } from '../src/modules/auth/guards/portal.guard';
import type { AuthenticatedUser } from '../src/modules/auth/interfaces/auth-user.interface';

describe('Batch A2 — Strict 3-Portal Isolation (PortalGuard)', () => {
  const crypto = new CryptoService({
    get: (key: string) => {
      if (key === 'HASH_PEPPER_SECRET') return 'portal_guard_unit_test_pepper_32_characters';
      if (key === 'MFA_ENCRYPTION_KEY_HEX') return 'a'.repeat(64);
      return '';
    },
  } as any);

  const makeUser = (
    portalType: PortalType,
    roleCode: string,
    userId = 'user-1',
  ): AuthenticatedUser => ({
    userId,
    academyId: 'INF-2026-0001',
    sessionId: `sess-${userId}`,
    portalType,
    roleCode,
    permissions: [],
    accountTierCode: AccountTierCode.LIVE_CLIENT,
    tierRank: 3,
    status: UserStatus.ACTIVE,
    preferredTheme: ThemeMode.DARK,
    mfaEnabled: false,
    mfaVerified: false,
    requireMfa: false,
    recommendMfa: false,
  });

  const makeExecutionContext = (opts: {
    user?: AuthenticatedUser;
    isPublic?: boolean;
    allowedPortals?: PortalType[];
    headers?: Record<string, string>;
    params?: Record<string, string>;
  }) => {
    const handler = jest.fn();
    class DummyController {}
    const reflector = {
      getAllAndOverride: jest.fn((key: string) => {
        if (key === IS_PUBLIC_KEY) return Boolean(opts.isPublic);
        if (key === ALLOWED_PORTALS_KEY) return opts.allowedPortals;
        return undefined;
      }),
    } as unknown as Reflector;

    const auditLog = { record: jest.fn().mockResolvedValue(undefined) };
    const guard = new PortalGuard(reflector, auditLog as any, crypto);

    const request = {
      user: opts.user,
      headers: {
        'user-agent': 'jest-test-agent',
        ...(opts.headers ?? {}),
      },
      params: opts.params ?? {},
      ip: '127.0.0.1',
      requestId: 'req-test-1',
    };

    const context = {
      getHandler: () => handler,
      getClass: () => DummyController,
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as any;

    return { guard, context, auditLog };
  };

  it('allows public routes even without a user session', async () => {
    const { guard, context } = makeExecutionContext({ isPublic: true });
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('rejects a CLIENTS session accessing an ADMINISTRATION endpoint and audits violation', async () => {
    const { guard, context, auditLog } = makeExecutionContext({
      user: makeUser(PortalType.CLIENTS, 'STUDENT'),
      allowedPortals: [PortalType.ADMINISTRATION],
    });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
    });
    expect(auditLog.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'PORTAL_ENDPOINT_FORBIDDEN',
      }),
    );
  });

  it('rejects an INSTRUCTORS session accessing a CLIENTS-only endpoint', async () => {
    const { guard, context, auditLog } = makeExecutionContext({
      user: makeUser(PortalType.INSTRUCTORS, 'INSTRUCTOR'),
      allowedPortals: [PortalType.CLIENTS],
    });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
    });
    expect(auditLog.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'PORTAL_ENDPOINT_FORBIDDEN',
      }),
    );
  });

  it('rejects forged role/portal mismatches inside session payload', async () => {
    const { guard, context, auditLog } = makeExecutionContext({
      user: makeUser(PortalType.ADMINISTRATION, 'STUDENT'),
      allowedPortals: [PortalType.ADMINISTRATION],
    });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
    });
    expect(auditLog.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'AUTH_PORTAL_ROLE_MISMATCH',
      }),
    );
  });

  it('rejects X-Portal-Type header mismatch across isolated portal cookies', async () => {
    const { guard, context, auditLog } = makeExecutionContext({
      user: makeUser(PortalType.CLIENTS, 'STUDENT'),
      allowedPortals: [PortalType.CLIENTS],
      headers: { 'x-portal-type': 'administration' },
    });

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      status: HttpStatus.FORBIDDEN,
    });
    expect(auditLog.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'PORTAL_CROSS_SESSION_BLOCKED',
      }),
    );
  });

  it('allows matching portal session + matching route portal permissions', async () => {
    const { guard, context } = makeExecutionContext({
      user: makeUser(PortalType.INSTRUCTORS, 'INSTRUCTOR'),
      allowedPortals: [PortalType.INSTRUCTORS, PortalType.ADMINISTRATION],
      headers: { 'x-portal-type': 'instructors' },
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
  });
});
