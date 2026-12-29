import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PortalType, UserStatus } from '@prisma/client';
import type { Request } from 'express';
import { AppException } from '../../../common/exceptions/app.exception';
import { PrismaService } from '../../../common/prisma/prisma.service';
import type { AppEnv } from '../../../config/env.schema';
import {
  getDefaultPortalForRole,
  getPortalConfig,
  isRoleAllowedInPortal,
  LEGACY_ACCESS_TOKEN_COOKIE_NAME,
  parsePortalIdentifier,
  PORTAL_ORDERED_LIST,
} from '../constants/portal.constants';
import { ALLOWED_PORTALS_KEY, IS_PUBLIC_KEY } from '../decorators/auth.decorators';
import type { AccessTokenPayload, AuthenticatedUser } from '../interfaces/auth-user.interface';

export const ACCESS_TOKEN_COOKIE_NAME = LEGACY_ACCESS_TOKEN_COOKIE_NAME;
export const REFRESH_TOKEN_COOKIE_NAME = 'infinox_rt';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  private resolvePortalAudiences(portals: readonly PortalType[]): string[] {
    const audiences = portals.map((portal) => {
      if (portal === PortalType.ADMINISTRATION) {
        return this.config.get('JWT_AUDIENCE_ADMIN', { infer: true });
      }
      if (portal === PortalType.INSTRUCTORS) {
        return this.config.get('JWT_AUDIENCE_INSTRUCTOR', { infer: true });
      }
      return this.config.get('JWT_AUDIENCE_CLIENT', { infer: true });
    });

    const legacyAudience = this.config.get('JWT_AUDIENCE', { infer: true });
    if (portals.includes(PortalType.CLIENTS) && !audiences.includes(legacyAudience)) {
      audiences.push(legacyAudience);
    }
    return audiences;
  }

  private resolveExplicitPortal(request: Request): PortalType | null {
    const paramPortalRaw = request.params?.portal;
    const headerPortalRaw = request.headers['x-portal-type'];

    const paramPortal =
      typeof paramPortalRaw === 'string' && paramPortalRaw.trim().length > 0
        ? parsePortalIdentifier(paramPortalRaw)
        : null;
    if (typeof paramPortalRaw === 'string' && paramPortalRaw.trim().length > 0 && !paramPortal) {
      throw new AppException({
        code: 'PORTAL_PARAM_INVALID',
        title: 'Invalid Portal Route',
        detail: 'Unknown portal identifier.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const hasHeaderPortal = Array.isArray(headerPortalRaw)
      ? headerPortalRaw.some((item) => typeof item === 'string' && item.trim().length > 0)
      : typeof headerPortalRaw === 'string' && headerPortalRaw.trim().length > 0;
    const headerPortal = hasHeaderPortal ? parsePortalIdentifier(headerPortalRaw) : null;
    if (hasHeaderPortal && !headerPortal) {
      throw new AppException({
        code: 'PORTAL_HEADER_INVALID',
        title: 'Invalid Portal Header',
        detail: 'X-Portal-Type must be ADMINISTRATION, INSTRUCTORS, or CLIENTS.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    if (paramPortal && headerPortal && paramPortal !== headerPortal) {
      throw new AppException({
        code: 'PORTAL_ISOLATION_VIOLATION',
        title: 'Portal Boundary Violation',
        detail: 'Portal header does not match target portal endpoint.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    return paramPortal ?? headerPortal;
  }

  private extractTokenAndPortals(
    request: Request,
    explicitPortal: PortalType | null,
    allowedPortals?: PortalType[],
  ): { token?: string; candidatePortals: PortalType[] } {
    const candidatePortals: PortalType[] = explicitPortal
      ? [explicitPortal]
      : allowedPortals && allowedPortals.length > 0
        ? [...allowedPortals]
        : [...PORTAL_ORDERED_LIST];

    const authHeader = request.headers.authorization;
    if (typeof authHeader === 'string' && /^Bearer\s+/i.test(authHeader)) {
      const bearerToken = authHeader.replace(/^Bearer\s+/i, '').trim();
      if (bearerToken.length > 0 && bearerToken !== 'undefined' && bearerToken !== 'null') {
        return {
          token: bearerToken,
          candidatePortals,
        };
      }
    }

    // Read ONLY the cookie matching the explicit or allowed portal(s).
    for (const portal of candidatePortals) {
      const cookieName = getPortalConfig(portal).accessCookieName;
      const cookieToken = request.cookies?.[cookieName];
      if (typeof cookieToken === 'string' && cookieToken.length > 0) {
        return {
          token: cookieToken,
          candidatePortals: [portal],
        };
      }
    }

    // Fallback to legacy cookie ONLY when CLIENTS portal is permitted.
    if (candidatePortals.includes(PortalType.CLIENTS)) {
      const legacyToken = request.cookies?.[LEGACY_ACCESS_TOKEN_COOKIE_NAME];
      if (typeof legacyToken === 'string' && legacyToken.length > 0) {
        return {
          token: legacyToken,
          candidatePortals: [PortalType.CLIENTS],
        };
      }
    }

    return { token: undefined, candidatePortals };
  }

  private async tryAuthenticateOptional(
    request: Request & { user?: AuthenticatedUser },
    allowedPortals?: PortalType[],
  ): Promise<void> {
    try {
      const explicitPortal = this.resolveExplicitPortal(request);
      const { token, candidatePortals } = this.extractTokenAndPortals(
        request,
        explicitPortal,
        allowedPortals,
      );
      if (!token) {
        return;
      }

      const expectedAudiences = this.resolvePortalAudiences(candidatePortals);
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
        issuer: this.config.get('JWT_ISSUER', { infer: true }),
        audience:
          expectedAudiences.length === 1
            ? expectedAudiences[0]
            : (expectedAudiences as [string, ...string[]]),
      });

      if (payload.type !== 'access' || !payload.sub || !payload.sid) {
        return;
      }

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
          accountTier: true,
        },
      });

      if (!user || user.status === UserStatus.SUSPENDED || user.status === UserStatus.LOCKED) {
        return;
      }

      const tokenPortal =
        payload.portalType ?? getDefaultPortalForRole(user.role.code) ?? PortalType.CLIENTS;
      if (
        !candidatePortals.includes(tokenPortal) ||
        !isRoleAllowedInPortal(user.role.code, tokenPortal)
      ) {
        return;
      }

      const activeSession = await this.prisma.refreshToken.findFirst({
        where: {
          userId: user.id,
          familyId: payload.sid,
          portalType: tokenPortal,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { id: true },
      });

      if (!activeSession) {
        return;
      }

      request.user = {
        userId: user.id,
        academyId: user.academyId,
        sessionId: payload.sid,
        portalType: tokenPortal,
        roleCode: user.role.code,
        permissions: user.role.rolePermissions.map((rp) => rp.permission.code),
        accountTierCode: user.accountTier.code,
        tierRank: user.accountTier.rank,
        status: user.status,
        preferredTheme: user.preferredTheme,
        mfaEnabled: user.mfaEnabled,
        mfaVerified: Boolean(payload.mfa),
        requireMfa: user.role.requireMfa,
        recommendMfa: user.role.recommendMfa,
      };
    } catch {
      // Optional authentication on @Public() routes must never reject anonymous or expired visitors.
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const allowedPortals = this.reflector.getAllAndOverride<PortalType[] | undefined>(
      ALLOWED_PORTALS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      await this.tryAuthenticateOptional(request, allowedPortals);
      return true;
    }

    const explicitPortal = this.resolveExplicitPortal(request);

    const { token, candidatePortals } = this.extractTokenAndPortals(
      request,
      explicitPortal,
      allowedPortals,
    );

    if (!token) {
      throw new AppException({
        code: 'AUTH_TOKEN_MISSING',
        title: 'Authentication Required',
        detail: 'A valid access token is required to access this resource.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const expectedAudiences = this.resolvePortalAudiences(candidatePortals);

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
        issuer: this.config.get('JWT_ISSUER', { infer: true }),
        audience: expectedAudiences.length === 1 ? expectedAudiences[0] : (expectedAudiences as [string, ...string[]]),
      });
    } catch {
      throw new AppException({
        code: 'AUTH_TOKEN_EXPIRED',
        title: 'Invalid or Expired Token',
        detail: 'The provided access token is invalid, expired, or belongs to a different portal.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    if (payload.type !== 'access' || !payload.sub || !payload.sid) {
      throw new AppException({
        code: 'AUTH_TOKEN_INVALID',
        title: 'Invalid Token Type',
        detail: 'The provided token is not a valid access token.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        role: {
          include: {
            rolePermissions: {
              include: { permission: true },
            },
          },
        },
        accountTier: true,
      },
    });

    if (!user) {
      throw new AppException({
        code: 'AUTH_USER_NOT_FOUND',
        title: 'Authentication Failed',
        detail: 'Account associated with this token no longer exists.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.LOCKED) {
      throw new AppException({
        code: 'AUTH_ACCOUNT_RESTRICTED',
        title: 'Account Restricted',
        detail: 'This account is currently suspended or locked.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const tokenPortal = payload.portalType ?? getDefaultPortalForRole(user.role.code) ?? PortalType.CLIENTS;

    if (!candidatePortals.includes(tokenPortal) || !isRoleAllowedInPortal(user.role.code, tokenPortal)) {
      throw new AppException({
        code: 'PORTAL_ISOLATION_VIOLATION',
        title: 'Portal Session Mismatch',
        detail: 'Token portal scope does not match the requested portal or account role.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    // Check active session family scoped strictly to BOTH familyId and portalType.
    const activeSession = await this.prisma.refreshToken.findFirst({
      where: {
        userId: user.id,
        familyId: payload.sid,
        portalType: tokenPortal,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });

    if (!activeSession) {
      throw new AppException({
        code: 'AUTH_SESSION_REVOKED',
        title: 'Session Revoked',
        detail: 'Your session has been revoked or expired. Please sign in again.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    request.user = {
      userId: user.id,
      academyId: user.academyId,
      sessionId: payload.sid,
      portalType: tokenPortal,
      roleCode: user.role.code,
      permissions: user.role.rolePermissions.map((rp) => rp.permission.code),
      accountTierCode: user.accountTier.code,
      tierRank: user.accountTier.rank,
      status: user.status,
      preferredTheme: user.preferredTheme,
      mfaEnabled: user.mfaEnabled,
      mfaVerified: Boolean(payload.mfa),
      requireMfa: user.role.requireMfa,
      recommendMfa: user.role.recommendMfa,
    };

    return true;
  }
}
