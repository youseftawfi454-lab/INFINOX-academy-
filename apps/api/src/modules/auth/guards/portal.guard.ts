import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PortalType, SecuritySeverity } from '@prisma/client';
import type { Request } from 'express';
import { AuditLogService } from '../../../common/audit/audit-log.service';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { AppException } from '../../../common/exceptions/app.exception';
import { isRoleAllowedInPortal, parsePortalIdentifier } from '../constants/portal.constants';
import { ALLOWED_PORTALS_KEY, IS_PUBLIC_KEY } from '../decorators/auth.decorators';
import type { AuthenticatedUser } from '../interfaces/auth-user.interface';

@Injectable()
export class PortalGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditLog: AuditLogService,
    private readonly crypto: CryptoService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser; requestId?: string }>();
    const user = request.user;
    if (!user) return true;

    if (!isRoleAllowedInPortal(user.roleCode, user.portalType)) {
      await this.recordViolation(request, user, 'AUTH_PORTAL_ROLE_MISMATCH', {
        sessionPortal: user.portalType,
        roleCode: user.roleCode,
      });
      throw new AppException({
        code: 'PORTAL_ISOLATION_VIOLATION',
        title: 'Portal Access Denied',
        detail: 'Your account role is not authorized for the active portal session.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const headerPortalRaw = request.headers['x-portal-type'];
    const hasHeaderPortal = Array.isArray(headerPortalRaw)
      ? headerPortalRaw.some((item) => typeof item === 'string' && item.trim().length > 0)
      : typeof headerPortalRaw === 'string' && headerPortalRaw.trim().length > 0;
    let requestedPortal: PortalType | null = null;
    if (hasHeaderPortal) {
      requestedPortal = parsePortalIdentifier(headerPortalRaw);
      if (!requestedPortal) {
        throw new AppException({
          code: 'PORTAL_HEADER_INVALID',
          title: 'Invalid Portal Header',
          detail: 'X-Portal-Type must be one of ADMINISTRATION, INSTRUCTORS, or CLIENTS.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const paramPortalRaw = request.params?.portal;
    if (typeof paramPortalRaw === 'string' && paramPortalRaw.trim().length > 0) {
      const paramPortal = parsePortalIdentifier(paramPortalRaw);
      if (!paramPortal) {
        throw new AppException({
          code: 'PORTAL_PARAM_INVALID',
          title: 'Invalid Portal Route',
          detail: 'Unknown portal identifier.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
      if (requestedPortal && requestedPortal !== paramPortal) {
        await this.recordViolation(request, user, 'PORTAL_HEADER_ROUTE_MISMATCH', {
          headerPortal: requestedPortal,
          paramPortal,
        });
        throw new AppException({
          code: 'PORTAL_ISOLATION_VIOLATION',
          title: 'Portal Boundary Violation',
          detail: 'Requested portal header does not match the target portal endpoint.',
          status: HttpStatus.FORBIDDEN,
        });
      }
      requestedPortal = paramPortal;
    }

    if (requestedPortal && requestedPortal !== user.portalType) {
      await this.recordViolation(request, user, 'PORTAL_CROSS_SESSION_BLOCKED', {
        requestedPortal,
        sessionPortal: user.portalType,
      });
      throw new AppException({
        code: 'PORTAL_ISOLATION_VIOLATION',
        title: 'Cross-Portal Access Blocked',
        detail: 'Sessions are strictly isolated per portal. Please sign in to the target portal.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const allowedPortals = this.reflector.getAllAndOverride<PortalType[] | undefined>(
      ALLOWED_PORTALS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (allowedPortals && allowedPortals.length > 0 && !allowedPortals.includes(user.portalType)) {
      await this.recordViolation(request, user, 'PORTAL_ENDPOINT_FORBIDDEN', {
        allowedPortals,
        sessionPortal: user.portalType,
      });
      throw new AppException({
        code: 'PORTAL_ACCESS_DENIED',
        title: 'Portal Access Denied',
        detail: 'This resource is not accessible from your active portal.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    return true;
  }

  private async recordViolation(
    request: Request & { requestId?: string },
    user: AuthenticatedUser,
    action: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.auditLog.record({
      actorId: user.userId,
      actorRoleCode: user.roleCode,
      action,
      entityType: 'portal_session',
      entityId: user.sessionId,
      severity: SecuritySeverity.HIGH,
      metadata,
      ipHash: this.crypto.hashContext(request.ip),
      userAgentHash: this.crypto.hashContext(request.headers['user-agent']),
      requestId: request.requestId,
    });
  }
}
