import { ForbiddenException, HttpStatus, Injectable } from '@nestjs/common';
import {
  AnnouncementTarget,
  LoyaltyEventType,
  NotificationType,
  PortalType,
  Prisma,
  SecuritySeverity,
} from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import type {
  AdminAdjustLoyaltyDto,
  BroadcastAudienceDto,
  BroadcastNotificationDto,
  CreateAnnouncementDto,
  CreateDirectNotificationDto,
  ListAnnouncementsQueryDto,
  ListBroadcastHistoryQueryDto,
  ListLoyaltyLedgerQueryDto,
  ListNotificationsQueryDto,
  PushSubscribeDto,
  UpdateAnnouncementDto,
  UpdateLoyaltySettingDto,
} from './dto/engagement.dto';
import {
  isAllowedPushEndpoint,
  isValidPushKey,
  PUSH_SECURITY_CONSTANTS,
} from './push-security';
import { WebPushService } from './web-push.service';

export interface AwardLoyaltyPointsInput {
  userId: string;
  eventType: LoyaltyEventType;
  pointsDelta: number;
  badgeCode?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  note?: string | null;
}

function mapPortalToAnnouncementTarget(portalType: PortalType): AnnouncementTarget {
  switch (portalType) {
    case PortalType.ADMINISTRATION:
      return AnnouncementTarget.ADMINISTRATION;
    case PortalType.INSTRUCTORS:
      return AnnouncementTarget.INSTRUCTORS;
    case PortalType.CLIENTS:
    default:
      return AnnouncementTarget.CLIENTS;
  }
}

@Injectable()
export class EngagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly webPush: WebPushService,
  ) {}

  // ============================================================================
  // PORTAL ANNOUNCEMENTS
  // ============================================================================

  async listPortalAnnouncements(actor: AuthenticatedUser) {
    const now = new Date();
    const portalTarget = mapPortalToAnnouncementTarget(actor.portalType);

    return this.prisma.announcement.findMany({
      where: {
        isActive: true,
        startsAt: { lte: now },
        AND: [
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
          {
            targetPortal: {
              in: [AnnouncementTarget.ALL_PORTALS, portalTarget],
            },
          },
          ...(actor.portalType === PortalType.CLIENTS
            ? [
                {
                  OR: [
                    { targetTierCode: null },
                    { targetTierCode: actor.accountTierCode },
                  ],
                },
              ]
            : []),
        ],
      },
      orderBy: [{ isPinned: 'desc' }, { startsAt: 'desc' }],
      take: 30,
    });
  }

  async listAdminAnnouncements(query: ListAnnouncementsQueryDto) {
    const where: Prisma.AnnouncementWhereInput = {};
    if (query.targetPortal) where.targetPortal = query.targetPortal;
    if (query.isActive !== undefined) where.isActive = query.isActive;
    if (query.search) {
      where.OR = [
        { titleAr: { contains: query.search, mode: 'insensitive' } },
        { titleEn: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.announcement.findMany({
        where,
        include: {
          createdBy: { select: { id: true, academyId: true, fullName: true } },
        },
        orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.announcement.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async createAnnouncement(dto: CreateAnnouncementDto, actor: AuthenticatedUser) {
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : new Date();
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    if (endsAt && endsAt <= startsAt) {
      throw new AppException({
        code: 'ANNOUNCEMENT_WINDOW_INVALID',
        title: 'Invalid Schedule Window',
        detail: 'Announcement endsAt must be after startsAt.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const announcement = await this.prisma.announcement.create({
      data: {
        titleAr: dto.titleAr.trim(),
        titleEn: dto.titleEn.trim(),
        bodyAr: dto.bodyAr.trim(),
        bodyEn: dto.bodyEn.trim(),
        targetPortal: dto.targetPortal ?? AnnouncementTarget.CLIENTS,
        targetTierCode: dto.targetTierCode ?? null,
        isPinned: dto.isPinned ?? false,
        isActive: dto.isActive ?? true,
        startsAt,
        endsAt,
        createdById: actor.userId,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'ANNOUNCEMENT_CREATED',
      entityType: 'announcement',
      entityId: announcement.id,
      severity: SecuritySeverity.MEDIUM,
      metadata: {
        targetPortal: announcement.targetPortal,
        targetTierCode: announcement.targetTierCode,
        isPinned: announcement.isPinned,
      },
    });

    return announcement;
  }

  async updateAnnouncement(id: string, dto: UpdateAnnouncementDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) {
      throw new AppException({
        code: 'ANNOUNCEMENT_NOT_FOUND',
        title: 'Announcement Not Found',
        detail: 'The requested announcement does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const startsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
    const endsAt = dto.endsAt === undefined ? existing.endsAt : dto.endsAt ? new Date(dto.endsAt) : null;
    if (endsAt && endsAt <= startsAt) {
      throw new AppException({
        code: 'ANNOUNCEMENT_WINDOW_INVALID',
        title: 'Invalid Schedule Window',
        detail: 'Announcement endsAt must be after startsAt.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const updated = await this.prisma.announcement.update({
      where: { id },
      data: {
        ...(dto.titleAr !== undefined ? { titleAr: dto.titleAr.trim() } : {}),
        ...(dto.titleEn !== undefined ? { titleEn: dto.titleEn.trim() } : {}),
        ...(dto.bodyAr !== undefined ? { bodyAr: dto.bodyAr.trim() } : {}),
        ...(dto.bodyEn !== undefined ? { bodyEn: dto.bodyEn.trim() } : {}),
        ...(dto.targetPortal !== undefined ? { targetPortal: dto.targetPortal } : {}),
        ...(dto.targetTierCode !== undefined ? { targetTierCode: dto.targetTierCode } : {}),
        ...(dto.isPinned !== undefined ? { isPinned: dto.isPinned } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        startsAt,
        endsAt,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'ANNOUNCEMENT_UPDATED',
      entityType: 'announcement',
      entityId: id,
      severity: SecuritySeverity.MEDIUM,
      metadata: {
        targetPortal: updated.targetPortal,
        isActive: updated.isActive,
      },
    });

    return updated;
  }

  async deleteAnnouncement(id: string, actor: AuthenticatedUser) {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) {
      throw new AppException({
        code: 'ANNOUNCEMENT_NOT_FOUND',
        title: 'Announcement Not Found',
        detail: 'The requested announcement does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    await this.prisma.announcement.delete({ where: { id } });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'ANNOUNCEMENT_DELETED',
      entityType: 'announcement',
      entityId: id,
      severity: SecuritySeverity.MEDIUM,
      metadata: { targetPortal: existing.targetPortal },
    });

    return { deleted: true, id };
  }

  // ============================================================================
  // LOYALTY POINTS & CONTEST SETTINGS
  // ============================================================================

  async getLoyaltySettings() {
    return this.prisma.loyaltySetting.upsert({
      where: { key: 'DEFAULT' },
      update: {},
      create: {
        key: 'DEFAULT',
        isEnabled: true,
        contestsEnabled: false,
        pointsPerLesson: 10,
        pointsPerQuizPass: 25,
        pointsPerCourseComplete: 100,
      },
    });
  }

  async updateLoyaltySettings(dto: UpdateLoyaltySettingDto, actor: AuthenticatedUser) {
    const setting = await this.prisma.loyaltySetting.upsert({
      where: { key: 'DEFAULT' },
      create: {
        key: 'DEFAULT',
        isEnabled: dto.isEnabled ?? true,
        contestsEnabled: dto.contestsEnabled ?? false,
        pointsPerLesson: dto.pointsPerLesson ?? 10,
        pointsPerQuizPass: dto.pointsPerQuizPass ?? 25,
        pointsPerCourseComplete: dto.pointsPerCourseComplete ?? 100,
        activeContestTitleAr: dto.activeContestTitleAr ?? null,
        activeContestTitleEn: dto.activeContestTitleEn ?? null,
        updatedById: actor.userId,
      },
      update: {
        ...(dto.isEnabled !== undefined ? { isEnabled: dto.isEnabled } : {}),
        ...(dto.contestsEnabled !== undefined ? { contestsEnabled: dto.contestsEnabled } : {}),
        ...(dto.pointsPerLesson !== undefined ? { pointsPerLesson: dto.pointsPerLesson } : {}),
        ...(dto.pointsPerQuizPass !== undefined
          ? { pointsPerQuizPass: dto.pointsPerQuizPass }
          : {}),
        ...(dto.pointsPerCourseComplete !== undefined
          ? { pointsPerCourseComplete: dto.pointsPerCourseComplete }
          : {}),
        ...(dto.activeContestTitleAr !== undefined
          ? { activeContestTitleAr: dto.activeContestTitleAr }
          : {}),
        ...(dto.activeContestTitleEn !== undefined
          ? { activeContestTitleEn: dto.activeContestTitleEn }
          : {}),
        updatedById: actor.userId,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'LOYALTY_SETTINGS_UPDATED',
      entityType: 'loyalty_setting',
      entityId: setting.id,
      severity: SecuritySeverity.MEDIUM,
      metadata: {
        isEnabled: setting.isEnabled,
        contestsEnabled: setting.contestsEnabled,
        pointsPerLesson: setting.pointsPerLesson,
        pointsPerQuizPass: setting.pointsPerQuizPass,
        pointsPerCourseComplete: setting.pointsPerCourseComplete,
      },
    });

    return setting;
  }

  /**
   * Idempotently awards loyalty points when loyalty program is active.
   * Prevents duplicate ledger awards for the same `(userId, eventType, referenceType, referenceId)`.
   */
  async awardLoyaltyPoints(input: AwardLoyaltyPointsInput) {
    if (input.pointsDelta === 0) {
      return { awarded: false, reason: 'ZERO_DELTA' };
    }

    const setting = await this.getLoyaltySettings();
    if (!setting.isEnabled && input.eventType !== LoyaltyEventType.ADMIN_ADJUSTMENT) {
      return { awarded: false, reason: 'LOYALTY_DISABLED' };
    }

    return this.prisma.$transaction(async (tx) => {
      if (input.referenceType && input.referenceId) {
        const duplicate = await tx.loyaltyPointLedger.findFirst({
          where: {
            userId: input.userId,
            eventType: input.eventType,
            referenceType: input.referenceType,
            referenceId: input.referenceId,
          },
          select: { id: true, balanceAfter: true },
        });
        if (duplicate) {
          return { awarded: false, reason: 'DUPLICATE_EVENT', entry: duplicate };
        }
      }

      const agg = await tx.loyaltyPointLedger.aggregate({
        where: { userId: input.userId },
        _sum: { pointsDelta: true },
      });
      const currentBalance = agg._sum.pointsDelta ?? 0;
      const balanceAfter = Math.max(0, currentBalance + input.pointsDelta);

      const entry = await tx.loyaltyPointLedger.create({
        data: {
          userId: input.userId,
          eventType: input.eventType,
          pointsDelta: input.pointsDelta,
          balanceAfter,
          badgeCode: input.badgeCode ?? null,
          referenceType: input.referenceType ?? null,
          referenceId: input.referenceId ?? null,
          note: input.note ?? null,
        },
      });

      return { awarded: true, entry };
    });
  }

  async adminAdjustLoyalty(dto: AdminAdjustLoyaltyDto, actor: AuthenticatedUser) {
    if (dto.pointsDelta === 0) {
      throw new AppException({
        code: 'LOYALTY_ZERO_ADJUSTMENT',
        title: 'Invalid Adjustment',
        detail: 'pointsDelta cannot be zero.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true, academyId: true },
    });
    if (!user) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'Target user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const result = await this.awardLoyaltyPoints({
      userId: dto.userId,
      eventType: LoyaltyEventType.ADMIN_ADJUSTMENT,
      pointsDelta: dto.pointsDelta,
      badgeCode: dto.badgeCode ?? null,
      note: dto.note.trim(),
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'LOYALTY_POINTS_ADJUSTED',
      entityType: 'loyalty_ledger',
      entityId: 'entry' in result && result.entry ? result.entry.id : dto.userId,
      severity: SecuritySeverity.MEDIUM,
      reason: dto.note.trim(),
      metadata: {
        targetUserId: dto.userId,
        pointsDelta: dto.pointsDelta,
        badgeCode: dto.badgeCode ?? null,
      },
    });

    return result;
  }

  async getMyLoyaltyOverview(actor: AuthenticatedUser, query: ListLoyaltyLedgerQueryDto) {
    const skip = (query.page - 1) * query.limit;

    const [setting, balanceAgg, badgeRows, items, total] = await Promise.all([
      this.getLoyaltySettings(),
      this.prisma.loyaltyPointLedger.aggregate({
        where: { userId: actor.userId },
        _sum: { pointsDelta: true },
      }),
      this.prisma.loyaltyPointLedger.findMany({
        where: { userId: actor.userId, badgeCode: { not: null } },
        select: { badgeCode: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.loyaltyPointLedger.findMany({
        where: { userId: actor.userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.loyaltyPointLedger.count({ where: { userId: actor.userId } }),
    ]);

    const distinctBadges = Array.from(
      new Map(
        badgeRows
          .filter((b): b is { badgeCode: string; createdAt: Date } => Boolean(b.badgeCode))
          .map((b) => [b.badgeCode, b.createdAt.toISOString()]),
      ).entries(),
    ).map(([badgeCode, awardedAtIso]) => ({ badgeCode, awardedAtIso }));

    return {
      settings: {
        isEnabled: setting.isEnabled,
        contestsEnabled: setting.contestsEnabled,
        pointsPerLesson: setting.pointsPerLesson,
        pointsPerQuizPass: setting.pointsPerQuizPass,
        pointsPerCourseComplete: setting.pointsPerCourseComplete,
        activeContestTitleAr: setting.activeContestTitleAr,
        activeContestTitleEn: setting.activeContestTitleEn,
      },
      pointsBalance: Math.max(0, balanceAgg._sum.pointsDelta ?? 0),
      badges: distinctBadges,
      ledger: {
        items,
        meta: buildPaginatedMeta(total, query.page, query.limit),
      },
    };
  }

  // ============================================================================
  // DIRECT NOTIFICATIONS & ACTION REQUESTS (persisted in `notifications` table)
  // ============================================================================

  async listMyNotifications(actor: AuthenticatedUser, query: ListNotificationsQueryDto) {
    const where: Prisma.NotificationWhereInput = { userId: actor.userId };
    if (query.filter === 'UNREAD') {
      where.readAt = null;
    } else if (query.filter === 'ACTION_REQUEST') {
      where.actionPath = { not: null };
    } else if (query.filter === 'NOTIFICATION') {
      where.actionPath = null;
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total, unreadCount, pendingActionCount] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        select: {
          id: true,
          type: true,
          titleAr: true,
          titleEn: true,
          bodyAr: true,
          bodyEn: true,
          actionPath: true,
          readAt: true,
          createdAt: true,
        },
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId: actor.userId, readAt: null } }),
      this.prisma.notification.count({
        where: { userId: actor.userId, readAt: null, actionPath: { not: null } },
      }),
    ]);

    return {
      items: items.map((n) => ({
        ...n,
        kind: n.actionPath ? 'ACTION_REQUEST' : 'NOTIFICATION',
      })),
      unreadCount,
      pendingActionCount,
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }

  async markNotificationRead(id: string, actor: AuthenticatedUser) {
    const existing = await this.prisma.notification.findUnique({
      where: { id },
      select: { id: true, userId: true, readAt: true },
    });
    if (!existing) {
      throw new AppException({
        code: 'NOTIFICATION_NOT_FOUND',
        title: 'Notification Not Found',
        detail: 'The requested notification does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    if (existing.userId !== actor.userId) {
      throw new ForbiddenException('You cannot modify another user notification.');
    }

    if (existing.readAt) {
      return { id: existing.id, readAt: existing.readAt };
    }

    return this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date() },
      select: { id: true, readAt: true },
    });
  }

  async markAllNotificationsRead(actor: AuthenticatedUser) {
    const result = await this.prisma.notification.updateMany({
      where: { userId: actor.userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updatedCount: result.count };
  }

  async sendDirectNotification(dto: CreateDirectNotificationDto, actor: AuthenticatedUser) {
    const target = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      include: { role: { select: { code: true } } },
    });
    if (!target) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'Target user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (target.role.code === 'SUPER_ADMIN' && actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only SUPER_ADMIN can send direct requests to a SUPER_ADMIN.');
    }

    const defaultActionPath =
      target.role.code === 'INSTRUCTOR' ? '/instructors/notifications' : '/clients/notifications';
    const resolvedActionPath =
      dto.kind === 'ACTION_REQUEST' ? dto.actionPath || defaultActionPath : null;

    const created = await this.prisma.notification.create({
      data: {
        userId: target.id,
        type: dto.type ?? NotificationType.SYSTEM,
        titleAr: dto.titleAr,
        titleEn: dto.titleEn,
        bodyAr: dto.bodyAr,
        bodyEn: dto.bodyEn,
        actionPath: resolvedActionPath,
      },
      select: {
        id: true,
        userId: true,
        type: true,
        titleAr: true,
        titleEn: true,
        bodyAr: true,
        bodyEn: true,
        actionPath: true,
        readAt: true,
        createdAt: true,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: dto.kind === 'ACTION_REQUEST' ? 'ACTION_REQUEST_SENT' : 'NOTIFICATION_SENT',
      entityType: 'notification',
      entityId: created.id,
      severity: dto.kind === 'ACTION_REQUEST' ? SecuritySeverity.MEDIUM : SecuritySeverity.LOW,
      metadata: {
        targetUserId: target.id,
        type: created.type,
        kind: dto.kind,
        hasActionPath: Boolean(resolvedActionPath),
      },
    });

    return {
      ...created,
      kind: created.actionPath ? 'ACTION_REQUEST' : 'NOTIFICATION',
    };
  }

  // ============================================================================
  // WEB PUSH SUBSCRIPTIONS (ONE-WAY, STRICT SSRF & OWNERSHIP GUARDS)
  // ============================================================================

  getPushPublicKey() {
    return this.webPush.getPublicKeyInfo();
  }

  async getMyPushStatus(actor: AuthenticatedUser) {
    const keyInfo = this.webPush.getPublicKeyInfo();
    const activeDevicesCount = await this.prisma.pushSubscription.count({
      where: { userId: actor.userId },
    });
    return {
      configured: keyInfo.configured,
      activeDevicesCount,
    };
  }

  async subscribePush(dto: PushSubscribeDto, actor: AuthenticatedUser, userAgent?: string) {
    const endpoint = dto.endpoint.trim();
    if (!isAllowedPushEndpoint(endpoint)) {
      throw new AppException({
        code: 'PUSH_ENDPOINT_REJECTED',
        title: 'Invalid Push Endpoint',
        detail: 'Push subscription endpoint must use HTTPS on a supported push provider.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    if (
      !isValidPushKey(
        dto.keys?.p256dh,
        PUSH_SECURITY_CONSTANTS.P256DH_MIN_LEN,
        PUSH_SECURITY_CONSTANTS.P256DH_MAX_LEN,
      ) ||
      !isValidPushKey(
        dto.keys?.auth,
        PUSH_SECURITY_CONSTANTS.AUTH_MIN_LEN,
        PUSH_SECURITY_CONSTANTS.AUTH_MAX_LEN,
      )
    ) {
      throw new AppException({
        code: 'PUSH_KEYS_INVALID',
        title: 'Invalid Push Keys',
        detail: 'Push subscription cryptographic keys are invalid.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const existing = await this.prisma.pushSubscription.findUnique({
      where: { endpoint },
      select: { id: true, userId: true },
    });

    // Prevent hijacking another user's push subscription endpoint
    if (existing && existing.userId !== actor.userId) {
      throw new ForbiddenException('Push endpoint is already registered to another account.');
    }

    const safeUserAgent = userAgent ? userAgent.slice(0, 300) : null;

    if (existing) {
      await this.prisma.pushSubscription.update({
        where: { id: existing.id },
        data: {
          p256dh: dto.keys.p256dh.trim(),
          auth: dto.keys.auth.trim(),
          userAgent: safeUserAgent,
          lastUsedAt: new Date(),
        },
      });
      return { subscribed: true, updated: true };
    }

    const currentCount = await this.prisma.pushSubscription.count({
      where: { userId: actor.userId },
    });
    if (currentCount >= PUSH_SECURITY_CONSTANTS.MAX_DEVICES_PER_USER) {
      // Remove oldest subscription for this user to keep device list strictly capped
      const oldest = await this.prisma.pushSubscription.findFirst({
        where: { userId: actor.userId },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (oldest) {
        await this.prisma.pushSubscription.delete({ where: { id: oldest.id } });
      }
    }

    await this.prisma.pushSubscription.create({
      data: {
        userId: actor.userId,
        endpoint,
        p256dh: dto.keys.p256dh.trim(),
        auth: dto.keys.auth.trim(),
        userAgent: safeUserAgent,
        lastUsedAt: new Date(),
      },
    });

    return { subscribed: true, updated: false };
  }

  async unsubscribePush(endpoint: string, actor: AuthenticatedUser) {
    const trimmed = endpoint.trim();
    const deleted = await this.prisma.pushSubscription.deleteMany({
      where: { userId: actor.userId, endpoint: trimmed },
    });
    return { unsubscribed: true, removedCount: deleted.count };
  }

  async getAdminPushStats() {
    return this.webPush.getStats();
  }

  // ============================================================================
  // ADMIN ONE-WAY BROADCASTS (SINGLE / ALL_STUDENTS / BY_TIER / BY_COURSE / ALL_INSTRUCTORS)
  // ============================================================================

  private async resolveBroadcastRecipientIds(
    dto: BroadcastAudienceDto,
    actor: AuthenticatedUser,
  ): Promise<{ userIds: string[]; targetRoleHint: 'STUDENT' | 'INSTRUCTOR' | 'MIXED' }> {
    if (dto.audience === 'SINGLE') {
      if (!dto.userId) {
        throw new AppException({
          code: 'BROADCAST_TARGET_REQUIRED',
          title: 'Target User Required',
          detail: 'userId is required for SINGLE audience.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
      const target = await this.prisma.user.findUnique({
        where: { id: dto.userId },
        select: { id: true, status: true, role: { select: { code: true } } },
      });
      if (!target) {
        throw new AppException({
          code: 'USER_NOT_FOUND',
          title: 'User Not Found',
          detail: 'Target user does not exist.',
          status: HttpStatus.NOT_FOUND,
        });
      }
      if (target.role.code === 'SUPER_ADMIN' && actor.roleCode !== 'SUPER_ADMIN') {
        throw new ForbiddenException('Only SUPER_ADMIN can send direct notifications to a SUPER_ADMIN.');
      }
      return {
        userIds: [target.id],
        targetRoleHint: target.role.code === 'INSTRUCTOR' ? 'INSTRUCTOR' : 'STUDENT',
      };
    }

    if (dto.audience === 'ALL_STUDENTS') {
      const users = await this.prisma.user.findMany({
        where: { role: { code: 'STUDENT' }, status: 'ACTIVE' },
        select: { id: true },
      });
      return { userIds: users.map((u) => u.id), targetRoleHint: 'STUDENT' };
    }

    if (dto.audience === 'ALL_INSTRUCTORS') {
      const users = await this.prisma.user.findMany({
        where: { role: { code: 'INSTRUCTOR' }, status: 'ACTIVE' },
        select: { id: true },
      });
      return { userIds: users.map((u) => u.id), targetRoleHint: 'INSTRUCTOR' };
    }

    if (dto.audience === 'BY_TIER') {
      if (!dto.tierCode) {
        throw new AppException({
          code: 'BROADCAST_TIER_REQUIRED',
          title: 'Account Tier Required',
          detail: 'tierCode is required for BY_TIER audience.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
      const users = await this.prisma.user.findMany({
        where: {
          role: { code: 'STUDENT' },
          status: 'ACTIVE',
          accountTier: { code: dto.tierCode },
        },
        select: { id: true },
      });
      return { userIds: users.map((u) => u.id), targetRoleHint: 'STUDENT' };
    }

    // BY_COURSE
    if (!dto.courseId) {
      throw new AppException({
        code: 'BROADCAST_COURSE_REQUIRED',
        title: 'Course Required',
        detail: 'courseId is required for BY_COURSE audience.',
        status: HttpStatus.BAD_REQUEST,
      });
    }
    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        courseId: dto.courseId,
        user: { status: 'ACTIVE' },
      },
      select: { userId: true },
    });
    return {
      userIds: Array.from(new Set(enrollments.map((e) => e.userId))),
      targetRoleHint: 'STUDENT',
    };
  }

  async previewBroadcastCount(dto: BroadcastAudienceDto, actor: AuthenticatedUser) {
    const { userIds } = await this.resolveBroadcastRecipientIds(dto, actor);
    const pushSubscribedDevices =
      userIds.length > 0
        ? await this.prisma.pushSubscription.count({
            where: { userId: { in: userIds } },
          })
        : 0;
    return {
      recipientsCount: userIds.length,
      pushSubscribedDevices,
      pushConfigured: this.webPush.getPublicKeyInfo().configured,
    };
  }

  async broadcastNotification(dto: BroadcastNotificationDto, actor: AuthenticatedUser) {
    const { userIds, targetRoleHint } = await this.resolveBroadcastRecipientIds(dto, actor);
    if (userIds.length === 0) {
      throw new AppException({
        code: 'BROADCAST_EMPTY_AUDIENCE',
        title: 'No Recipients',
        detail: 'No active users match the selected audience.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const defaultActionPath =
      targetRoleHint === 'INSTRUCTOR' ? '/instructors/notifications' : '/clients/notifications';
    const resolvedActionPath =
      dto.kind === 'ACTION_REQUEST' ? dto.actionPath || defaultActionPath : null;
    const notifType = dto.type ?? NotificationType.ANNOUNCEMENT;

    const CHUNK_SIZE = 500;
    let insertedCount = 0;
    for (let i = 0; i < userIds.length; i += CHUNK_SIZE) {
      const slice = userIds.slice(i, i + CHUNK_SIZE);
      const result = await this.prisma.notification.createMany({
        data: slice.map((userId) => ({
          userId,
          type: notifType,
          titleAr: dto.titleAr,
          titleEn: dto.titleEn,
          bodyAr: dto.bodyAr,
          bodyEn: dto.bodyEn,
          actionPath: resolvedActionPath,
        })),
      });
      insertedCount += result.count;
    }

    const auditAction =
      dto.audience === 'SINGLE'
        ? 'ADMIN_NOTIFICATION_SENT'
        : 'ADMIN_NOTIFICATION_BROADCAST';

    const pushRequested = dto.sendPush !== false;
    const pushPath = resolvedActionPath
      ? `/ar${resolvedActionPath}`
      : targetRoleHint === 'INSTRUCTOR'
        ? '/ar/instructors/notifications'
        : '/ar/clients/notifications';

    // Dispatch push asynchronously without blocking the HTTP response
    if (pushRequested) {
      void this.webPush
        .sendToUsers(userIds, {
          title: dto.titleAr,
          body: dto.bodyAr,
          actionPath: pushPath,
          tag: `infx-${dto.audience.toLowerCase()}-${Date.now()}`,
        })
        .catch(() => undefined);
    }

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: auditAction,
      entityType: 'notification_broadcast',
      entityId: dto.userId ?? dto.courseId ?? dto.tierCode ?? dto.audience,
      severity: dto.audience === 'SINGLE' ? SecuritySeverity.MEDIUM : SecuritySeverity.HIGH,
      metadata: {
        audience: dto.audience,
        kind: dto.kind,
        type: notifType,
        tierCode: dto.tierCode ?? null,
        courseId: dto.courseId ?? null,
        targetUserId: dto.userId ?? null,
        recipientsCount: insertedCount,
        sendPush: pushRequested,
        titleAr: dto.titleAr.slice(0, 120),
        titleEn: dto.titleEn.slice(0, 120),
        hasActionPath: Boolean(resolvedActionPath),
      },
    });

    return {
      sentCount: insertedCount,
      audience: dto.audience,
      pushQueued: pushRequested && this.webPush.getPublicKeyInfo().configured,
    };
  }

  async listBroadcastHistory(query: ListBroadcastHistoryQueryDto) {
    const where: Prisma.AuditLogWhereInput = {
      action: {
        in: [
          'ADMIN_NOTIFICATION_BROADCAST',
          'ADMIN_NOTIFICATION_SENT',
          'NOTIFICATION_SENT',
          'ACTION_REQUEST_SENT',
        ],
      },
    };
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
        select: {
          id: true,
          action: true,
          actorRoleCode: true,
          entityId: true,
          severity: true,
          sanitizedMetadata: true,
          createdAt: true,
          actor: {
            select: {
              id: true,
              fullName: true,
              academyId: true,
            },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: items.map(({ sanitizedMetadata, ...rest }) => ({
        ...rest,
        metadataJson: sanitizedMetadata,
      })),
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }

  async listUserNotificationsForAdmin(userId: string, actor: AuthenticatedUser) {
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { role: { select: { code: true } } },
    });
    if (!target) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'Target user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (
      actor.roleCode === 'SUPPORT_AGENT' &&
      target.role.code !== 'STUDENT' &&
      target.role.code !== 'INSTRUCTOR'
    ) {
      throw new ForbiddenException('Support agents cannot view staff notification history.');
    }

    const items = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        type: true,
        titleAr: true,
        titleEn: true,
        bodyAr: true,
        bodyEn: true,
        actionPath: true,
        readAt: true,
        createdAt: true,
      },
    });

    return {
      items: items.map((n) => ({
        ...n,
        kind: n.actionPath ? 'ACTION_REQUEST' : 'NOTIFICATION',
      })),
    };
  }
}

