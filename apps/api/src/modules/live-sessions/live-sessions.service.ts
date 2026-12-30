import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  AccountTierCode,
  BookingStatus,
  LiveSessionStatus,
  SecuritySeverity,
  VideoAssetStatus,
} from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  MEETING_PROVIDER_ADAPTER,
  type MeetingProviderAdapter,
} from './adapters/meeting-provider.adapter';
import type {
  CreateLiveSessionDto,
  LinkSessionRecordingDto,
  RecordAttendanceDto,
  UpdateLiveSessionDto,
} from './dto/live-sessions.dto';

@Injectable()
export class LiveSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    @Inject(MEETING_PROVIDER_ADAPTER) private readonly meetingProvider: MeetingProviderAdapter,
  ) {}

  async listUpcoming() {
    return this.prisma.liveSession.findMany({
      where: { status: { in: [LiveSessionStatus.SCHEDULED, LiveSessionStatus.LIVE] } },
      select: {
        id: true,
        titleAr: true,
        titleEn: true,
        descriptionAr: true,
        descriptionEn: true,
        startAt: true,
        endAt: true,
        timezone: true,
        capacity: true,
        bookedCount: true,
        requiredTier: true,
        status: true,
        recordingVideoAssetId: true,
        instructor: {
          select: {
            id: true,
            specialtyAr: true,
            specialtyEn: true,
            user: { select: { fullName: true, shortName: true } },
          },
        },
      },
      orderBy: { startAt: 'asc' },
    });
  }

  async listAdminSessions() {
    return this.prisma.liveSession.findMany({
      include: {
        instructor: {
          select: {
            id: true,
            user: { select: { fullName: true, shortName: true } },
          },
        },
        recordingVideoAsset: {
          select: { id: true, title: true, status: true },
        },
        _count: { select: { bookings: true } },
      },
      orderBy: { startAt: 'desc' },
    });
  }

  async createSession(dto: CreateLiveSessionDto, actor: AuthenticatedUser) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    if (endAt <= startAt) {
      throw new AppException({
        code: 'INVALID_TIME_RANGE',
        title: 'Invalid Session Window',
        detail: 'endAt must be strictly after startAt.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    let instructorId = dto.instructorId;
    if (actor.roleCode === 'INSTRUCTOR') {
      const ownProfile = await this.prisma.instructor.findUnique({
        where: { userId: actor.userId },
      });
      if (!ownProfile) {
        throw new AppException({
          code: 'INSTRUCTOR_PROFILE_REQUIRED',
          title: 'Instructor Profile Missing',
          detail: 'You need an approved instructor profile to schedule live sessions.',
          status: HttpStatus.FORBIDDEN,
        });
      }
      instructorId = ownProfile.id;
    }

    if (!instructorId) {
      const defaultInstructor = await this.prisma.instructor.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (defaultInstructor) {
        instructorId = defaultInstructor.id;
      } else {
        throw new AppException({
          code: 'INSTRUCTOR_REQUIRED',
          title: 'المحاضر مطلوب',
          detail: 'يرجى تحديد محاضر نشط للجلسة أولًا.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const room = await this.meetingProvider.createMeetingRoom({
      title: dto.titleEn,
      startAt,
      endAt,
    });

    return this.prisma.liveSession.create({
      data: {
        instructorId,
        titleAr: dto.titleAr,
        titleEn: dto.titleEn,
        descriptionAr: dto.descriptionAr,
        descriptionEn: dto.descriptionEn,
        startAt,
        endAt,
        timezone: dto.timezone ?? 'UTC',
        capacity: dto.capacity,
        bookedCount: 0,
        providerType: dto.providerType ?? room.providerType,
        externalMeetingRef: room.externalMeetingRef,
        requiredTier: dto.requiredTier,
        status: LiveSessionStatus.SCHEDULED,
      },
    });
  }

  async updateSession(
    liveSessionId: string,
    dto: UpdateLiveSessionDto,
    actor: AuthenticatedUser,
  ) {
    await this.assertSessionOwnership(liveSessionId, actor);
    const startAt = dto.startAt ? new Date(dto.startAt) : undefined;
    const endAt = dto.endAt ? new Date(dto.endAt) : undefined;
    if (startAt && endAt && endAt <= startAt) {
      throw new AppException({
        code: 'INVALID_TIME_RANGE',
        title: 'Invalid Session Window',
        detail: 'endAt must be strictly after startAt.',
        status: HttpStatus.BAD_REQUEST,
      });
    }
    return this.prisma.liveSession.update({
      where: { id: liveSessionId },
      data: {
        ...(dto.titleAr !== undefined ? { titleAr: dto.titleAr } : {}),
        ...(dto.titleEn !== undefined ? { titleEn: dto.titleEn } : {}),
        ...(dto.descriptionAr !== undefined ? { descriptionAr: dto.descriptionAr } : {}),
        ...(dto.descriptionEn !== undefined ? { descriptionEn: dto.descriptionEn } : {}),
        ...(startAt ? { startAt } : {}),
        ...(endAt ? { endAt } : {}),
        ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
        ...(dto.requiredTier !== undefined ? { requiredTier: dto.requiredTier } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
  }

  async deleteSession(liveSessionId: string, actor: AuthenticatedUser) {
    await this.assertSessionOwnership(liveSessionId, actor);
    await this.prisma.liveSession.delete({ where: { id: liveSessionId } });
    return { deleted: true, id: liveSessionId };
  }

  // ATOMIC SEAT BOOKING: Uses PostgreSQL row-level locking (FOR UPDATE) inside a transaction
  // so concurrent requests can NEVER exceed capacity (zero overbooking under race conditions).
  async bookSeat(liveSessionId: string, actor: AuthenticatedUser) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          capacity: number;
          booked_count: number;
          status: LiveSessionStatus;
          required_tier: string;
        }>
      >`SELECT id, capacity, booked_count, status, required_tier
        FROM live_sessions
        WHERE id = ${liveSessionId}::uuid
        FOR UPDATE`;

      const session = rows[0];
      if (!session || session.status === LiveSessionStatus.CANCELLED || session.status === LiveSessionStatus.ENDED) {
        throw new AppException({
          code: 'LIVE_SESSION_UNAVAILABLE',
          title: 'Session Unavailable',
          detail: 'This live session is not open for booking.',
          status: HttpStatus.NOT_FOUND,
        });
      }

      const requiredTier = await tx.accountTier.findUniqueOrThrow({
        where: { code: session.required_tier as any },
      });
      if (actor.tierRank < requiredTier.rank && actor.roleCode === 'STUDENT') {
        throw new AppException({
          code: 'TIER_ACCESS_DENIED',
          title: 'Tier Upgrade Required',
          detail: `This live session requires the ${session.required_tier} account tier.`,
          status: HttpStatus.FORBIDDEN,
        });
      }

      const existing = await tx.sessionBooking.findUnique({
        where: { liveSessionId_userId: { liveSessionId, userId: actor.userId } },
      });
      if (existing && (existing.status === BookingStatus.CONFIRMED || existing.status === BookingStatus.WAITLISTED)) {
        return existing;
      }

      if (actor.roleCode === 'STUDENT') {
        const actorUser = await tx.user.findUnique({
          where: { id: actor.userId },
          select: {
            id: true,
            accountTier: {
              select: {
                entitlement: {
                  select: {
                    monthlyLiveSessionsLimit: true,
                    allowPrivateVipSessions: true,
                  },
                },
              },
            },
          },
        });
        const entitlement = actorUser?.accountTier?.entitlement;

        if (
          entitlement &&
          session.required_tier === AccountTierCode.VIP_CLIENT &&
          !entitlement.allowPrivateVipSessions
        ) {
          throw new AppException({
            code: 'VIP_SESSION_NOT_ALLOWED',
            title: 'VIP Session Access Restricted',
            detail: 'Your account tier does not include access to private VIP live sessions.',
            status: HttpStatus.FORBIDDEN,
          });
        }

        if (entitlement && entitlement.monthlyLiveSessionsLimit !== null) {
          // Serialize per-user quota checks across concurrent booking transactions.
          await tx.$queryRaw`SELECT id FROM users WHERE id = ${actor.userId}::uuid FOR UPDATE`;
          const now = new Date();
          const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
          const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
          const monthlyCount = await tx.sessionBooking.count({
            where: {
              userId: actor.userId,
              liveSessionId: { not: liveSessionId },
              status: {
                in: [BookingStatus.CONFIRMED, BookingStatus.WAITLISTED, BookingStatus.ATTENDED],
              },
              bookedAt: { gte: monthStart, lt: nextMonthStart },
            },
          });

          if (monthlyCount >= entitlement.monthlyLiveSessionsLimit) {
            throw new AppException({
              code: 'MONTHLY_LIVE_SESSION_QUOTA_EXCEEDED',
              title: 'Monthly Live Session Limit Reached',
              detail: `Your tier allows up to ${entitlement.monthlyLiveSessionsLimit} live session booking(s) per month.`,
              status: HttpStatus.FORBIDDEN,
            });
          }
        }
      }

      const hasSeat = session.booked_count < session.capacity;
      const status = hasSeat ? BookingStatus.CONFIRMED : BookingStatus.WAITLISTED;

      const booking = existing
        ? await tx.sessionBooking.update({
            where: { id: existing.id },
            data: { status, bookedAt: new Date(), cancelledAt: null },
          })
        : await tx.sessionBooking.create({
            data: { liveSessionId, userId: actor.userId, status },
          });

      if (hasSeat) {
        // Double-safety conditional increment matches PostgreSQL CHECK (booked_count <= capacity).
        await tx.$executeRaw`
          UPDATE live_sessions
          SET booked_count = booked_count + 1, updated_at = NOW()
          WHERE id = ${liveSessionId}::uuid AND booked_count < capacity
        `;
      }

      return booking;
    });
  }

  // Cancels booking and AUTOMATICALLY promotes the earliest WAITLISTED user atomically.
  async cancelBooking(liveSessionId: string, actor: AuthenticatedUser) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM live_sessions WHERE id = ${liveSessionId}::uuid FOR UPDATE`;

      const booking = await tx.sessionBooking.findUnique({
        where: { liveSessionId_userId: { liveSessionId, userId: actor.userId } },
      });
      if (!booking || booking.status === BookingStatus.CANCELLED) {
        throw new AppException({
          code: 'BOOKING_NOT_FOUND',
          title: 'Booking Not Found',
          detail: 'No active booking found for this session.',
          status: HttpStatus.NOT_FOUND,
        });
      }

      const wasConfirmed = booking.status === BookingStatus.CONFIRMED;
      await tx.sessionBooking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.CANCELLED, cancelledAt: new Date() },
      });

      let promotedUserId: string | null = null;
      if (wasConfirmed) {
        const nextWaitlisted = await tx.sessionBooking.findFirst({
          where: { liveSessionId, status: BookingStatus.WAITLISTED },
          orderBy: { bookedAt: 'asc' },
        });

        if (nextWaitlisted) {
          await tx.sessionBooking.update({
            where: { id: nextWaitlisted.id },
            data: { status: BookingStatus.CONFIRMED },
          });
          promotedUserId = nextWaitlisted.userId;
        } else {
          await tx.$executeRaw`
            UPDATE live_sessions
            SET booked_count = GREATEST(0, booked_count - 1), updated_at = NOW()
            WHERE id = ${liveSessionId}::uuid
          `;
        }
      }

      return { cancelled: true, promotedUserId };
    });
  }

  async getJoinToken(liveSessionId: string, actor: AuthenticatedUser) {
    const session = await this.prisma.liveSession.findUnique({
      where: { id: liveSessionId },
      include: { instructor: true },
    });
    if (!session || !session.externalMeetingRef) {
      throw new AppException({
        code: 'LIVE_SESSION_NOT_FOUND',
        title: 'Session Not Found',
        detail: 'Live session or meeting room does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const isHost =
      actor.roleCode === 'SUPER_ADMIN' ||
      actor.roleCode === 'ACADEMY_MANAGER' ||
      session.instructor.userId === actor.userId;

    if (!isHost) {
      const booking = await this.prisma.sessionBooking.findUnique({
        where: { liveSessionId_userId: { liveSessionId, userId: actor.userId } },
      });
      if (!booking || (booking.status !== BookingStatus.CONFIRMED && booking.status !== BookingStatus.ATTENDED)) {
        throw new AppException({
          code: 'LIVE_BOOKING_REQUIRED',
          title: 'Confirmed Booking Required',
          detail: 'You need a confirmed booking to join this live session.',
          status: HttpStatus.FORBIDDEN,
        });
      }
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: { fullName: true },
    });

    return this.meetingProvider.createJoinToken({
      externalMeetingRef: session.externalMeetingRef,
      userId: actor.userId,
      displayName: user.fullName,
      isHost,
      ttlSeconds: 300,
    });
  }

  private async assertSessionOwnership(liveSessionId: string, actor: AuthenticatedUser) {
    const session = await this.prisma.liveSession.findUnique({
      where: { id: liveSessionId },
      include: { instructor: true },
    });
    if (!session) {
      throw new AppException({
        code: 'LIVE_SESSION_NOT_FOUND',
        title: 'Session Not Found',
        detail: 'Live session does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    const isAdmin = actor.roleCode === 'SUPER_ADMIN' || actor.roleCode === 'ACADEMY_MANAGER';
    if (!isAdmin && session.instructor.userId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'Instructors can only manage their own live sessions.',
        status: HttpStatus.FORBIDDEN,
      });
    }
    return session;
  }

  async recordAttendance(
    liveSessionId: string,
    dto: RecordAttendanceDto,
    actor: AuthenticatedUser,
  ) {
    await this.assertSessionOwnership(liveSessionId, actor);
    const isPresent = dto.attended ?? true;
    const minutes = dto.attendanceMinutes ?? (isPresent ? 30 : 0);

    return this.prisma.sessionBooking.update({
      where: { liveSessionId_userId: { liveSessionId, userId: dto.userId } },
      data: {
        status: isPresent ? BookingStatus.ATTENDED : BookingStatus.NO_SHOW,
        attendedAt: isPresent ? new Date() : null,
        attendanceMinutes: minutes,
      },
    });
  }

  async linkRecording(
    liveSessionId: string,
    dto: LinkSessionRecordingDto,
    actor: AuthenticatedUser,
  ) {
    await this.assertSessionOwnership(liveSessionId, actor);
    const asset = await this.prisma.videoAsset.findUnique({
      where: { id: dto.recordingVideoAssetId },
    });
    if (!asset || asset.status !== VideoAssetStatus.ENCRYPTED) {
      throw new AppException({
        code: 'VIDEO_ASSET_INVALID',
        title: 'Encrypted Asset Required',
        detail: 'Session recordings must link strictly to an encrypted VideoAsset.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const updated = await this.prisma.liveSession.update({
      where: { id: liveSessionId },
      data: { recordingVideoAssetId: asset.id },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'LIVE_RECORDING_LINKED',
      entityType: 'live_session',
      entityId: liveSessionId,
      severity: SecuritySeverity.MEDIUM,
      metadata: { recordingVideoAssetId: asset.id },
    });

    return updated;
  }
}
