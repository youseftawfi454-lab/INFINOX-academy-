import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountTierCode } from '@prisma/client';
import type { Request } from 'express';
import { AppException } from '../../../common/exceptions/app.exception';
import { IS_PUBLIC_KEY, REQUIRED_TIER_KEY } from '../decorators/auth.decorators';
import type { AuthenticatedUser } from '../interfaces/auth-user.interface';

const TIER_RANK_MAP: Record<AccountTierCode, number> = {
  [AccountTierCode.GUEST]: 0,
  [AccountTierCode.ACADEMY_FREE]: 1,
  [AccountTierCode.DEMO_TRADER]: 2,
  [AccountTierCode.LIVE_CLIENT]: 3,
  [AccountTierCode.VIP_CLIENT]: 4,
};

@Injectable()
export class AccountTierGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const requiredTier = this.reflector.getAllAndOverride<AccountTierCode | undefined>(
      REQUIRED_TIER_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredTier) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const user = request.user;

    const requiredRank = TIER_RANK_MAP[requiredTier] ?? 0;
    if (!user || user.tierRank < requiredRank) {
      throw new AppException({
        code: 'TIER_ACCESS_DENIED',
        title: 'Account Tier Upgrade Required',
        detail: `This resource requires at least the ${requiredTier} account tier.`,
        status: HttpStatus.FORBIDDEN,
      });
    }

    return true;
  }
}
