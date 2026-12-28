import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AppException } from '../../../common/exceptions/app.exception';
import { MANDATORY_MFA_ENFORCEMENT_ENABLED } from '../constants/portal.constants';
import { IS_PUBLIC_KEY, SKIP_MFA_CHECK_KEY } from '../decorators/auth.decorators';
import type { AuthenticatedUser } from '../interfaces/auth-user.interface';

@Injectable()
export class MfaEnforcedGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const skipMfaCheck = this.reflector.getAllAndOverride<boolean>(SKIP_MFA_CHECK_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skipMfaCheck) return true;

    if (!MANDATORY_MFA_ENFORCEMENT_ENABLED) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user) return true;

    // Mandatory 2FA from Day 1 for SUPER_ADMIN and ACADEMY_MANAGER (or any role with requireMfa = true).
    if (user.requireMfa && (!user.mfaEnabled || !user.mfaVerified)) {
      throw new AppException({
        code: 'AUTH_MFA_REQUIRED',
        title: 'Two-Factor Authentication Required',
        detail:
          'Your role requires 2FA (TOTP) to be enabled and verified before accessing protected routes.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    return true;
  }
}
