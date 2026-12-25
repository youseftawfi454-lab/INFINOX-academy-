import { HttpStatus, Injectable } from '@nestjs/common';
import { SecuritySeverity } from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import type { UpdateTierEntitlementsDto } from './dto/account-tiers.dto';

@Injectable()
export class AccountTiersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async listTiers() {
    return this.prisma.accountTier.findMany({
      include: {
        entitlement: true,
        _count: { select: { users: true } },
      },
      orderBy: { rank: 'asc' },
    });
  }

  async getTierById(tierId: string) {
    const tier = await this.prisma.accountTier.findUnique({
      where: { id: tierId },
      include: {
        entitlement: true,
        _count: { select: { users: true } },
      },
    });
    if (!tier) {
      throw new AppException({
        code: 'TIER_NOT_FOUND',
        title: 'Account Tier Not Found',
        detail: 'The requested account tier does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    return tier;
  }

  async updateTier(tierId: string, dto: UpdateTierEntitlementsDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.accountTier.findUnique({
      where: { id: tierId },
      include: { entitlement: true },
    });
    if (!existing || !existing.entitlement) {
      throw new AppException({
        code: 'TIER_NOT_FOUND',
        title: 'Account Tier Not Found',
        detail: 'The requested account tier does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const nextConcurrent =
      dto.maxConcurrentVideoDevices ?? existing.entitlement.maxConcurrentVideoDevices;
    const nextRegistered = dto.maxRegisteredDevices ?? existing.entitlement.maxRegisteredDevices;
    if (nextRegistered < nextConcurrent) {
      throw new AppException({
        code: 'INVALID_DEVICE_LIMIT',
        title: 'Invalid Device Policy',
        detail: 'maxRegisteredDevices must be greater than or equal to maxConcurrentVideoDevices.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.accountTier.update({
        where: { id: tierId },
        data: {
          ...(dto.nameAr !== undefined ? { nameAr: dto.nameAr } : {}),
          ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn } : {}),
          ...(dto.descriptionAr !== undefined ? { descriptionAr: dto.descriptionAr } : {}),
          ...(dto.descriptionEn !== undefined ? { descriptionEn: dto.descriptionEn } : {}),
          ...(dto.fxboAutoSyncEnabled !== undefined
            ? { fxboAutoSyncEnabled: dto.fxboAutoSyncEnabled }
            : {}),
          ...(dto.gracePeriodDays !== undefined ? { gracePeriodDays: dto.gracePeriodDays } : {}),
        },
      });

      await tx.tierEntitlement.update({
        where: { tierId },
        data: {
          ...(dto.maxCourseLevelOrder !== undefined
            ? { maxCourseLevelOrder: dto.maxCourseLevelOrder }
            : {}),
          ...(dto.allowExclusiveCourses !== undefined
            ? { allowExclusiveCourses: dto.allowExclusiveCourses }
            : {}),
          ...(dto.allowAllBooks !== undefined ? { allowAllBooks: dto.allowAllBooks } : {}),
          ...(dto.allowedBookCategories !== undefined
            ? { allowedBookCategories: dto.allowedBookCategories }
            : {}),
          ...(dto.monthlyLiveSessionsLimit !== undefined
            ? { monthlyLiveSessionsLimit: dto.monthlyLiveSessionsLimit }
            : {}),
          ...(dto.allowPrivateVipSessions !== undefined
            ? { allowPrivateVipSessions: dto.allowPrivateVipSessions }
            : {}),
          ...(dto.quizMaxAttempts !== undefined ? { quizMaxAttempts: dto.quizMaxAttempts } : {}),
          ...(dto.quizCooldownHours !== undefined
            ? { quizCooldownHours: dto.quizCooldownHours }
            : {}),
          ...(dto.maxConcurrentVideoDevices !== undefined
            ? { maxConcurrentVideoDevices: dto.maxConcurrentVideoDevices }
            : {}),
          ...(dto.maxRegisteredDevices !== undefined
            ? { maxRegisteredDevices: dto.maxRegisteredDevices }
            : {}),
          ...(dto.certificateEligible !== undefined
            ? { certificateEligible: dto.certificateEligible }
            : {}),
          ...(dto.exclusiveCertificatesEligible !== undefined
            ? { exclusiveCertificatesEligible: dto.exclusiveCertificatesEligible }
            : {}),
          updatedById: actor.userId,
        },
      });

      return tx.accountTier.findUniqueOrThrow({
        where: { id: tierId },
        include: { entitlement: true, _count: { select: { users: true } } },
      });
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'ACCOUNT_TIER_RULES_UPDATED',
      entityType: 'account_tier',
      entityId: tierId,
      severity: SecuritySeverity.HIGH,
      reason: dto.reason,
      metadata: {
        tierCode: existing.code,
        affectedUsersCount: updated._count.users,
        previousEntitlement: existing.entitlement,
        nextEntitlement: updated.entitlement,
      },
    });

    return updated;
  }
}
