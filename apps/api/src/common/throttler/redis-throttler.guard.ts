import { CanActivate, ExecutionContext, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import type { AppEnv } from '../../config/env.schema';
import { CryptoService } from '../crypto/crypto.service';
import { AppException } from '../exceptions/app.exception';
import { RedisService } from '../redis/redis.service';

export const RATE_LIMIT_KEY = 'infinox_rate_limit';

export interface RateLimitRule {
  limit: number;
  windowSeconds: number;
  scope?: 'ip' | 'ip_and_email' | 'user';
}

export const RateLimit = (rule: RateLimitRule) => SetMetadata(RATE_LIMIT_KEY, rule);

@Injectable()
export class RedisThrottlerGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
    private readonly crypto: CryptoService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<
      Request & { user?: { userId?: string } }
    >();
    const response = context.switchToHttp().getResponse<Response>();

    // Health checks are excluded from rate limiting so orchestrators never fail probes.
    const routePath = String(request.originalUrl || request.url);
    if (routePath.includes('/health/live') || routePath.includes('/health/ready')) {
      return true;
    }

    const customRule = this.reflector.getAllAndOverride<RateLimitRule | undefined>(
      RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );

    const limit: number =
      customRule?.limit ??
      this.config.get('RATE_LIMIT_GLOBAL_PER_MIN', { infer: true }) ??
      120;
    const windowSeconds = customRule?.windowSeconds ?? 60;
    const scope = customRule?.scope ?? 'ip';

    const ipHash = this.crypto.hashContext(request.ip);
    let subject = ipHash;

    if (scope === 'user' && request.user?.userId) {
      subject = `u:${request.user.userId}`;
    } else if (scope === 'ip_and_email') {
      const email =
        typeof (request.body as Record<string, unknown> | undefined)?.email === 'string'
          ? String((request.body as Record<string, unknown>).email).toLowerCase()
          : '';
      subject = `${ipHash}:${this.crypto.hashContext(email)}`;
    }

    const key = `rl:${request.method}:${request.route?.path ?? routePath}:${subject}`;
    const { count, ttl } = await this.redis.incrementWithWindow(key, windowSeconds);

    response.setHeader('X-RateLimit-Limit', String(limit));
    response.setHeader('X-RateLimit-Remaining', String(Math.max(0, limit - count)));
    response.setHeader('X-RateLimit-Reset', String(ttl));

    if (count > limit) {
      response.setHeader('Retry-After', String(ttl));
      throw new AppException({
        code: 'RATE_LIMITED',
        title: 'Too Many Requests',
        detail: 'Too many requests. Please wait before trying again.',
        status: HttpStatus.TOO_MANY_REQUESTS,
      });
    }

    return true;
  }
}
