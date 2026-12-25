import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AppException } from '../../../common/exceptions/app.exception';
import { IS_PUBLIC_KEY, PERMISSIONS_KEY } from '../decorators/auth.decorators';
import type { AuthenticatedUser } from '../interfaces/auth-user.interface';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const required = this.reflector.getAllAndOverride<string[] | undefined>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;

    if (!user) {
      throw new AppException({
        code: 'RBAC_FORBIDDEN',
        title: 'Permission Denied',
        detail: 'You do not have permission to perform this action.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const granted = new Set(user.permissions);
    const hasAll = required.every((perm) => granted.has(perm));
    if (!hasAll) {
      throw new AppException({
        code: 'RBAC_FORBIDDEN',
        title: 'Permission Denied',
        detail: 'Missing required permission for this operation.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    return true;
  }
}
