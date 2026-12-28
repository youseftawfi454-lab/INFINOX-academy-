import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountTierCode, PortalType, ThemeMode, UserStatus } from '@prisma/client';
import { MANDATORY_MFA_ENFORCEMENT_ENABLED } from '../src/modules/auth/constants/portal.constants';
import { AccountTierGuard } from '../src/modules/auth/guards/account-tier.guard';
import { MfaEnforcedGuard } from '../src/modules/auth/guards/mfa-enforced.guard';
import { PermissionsGuard } from '../src/modules/auth/guards/permissions.guard';
import { ResourceOwnershipGuard } from '../src/modules/auth/guards/resource-ownership.guard';
import { RolesGuard } from '../src/modules/auth/guards/roles.guard';
import type { AuthenticatedUser } from '../src/modules/auth/interfaces/auth-user.interface';

function createMockContext(user: AuthenticatedUser, params: Record<string, string> = {}): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user, params }),
    }),
  } as unknown as ExecutionContext;
}

describe('RBAC, MFA, Account Tier & Anti-IDOR Guards', () => {
  const baseStudent: AuthenticatedUser = {
    userId: 'user-owner-111',
    academyId: 'INF-ST-111111',
    sessionId: 'sess-1',
    portalType: PortalType.CLIENTS,
    roleCode: 'STUDENT',
    permissions: ['courses:read', 'profile:self'],
    accountTierCode: AccountTierCode.ACADEMY_FREE,
    tierRank: 1,
    status: UserStatus.ACTIVE,
    preferredTheme: ThemeMode.DARK,
    mfaEnabled: false,
    mfaVerified: false,
    requireMfa: false,
    recommendMfa: false,
  };

  it('blocks SUPER_ADMIN without verified 2FA in MfaEnforcedGuard', () => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const guard = new MfaEnforcedGuard(reflector);

    const adminUnverified: AuthenticatedUser = {
      ...baseStudent,
      roleCode: 'SUPER_ADMIN',
      requireMfa: true,
      mfaEnabled: false,
      mfaVerified: false,
    };

    if (MANDATORY_MFA_ENFORCEMENT_ENABLED) {
      expect(() => guard.canActivate(createMockContext(adminUnverified))).toThrow(
        expect.objectContaining({ code: 'AUTH_MFA_REQUIRED' }),
      );
    } else {
      expect(guard.canActivate(createMockContext(adminUnverified))).toBe(true);
    }
    expect(
      guard.canActivate(createMockContext({ ...adminUnverified, mfaEnabled: true, mfaVerified: true })),
    ).toBe(true);
  });

  it('blocks unauthorized role access in RolesGuard', () => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => {
      if (key === 'required_roles') return ['SUPER_ADMIN', 'ACADEMY_MANAGER'];
      return false;
    });
    const guard = new RolesGuard(reflector);

    expect(() => guard.canActivate(createMockContext(baseStudent))).toThrow(
      expect.objectContaining({ code: 'RBAC_FORBIDDEN' }),
    );
    expect(
      guard.canActivate(createMockContext({ ...baseStudent, roleCode: 'ACADEMY_MANAGER' })),
    ).toBe(true);
  });

  it('blocks missing permission in PermissionsGuard', () => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => {
      if (key === 'required_permissions') return ['rbac:write'];
      return false;
    });
    const guard = new PermissionsGuard(reflector);

    expect(() => guard.canActivate(createMockContext(baseStudent))).toThrow(
      expect.objectContaining({ code: 'RBAC_FORBIDDEN' }),
    );
  });

  it('blocks lower account tier in AccountTierGuard (decoupled from role)', () => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => {
      if (key === 'required_account_tier') return AccountTierCode.LIVE_CLIENT;
      return false;
    });
    const guard = new AccountTierGuard(reflector);

    expect(() => guard.canActivate(createMockContext(baseStudent))).toThrow(
      expect.objectContaining({ code: 'TIER_ACCESS_DENIED' }),
    );
    expect(
      guard.canActivate(
        createMockContext({
          ...baseStudent,
          accountTierCode: AccountTierCode.VIP_CLIENT,
          tierRank: 4,
        }),
      ),
    ).toBe(true);
  });

  it('blocks IDOR attempts in ResourceOwnershipGuard while permitting owner and admin', () => {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => {
      if (key === 'resource_owner_param') {
        return { paramName: 'id', bypassRoles: ['SUPER_ADMIN', 'ACADEMY_MANAGER'] };
      }
      return false;
    });
    const guard = new ResourceOwnershipGuard(reflector);

    // Owner allowed
    expect(
      guard.canActivate(createMockContext(baseStudent, { id: 'user-owner-111' })),
    ).toBe(true);

    // Different user blocked (IDOR)
    expect(() =>
      guard.canActivate(createMockContext(baseStudent, { id: 'victim-user-999' })),
    ).toThrow(expect.objectContaining({ code: 'IDOR_ACCESS_DENIED' }));

    // SUPER_ADMIN bypass allowed
    expect(
      guard.canActivate(
        createMockContext(
          { ...baseStudent, roleCode: 'SUPER_ADMIN' },
          { id: 'victim-user-999' },
        ),
      ),
    ).toBe(true);
  });
});
