import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AppException } from '../../../common/exceptions/app.exception';
import { IS_PUBLIC_KEY, OWNER_PARAM_KEY } from '../decorators/auth.decorators';
import type { AuthenticatedUser } from '../interfaces/auth-user.interface';

interface OwnerParamConfig {
  paramName: string;
  bypassRoles: string[];
}

@Injectable()
export class ResourceOwnershipGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const config = this.reflector.getAllAndOverride<OwnerParamConfig | undefined>(
      OWNER_PARAM_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!config) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'You do not have permission to access this resource.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    if (config.bypassRoles.includes(user.roleCode)) {
      return true;
    }

    const targetId = String(request.params?.[config.paramName] ?? '');
    if (!targetId || targetId !== user.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'You can only access or modify your own resources.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    return true;
  }
}
