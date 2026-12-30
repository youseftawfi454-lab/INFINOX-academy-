import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AppException } from '../../../common/exceptions/app.exception';
import type { AppEnv } from '../../../config/env.schema';
import { ALL_PORTAL_COOKIE_NAMES } from '../constants/portal.constants';
import { IS_PUBLIC_KEY } from '../decorators/auth.decorators';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Defense-in-depth CSRF guard for cookie-authenticated browser requests across all three portals.
 * Requests bearing an explicit Authorization Bearer header (e.g., Flutter mobile)
 * or HMAC-signed webhooks are not vulnerable to ambient browser cookie CSRF.
 */
@Injectable()
export class CsrfProtectionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!STATE_CHANGING_METHODS.has(request.method.toUpperCase())) {
      return true;
    }

    // Signed third-party webhooks validate raw-body HMAC signatures and carry no browser session cookies.
    const requestPath = (request.originalUrl || request.url || '').split('?')[0];
    if (requestPath.startsWith('/api/v1/webhooks/')) {
      return true;
    }

    const authHeader = request.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return true;
    }

    const hasSessionCookie = ALL_PORTAL_COOKIE_NAMES.some(
      (cookieName) =>
        typeof request.cookies?.[cookieName] === 'string' &&
        request.cookies[cookieName].length > 0,
    );

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Public endpoints without ambient auth cookies (login, register, verify-email) do not carry session state,
    // EXCEPT cookie-backed portal refresh endpoints where a refresh cookie is present.
    if (isPublic && !hasSessionCookie) {
      return true;
    }

    if (!hasSessionCookie) {
      return true;
    }

    const allowedOrigins = this.config.get('CORS_ALLOWED_ORIGINS', { infer: true });
    const originHeader = request.headers.origin;
    const xRequestedWith = request.headers['x-requested-with'];

    const normalizeOrigin = (value: string): string => {
      const trimmed = value.trim().replace(/\/+$/, '');
      try {
        return new URL(trimmed).origin;
      } catch {
        return trimmed;
      }
    };

    const allowedOriginSet = new Set(allowedOrigins.map(normalizeOrigin).filter(Boolean));
    const webPublicBaseUrl = process.env.WEB_PUBLIC_BASE_URL?.trim();
    if (webPublicBaseUrl) {
      allowedOriginSet.add(normalizeOrigin(webPublicBaseUrl));
    }

    const originAllowed =
      typeof originHeader === 'string' && allowedOriginSet.has(normalizeOrigin(originHeader));
    const hasCustomBrowserHeader =
      typeof xRequestedWith === 'string' && xRequestedWith.trim().length > 0;

    if (originHeader && !originAllowed) {
      throw new AppException({
        code: 'CSRF_ORIGIN_MISMATCH',
        title: 'Cross-Site Request Blocked',
        detail: 'Request origin is not permitted for cookie-authenticated mutations.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    if (!hasCustomBrowserHeader && !originAllowed) {
      throw new AppException({
        code: 'CSRF_HEADER_REQUIRED',
        title: 'CSRF Verification Failed',
        detail: 'Missing required X-Requested-With or verified Origin header.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    return true;
  }
}
