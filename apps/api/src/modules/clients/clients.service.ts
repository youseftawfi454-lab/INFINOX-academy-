import { HttpStatus, Injectable } from '@nestjs/common';
import {
  FxboAccountType,
  Prisma,
  SecuritySeverity,
  TierSource,
  TradingAccountSubtype,
} from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import type { ListClientsQueryDto, OverrideClientTierDto } from './dto/clients.dto';

const SORT_ALLOWLIST: Record<string, keyof Prisma.UserOrderByWithRelationInput> = {
  createdAt: 'createdAt',
  lastLoginAt: 'lastLoginAt',
  fullName: 'fullName',
};

const TRADING_SUBTYPES = new Set<string>(['STP', 'ECN', 'PAMM', 'SWAP_FREE']);
const FXBO_ACCOUNT_TYPES = new Set<string>(['NONE', 'LIVE', 'VIP']);

@Injectable()
export class ClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async listClients(query: ListClientsQueryDto) {
    const where: Prisma.UserWhereInput = {
      role: { code: 'STUDENT' },
    };

    if (query.accountTierCode) {
      where.accountTier = { code: query.accountTierCode };
    }
    if (query.fxboStatus || query.fxboType) {
      const linkWhere: Prisma.FxboLinkWhereInput = {};
      if (query.fxboStatus) {
        linkWhere.accountStatus = query.fxboStatus;
      }
      if (query.fxboType) {
        if (TRADING_SUBTYPES.has(query.fxboType)) {
          linkWhere.tradingAccountType = query.fxboType as TradingAccountSubtype;
        } else if (FXBO_ACCOUNT_TYPES.has(query.fxboType)) {
          linkWhere.accountType = query.fxboType as FxboAccountType;
        } else if (query.fxboType === 'DEMO') {
          linkWhere.OR = [
            { tradingAccountType: TradingAccountSubtype.DEMO },
            { accountType: FxboAccountType.DEMO },
          ];
        }
      }
      where.fxboLink = linkWhere;
    }
    if (query.search) {
      where.OR = [
        { academyId: { contains: query.search, mode: 'insensitive' } },
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { fxboLink: { fxboClientId: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const sortField = SORT_ALLOWLIST[query.sortBy ?? 'createdAt'] ?? 'createdAt';
    const skip = (query.page - 1) * query.limit;

    // Strict field projection: no password hashes, MFA secrets, or unnecessary sensitive PII.
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          academyId: true,
          fullName: true,
          shortName: true,
          preferredLocale: true,
          status: true,
          tierSource: true,
          tierOverrideExpiresAt: true,
          lastLoginAt: true,
          createdAt: true,
          accountTier: { select: { code: true, nameAr: true, nameEn: true } },
          fxboLink: {
            select: {
              fxboClientId: true,
              accountType: true,
              tradingAccountType: true,
              accountStatus: true,
              kycSyncStatus: true,
              lastSyncedAt: true,
            },
          },
          _count: {
            select: {
              enrollments: true,
              certificates: true,
              sessionBookings: true,
              quizAttempts: true,
            },
          },
        },
        orderBy: { [sortField]: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    const userIds = items.map((item) => item.id);
    const [completedLessonGroups, enrollmentRows] =
      userIds.length > 0
        ? await Promise.all([
            this.prisma.lessonProgress.groupBy({
              by: ['userId'],
              where: { userId: { in: userIds }, isCompleted: true },
              _count: { _all: true },
            }),
            this.prisma.enrollment.findMany({
              where: { userId: { in: userIds } },
              select: { userId: true, courseId: true, progressPercent: true },
            }),
          ])
        : [[], []];

    const completedMap = new Map<string, number>();
    for (const row of completedLessonGroups) {
      completedMap.set(row.userId, row._count._all);
    }

    const courseIds = Array.from(new Set(enrollmentRows.map((e) => e.courseId)));
    const lessonsByCourse = new Map<string, number>();
    if (courseIds.length > 0) {
      const lessonRows = await this.prisma.lesson.findMany({
        where: { module: { courseId: { in: courseIds } } },
        select: { module: { select: { courseId: true } } },
      });
      for (const lr of lessonRows) {
        const cid = lr.module.courseId;
        lessonsByCourse.set(cid, (lessonsByCourse.get(cid) ?? 0) + 1);
      }
    }

    const totalLessonsMap = new Map<string, number>();
    const progressSumMap = new Map<string, { sum: number; count: number }>();
    for (const enr of enrollmentRows) {
      totalLessonsMap.set(
        enr.userId,
        (totalLessonsMap.get(enr.userId) ?? 0) + (lessonsByCourse.get(enr.courseId) ?? 0),
      );
      const cur = progressSumMap.get(enr.userId) ?? { sum: 0, count: 0 };
      cur.sum += enr.progressPercent ?? 0;
      cur.count += 1;
      progressSumMap.set(enr.userId, cur);
    }

    const enriched = items.map((item) => {
      const completedLessonsCount = completedMap.get(item.id) ?? 0;
      const totalEnrolledLessonsCount = totalLessonsMap.get(item.id) ?? 0;
      const pStats = progressSumMap.get(item.id);
      const overallProgressPercent =
        pStats && pStats.count > 0 ? Math.round(pStats.sum / pStats.count) : 0;
      return {
        ...item,
        academicSummary: {
          enrolledCoursesCount: item._count.enrollments,
          completedLessonsCount,
          totalEnrolledLessonsCount,
          overallProgressPercent,
          certificatesCount: item._count.certificates,
          quizAttemptsCount: item._count.quizAttempts,
          liveBookingsCount: item._count.sessionBookings,
        },
      };
    });

    return { items: enriched, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async getClientSummary(clientId: string) {
    const client = await this.prisma.user.findFirst({
      where: { id: clientId, role: { code: 'STUDENT' } },
      select: {
        id: true,
        academyId: true,
        fullName: true,
        shortName: true,
        preferredLocale: true,
        status: true,
        certificateDisplayMode: true,
        tierSource: true,
        tierOverrideExpiresAt: true,
        lastLoginAt: true,
        createdAt: true,
        accountTier: { include: { entitlement: true } },
        fxboLink: {
          select: {
            fxboClientId: true,
            accountType: true,
            accountStatus: true,
            ibPartnerRef: true,
            lastSyncedAt: true,
            syncErrorCount: true,
          },
        },
        enrollments: {
          select: {
            courseId: true,
            progressPercent: true,
            enrolledAt: true,
            completedAt: true,
            course: { select: { titleAr: true, titleEn: true, slug: true } },
          },
          orderBy: { enrolledAt: 'desc' },
          take: 20,
        },
        certificates: {
          select: {
            id: true,
            serialCode: true,
            issuedAt: true,
            revokedAt: true,
            course: { select: { titleAr: true, titleEn: true } },
          },
          orderBy: { issuedAt: 'desc' },
          take: 20,
        },
        sessionBookings: {
          select: {
            id: true,
            status: true,
            bookedAt: true,
            attendedAt: true,
            liveSession: { select: { titleAr: true, titleEn: true, startAt: true } },
          },
          orderBy: { bookedAt: 'desc' },
          take: 20,
        },
        _count: {
          select: {
            videoSecurityIncidents: true,
            quizAttempts: true,
          },
        },
      },
    });

    if (!client) {
      throw new AppException({
        code: 'CLIENT_NOT_FOUND',
        title: 'Client Not Found',
        detail: 'The requested student/client does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    return client;
  }

  async overrideTier(clientId: string, dto: OverrideClientTierDto, actor: AuthenticatedUser) {
    const [client, targetTier] = await Promise.all([
      this.prisma.user.findFirst({
        where: { id: clientId, role: { code: 'STUDENT' } },
        include: { accountTier: true },
      }),
      this.prisma.accountTier.findUnique({ where: { code: dto.tierCode } }),
    ]);

    if (!client) {
      throw new AppException({
        code: 'CLIENT_NOT_FOUND',
        title: 'Client Not Found',
        detail: 'The requested student/client does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    if (!targetTier) {
      throw new AppException({
        code: 'TIER_NOT_FOUND',
        title: 'Account Tier Not Found',
        detail: 'The specified account tier does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const updated = await this.prisma.user.update({
      where: { id: clientId },
      data: {
        accountTierId: targetTier.id,
        tierSource: TierSource.MANUAL_OVERRIDE,
        tierOverrideExpiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      },
      select: {
        id: true,
        academyId: true,
        tierSource: true,
        tierOverrideExpiresAt: true,
        accountTier: { select: { code: true, nameAr: true, nameEn: true } },
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'CLIENT_TIER_OVERRIDDEN',
      entityType: 'user',
      entityId: clientId,
      severity: SecuritySeverity.HIGH,
      reason: dto.reason,
      metadata: {
        previousTier: client.accountTier.code,
        nextTier: targetTier.code,
        expiresAt: dto.expiresAt ?? null,
      },
    });

    return updated;
  }
}
