import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { AccountTierCode, PortalType } from '@prisma/client';
import type { Request } from 'express';
import {
  AUDIT_ACTION_KEY,
  type AuditActionMeta,
} from '../../../common/interceptors/audit.interceptor';
import type { AuthenticatedUser } from '../interfaces/auth-user.interface';

export const IS_PUBLIC_KEY = 'is_public_route';
export const ROLES_KEY = 'required_roles';
export const PERMISSIONS_KEY = 'required_permissions';
export const REQUIRED_TIER_KEY = 'required_account_tier';
export const ALLOWED_PORTALS_KEY = 'allowed_portals';
export const SKIP_MFA_CHECK_KEY = 'skip_mfa_enforced_check';
export const OWNER_PARAM_KEY = 'resource_owner_param';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
export const RequireTier = (tier: AccountTierCode) => SetMetadata(REQUIRED_TIER_KEY, tier);
export const AllowedPortals = (...portals: PortalType[]) => SetMetadata(ALLOWED_PORTALS_KEY, portals);
export const SkipMfaCheck = () => SetMetadata(SKIP_MFA_CHECK_KEY, true);
export const AuditAction = (meta: AuditActionMeta) => SetMetadata(AUDIT_ACTION_KEY, meta);
export const OwnerParam = (
  paramName = 'id',
  bypassRoles: string[] = ['SUPER_ADMIN', 'ACADEMY_MANAGER'],
) => SetMetadata(OWNER_PARAM_KEY, { paramName, bypassRoles });

export const CurrentUser = createParamDecorator(
  (field: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user) return undefined;
    return field ? user[field] : user;
  },
);
