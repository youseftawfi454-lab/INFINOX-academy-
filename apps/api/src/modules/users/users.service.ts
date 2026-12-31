import { ForbiddenException, HttpStatus, Injectable } from '@nestjs/common';
import {
  BookingStatus,
  Prisma,
  QuizAttemptStatus,
  SecuritySeverity,
  ThemeMode,
  TierSource,
  UserStatus,
} from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { CryptoService } from '../../common/crypto/crypto.service';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  buildInstructor360Analytics,
  type Instructor360Analytics,
} from '../instructors/instructor-analytics.helper';
import type {
  AdminAssignRoleDto,
  AdminListUsersQueryDto,
  AdminUpdateUserProfileDto,
  AdminUpdateUserStatusDto,
  AdminUpdateUserTierDto,
  ChangePasswordDto,
  UpdateProfileDto,
} from './dto/users.dto';

const SORT_FIELD_ALLOWLIST: Record<string, keyof Prisma.UserOrderByWithRelationInput> = {
  createdAt: 'createdAt',
  fullName: 'fullName',
  email: 'email',
  status: 'status',
  lastLoginAt: 'lastLoginAt',
};

const SAFE_USER_SELECT = {
  id: true,
  academyId: true,
  email: true,
  fullName: true,
  shortName: true,
  phoneMasked: true,
  preferredLocale: true,
  preferredTheme: true,
  status: true,
  tierSource: true,
  tierOverrideExpiresAt: true,
  certificateDisplayMode: true,
  emailVerifiedAt: true,
  mfaEnabled: true,
  lastLoginAt: true,
  suspendedAt: true,
  suspendReason: true,
  createdAt: true,
  updatedAt: true,
  role: {
    select: { id: true, code: true, nameAr: true, nameEn: true, requireMfa: true, recommendMfa: true },
  },
  accountTier: {
    select: { id: true, code: true, nameAr: true, nameEn: true, rank: true },
  },
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly auditLog: AuditLogService,
  ) {}

  private buildShortName(fullName: string): string {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length <= 1) return parts[0] ?? fullName;
    return `${parts[0]} ${parts[parts.length - 1][0]}.`;
  }

  async getMyProfile(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });
  }

  async updateMyProfile(userId: string, dto: UpdateProfileDto) {
    const data: Prisma.UserUpdateInput = {};
    if (dto.fullName !== undefined) {
      data.fullName = dto.fullName;
      data.shortName = this.buildShortName(dto.fullName);
    }
    if (dto.preferredLocale !== undefined) {
      data.preferredLocale = dto.preferredLocale;
    }
    if (dto.certificateDisplayMode !== undefined) {
      data.certificateDisplayMode = dto.certificateDisplayMode;
    }
    if (dto.preferredTheme !== undefined) {
      data.preferredTheme = dto.preferredTheme;
    }

    return this.prisma.user.update({
      where: { id: userId },
      data,
      select: SAFE_USER_SELECT,
    });
  }

  async updateMyTheme(userId: string, preferredTheme: ThemeMode) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { preferredTheme },
      select: { id: true, preferredTheme: true },
    });
  }

  async updateProfileById(targetUserId: string, dto: UpdateProfileDto, actor: AuthenticatedUser) {
    // Explicit ownership defense-in-depth inside service layer as well as guard layer.
    const isAdmin = actor.roleCode === 'SUPER_ADMIN' || actor.roleCode === 'ACADEMY_MANAGER';
    if (!isAdmin && targetUserId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'You cannot modify another user profile.',
        status: HttpStatus.FORBIDDEN,
      });
    }
    return this.updateMyProfile(targetUserId, dto);
  }

  async changePassword(userId: string, dto: ChangePasswordDto, currentSessionId?: string) {
    if (dto.newPassword === dto.currentPassword) {
      throw new AppException({
        code: 'AUTH_PASSWORD_SAME_AS_CURRENT',
        title: 'Invalid New Password',
        detail: 'New password must be different from your current password.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const valid = await this.crypto.verifyPassword(user.passwordHash, dto.currentPassword);
    if (!valid) {
      throw new AppException({
        code: 'AUTH_INVALID_CREDENTIALS',
        title: 'Invalid Password',
        detail: 'Current password is incorrect.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const newHash = await this.crypto.hashPassword(dto.newPassword);
    const revoked = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newHash, failedLoginAttempts: 0, lockedUntil: null },
      });
      return tx.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(currentSessionId ? { familyId: { not: currentSessionId } } : {}),
        },
        data: { revokedAt: new Date(), revokedReason: 'PASSWORD_CHANGED' },
      });
    });

    await this.auditLog.record({
      actorId: userId,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'user',
      entityId: userId,
      severity: SecuritySeverity.MEDIUM,
      metadata: { revokedOtherSessions: revoked.count },
    });

    return { changed: true, revokedOtherSessions: revoked.count };
  }

  async listUsers(query: AdminListUsersQueryDto) {
    const where: Prisma.UserWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.roleCode) where.role = { code: query.roleCode };
    if (query.accountTierCode) where.accountTier = { code: query.accountTierCode };
    if (query.activity === 'active_7d') {
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      where.lastLoginAt = { gte: since };
    } else if (query.activity === 'inactive_30d') {
      const before = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      where.lastLoginAt = { lt: before };
    } else if (query.activity === 'never_logged_in') {
      where.lastLoginAt = null;
    }

    if (query.search) {
      where.OR = [
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { academyId: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const sortField = SORT_FIELD_ALLOWLIST[query.sortBy ?? 'createdAt'] ?? 'createdAt';
    const orderBy: Prisma.UserOrderByWithRelationInput = { [sortField]: query.sortOrder };
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: {
          ...SAFE_USER_SELECT,
          fxboLink: {
            select: {
              fxboClientId: true,
              accountType: true,
              tradingAccountType: true,
              accountStatus: true,
              lastSyncedAt: true,
            },
          },
          instructorProfile: {
            select: { id: true },
          },
          _count: {
            select: {
              enrollments: true,
              certificates: true,
              quizAttempts: true,
              sessionBookings: true,
            },
          },
        },
        orderBy,
        skip,
        take: query.limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    const userIds = items.map((u) => u.id);
    const instructorIds = items
      .map((u) => u.instructorProfile?.id)
      .filter((id): id is string => Boolean(id));

    const [completedLessonGroups, enrollmentRows, instructorCourses] =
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
            instructorIds.length > 0
              ? this.prisma.course.findMany({
                  where: { instructorId: { in: instructorIds } },
                  select: {
                    id: true,
                    instructorId: true,
                    _count: { select: { enrollments: true } },
                  },
                })
              : Promise.resolve([]),
          ])
        : [[], [], []];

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

    const instStatsMap = new Map<string, { coursesCount: number; studentsCount: number }>();
    for (const c of instructorCourses) {
      const cur = instStatsMap.get(c.instructorId) ?? { coursesCount: 0, studentsCount: 0 };
      cur.coursesCount += 1;
      cur.studentsCount += c._count.enrollments;
      instStatsMap.set(c.instructorId, cur);
    }

    const enriched = items.map((item) => {
      const completedLessonsCount = completedMap.get(item.id) ?? 0;
      const totalEnrolledLessonsCount = totalLessonsMap.get(item.id) ?? 0;
      const pStats = progressSumMap.get(item.id);
      const overallProgressPercent =
        pStats && pStats.count > 0 ? Math.round(pStats.sum / pStats.count) : 0;
      const instStats = item.instructorProfile?.id
        ? instStatsMap.get(item.instructorProfile.id)
        : undefined;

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
          instructorCoursesCount: instStats?.coursesCount ?? 0,
          instructorStudentsCount: instStats?.studentsCount ?? 0,
        },
      };
    });

    return {
      items: enriched,
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }

  async getUserById(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });
    if (!user) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'The requested user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    return user;
  }

  async getUserOverview(targetId: string, actor: AuthenticatedUser) {
    const user = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: {
        ...SAFE_USER_SELECT,
        role: {
          select: {
            id: true,
            code: true,
            nameAr: true,
            nameEn: true,
            requireMfa: true,
            recommendMfa: true,
            rolePermissions: {
              select: {
                permission: { select: { code: true, resource: true, action: true } },
              },
            },
          },
        },
        accountTier: {
          select: {
            id: true,
            code: true,
            nameAr: true,
            nameEn: true,
            rank: true,
            entitlement: {
              select: {
                maxCourseLevelOrder: true,
                allowExclusiveCourses: true,
                allowAllBooks: true,
                monthlyLiveSessionsLimit: true,
                allowPrivateVipSessions: true,
                quizMaxAttempts: true,
                quizCooldownHours: true,
                maxConcurrentVideoDevices: true,
                maxRegisteredDevices: true,
                certificateEligible: true,
                exclusiveCertificatesEligible: true,
              },
            },
          },
        },
        fxboLink: {
          select: {
            id: true,
            fxboClientId: true,
            accountType: true,
            tradingAccountType: true,
            accountStatus: true,
            kycSyncStatus: true,
            lastSyncedAt: true,
            syncErrorCount: true,
            lastSyncErrorCode: true,
          },
        },
        kycRecord: {
          select: {
            id: true,
            status: true,
            providerName: true,
            externalKycRef: true,
            sanitizedRejectReason: true,
            verifiedAt: true,
            expiresAt: true,
            updatedAt: true,
          },
        },
        instructorProfile: {
          select: {
            id: true,
            bioAr: true,
            bioEn: true,
            specialtyAr: true,
            specialtyEn: true,
            isVerified: true,
            isActive: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'The requested user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    // SUPPORT_AGENT may inspect student/instructor accounts only, never staff/admin profiles.
    if (
      actor.roleCode === 'SUPPORT_AGENT' &&
      user.role.code !== 'STUDENT' &&
      user.role.code !== 'INSTRUCTOR'
    ) {
      throw new ForbiddenException('Support agents cannot view staff or administrator profiles.');
    }

    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    const [
      availableTiers,
      enrollments,
      sessionBookings,
      monthlyBookedSessionsCount,
      quizAttempts,
      certificates,
      loyaltyAgg,
      loyaltyLedger,
      activeRefreshSessions,
      activeVideoSessions,
      videoIncidents,
      sentNotifications,
      auditActivity,
      courseReviews,
    ] = await Promise.all([
      this.prisma.accountTier.findMany({
        where: { isActive: true },
        orderBy: { rank: 'asc' },
        select: { id: true, code: true, nameAr: true, nameEn: true, rank: true },
      }),
      this.prisma.enrollment.findMany({
        where: { userId: targetId },
        orderBy: { enrolledAt: 'desc' },
        take: 50,
        select: {
          id: true,
          progressPercent: true,
          enrolledAt: true,
          lastAccessedAt: true,
          completedAt: true,
          course: {
            select: {
              id: true,
              slug: true,
              titleAr: true,
              titleEn: true,
              requiredTier: true,
              instructor: {
                select: {
                  id: true,
                  user: { select: { fullName: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.sessionBooking.findMany({
        where: { userId: targetId },
        orderBy: { bookedAt: 'desc' },
        take: 50,
        select: {
          id: true,
          status: true,
          bookedAt: true,
          attendedAt: true,
          attendanceMinutes: true,
          liveSession: {
            select: {
              id: true,
              titleAr: true,
              titleEn: true,
              startAt: true,
              endAt: true,
              requiredTier: true,
              status: true,
            },
          },
        },
      }),
      this.prisma.sessionBooking.count({
        where: {
          userId: targetId,
          status: { not: BookingStatus.CANCELLED },
          bookedAt: { gte: monthStart },
        },
      }),
      this.prisma.quizAttempt.findMany({
        where: { userId: targetId },
        orderBy: { startedAt: 'desc' },
        take: 50,
        select: {
          id: true,
          attemptNumber: true,
          status: true,
          startedAt: true,
          submittedAt: true,
          earnedPoints: true,
          totalPoints: true,
          scorePercent: true,
          passed: true,
          quiz: {
            select: {
              id: true,
              titleAr: true,
              titleEn: true,
              passScorePercent: true,
              course: { select: { id: true, titleAr: true, titleEn: true } },
            },
          },
        },
      }),
      this.prisma.certificate.findMany({
        where: { userId: targetId },
        orderBy: { issuedAt: 'desc' },
        take: 50,
        select: {
          id: true,
          serialCode: true,
          issuedAt: true,
          revokedAt: true,
          revokeReason: true,
          course: {
            select: {
              id: true,
              titleAr: true,
              titleEn: true,
              instructor: {
                select: {
                  id: true,
                  specialtyAr: true,
                  specialtyEn: true,
                  user: { select: { fullName: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.loyaltyPointLedger.aggregate({
        where: { userId: targetId },
        _sum: { pointsDelta: true },
      }),
      this.prisma.loyaltyPointLedger.findMany({
        where: { userId: targetId },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          eventType: true,
          pointsDelta: true,
          balanceAfter: true,
          badgeCode: true,
          note: true,
          createdAt: true,
        },
      }),
      this.prisma.refreshToken.findMany({
        where: { userId: targetId, revokedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          familyId: true,
          portalType: true,
          deviceLabel: true,
          createdAt: true,
          expiresAt: true,
        },
      }),
      this.prisma.videoAccessSession.findMany({
        where: { userId: targetId, revokedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { lastHeartbeatAt: 'desc' },
        take: 20,
        select: {
          id: true,
          platform: true,
          lastHeartbeatAt: true,
          expiresAt: true,
          videoAsset: { select: { id: true, title: true } },
        },
      }),
      this.prisma.videoSecurityIncident.findMany({
        where: { userId: targetId },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          incidentType: true,
          severity: true,
          status: true,
          createdAt: true,
          videoAsset: { select: { id: true, title: true } },
        },
      }),
      this.prisma.notification.findMany({
        where: { userId: targetId },
        orderBy: { createdAt: 'desc' },
        take: 30,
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
      this.prisma.auditLog.findMany({
        where: {
          OR: [{ actorId: targetId }, { entityType: 'user', entityId: targetId }],
        },
        orderBy: { createdAt: 'desc' },
        take: 40,
        select: {
          id: true,
          actorId: true,
          actorRoleCode: true,
          action: true,
          entityType: true,
          entityId: true,
          severity: true,
          reason: true,
          createdAt: true,
        },
      }),
      this.prisma.courseReview.findMany({
        where: { studentUserId: targetId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          rating: true,
          comment: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          course: { select: { id: true, slug: true, titleAr: true, titleEn: true } },
        },
      }),
    ]);

    let instructorSummary: Instructor360Analytics | null = null;

    if (user.instructorProfile) {
      instructorSummary = await buildInstructor360Analytics(
        this.prisma,
        user.instructorProfile.id,
        { mode: 'admin' },
      );
    }

    const certificatesByInstructorMap = new Map<
      string,
      {
        instructorId: string;
        instructorName: string;
        specialtyAr: string;
        specialtyEn: string;
        certificatesCount: number;
        courseTitlesAr: Set<string>;
        courseTitlesEn: Set<string>;
      }
    >();
    for (const cert of certificates) {
      if (cert.revokedAt) continue;
      const inst = cert.course.instructor;
      if (!inst) continue;
      const existing = certificatesByInstructorMap.get(inst.id);
      if (!existing) {
        certificatesByInstructorMap.set(inst.id, {
          instructorId: inst.id,
          instructorName: inst.user.fullName,
          specialtyAr: inst.specialtyAr,
          specialtyEn: inst.specialtyEn,
          certificatesCount: 1,
          courseTitlesAr: new Set([cert.course.titleAr]),
          courseTitlesEn: new Set([cert.course.titleEn]),
        });
      } else {
        existing.certificatesCount += 1;
        existing.courseTitlesAr.add(cert.course.titleAr);
        existing.courseTitlesEn.add(cert.course.titleEn);
      }
    }
    const certificatesByInstructor = Array.from(certificatesByInstructorMap.values())
      .sort((a, b) => b.certificatesCount - a.certificatesCount)
      .map((r) => ({
        instructorId: r.instructorId,
        instructorName: r.instructorName,
        specialtyAr: r.specialtyAr,
        specialtyEn: r.specialtyEn,
        certificatesCount: r.certificatesCount,
        courseTitlesAr: Array.from(r.courseTitlesAr),
        courseTitlesEn: Array.from(r.courseTitlesEn),
      }));

    const avgCompletion =
      enrollments.length > 0
        ? Math.round(
            enrollments.reduce((acc, e) => acc + (e.progressPercent ?? 0), 0) / enrollments.length,
          )
        : 0;

    return {
      user: {
        id: user.id,
        academyId: user.academyId,
        email: user.email,
        fullName: user.fullName,
        shortName: user.shortName,
        phoneMasked: user.phoneMasked,
        preferredLocale: user.preferredLocale,
        preferredTheme: user.preferredTheme,
        status: user.status,
        tierSource: user.tierSource,
        tierOverrideExpiresAt: user.tierOverrideExpiresAt,
        certificateDisplayMode: user.certificateDisplayMode,
        emailVerifiedAt: user.emailVerifiedAt,
        mfaEnabled: user.mfaEnabled,
        lastLoginAt: user.lastLoginAt,
        suspendedAt: user.suspendedAt,
        suspendReason: user.suspendReason,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        role: {
          id: user.role.id,
          code: user.role.code,
          nameAr: user.role.nameAr,
          nameEn: user.role.nameEn,
          requireMfa: user.role.requireMfa,
          recommendMfa: user.role.recommendMfa,
          permissions: user.role.rolePermissions.map((rp) => rp.permission.code),
        },
        accountTier: user.accountTier,
      },
      fxboLink: user.fxboLink,
      kycRecord: user.kycRecord,
      availableTiers,
      metrics: {
        averageCourseCompletion: avgCompletion,
        enrolledCoursesCount: enrollments.length,
        completedCoursesCount: enrollments.filter((e) => Boolean(e.completedAt)).length,
        monthlyBookedSessionsCount,
        pendingEssayGradingsCount: quizAttempts.filter(
          (a) => a.status === QuizAttemptStatus.PENDING_MANUAL_REVIEW,
        ).length,
        certificatesCount: certificates.filter((c) => !c.revokedAt).length,
        loyaltyBalance: Math.max(0, loyaltyAgg._sum.pointsDelta ?? 0),
        activeSessionsCount: activeRefreshSessions.length,
        openVideoIncidentsCount: videoIncidents.filter((i) => i.status === 'OPEN').length,
      },
      enrollments: enrollments.map((e) => ({
        ...e,
        instructorId: e.course.instructor?.id ?? null,
        instructorName: e.course.instructor?.user?.fullName ?? null,
      })),
      sessionBookings,
      quizAttempts,
      certificates: certificates.map((c) => ({
        ...c,
        instructorId: c.course.instructor?.id ?? null,
        instructorName: c.course.instructor?.user?.fullName ?? null,
      })),
      certificatesByInstructor,
      courseReviews,
      loyalty: {
        balance: Math.max(0, loyaltyAgg._sum.pointsDelta ?? 0),
        ledger: loyaltyLedger,
      },
      security: {
        activeRefreshSessions,
        activeVideoSessions,
        videoIncidents,
      },
      notifications: sentNotifications.map((n) => ({
        ...n,
        kind: n.actionPath ? 'ACTION_REQUEST' : 'NOTIFICATION',
      })),
      instructor: instructorSummary,
      auditActivity,
    };
  }

  async updateUserProfileByAdmin(
    targetId: string,
    dto: AdminUpdateUserProfileDto,
    actor: AuthenticatedUser,
  ) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      include: { role: true, instructorProfile: true },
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
      throw new ForbiddenException('Only SUPER_ADMIN can edit a SUPER_ADMIN profile.');
    }

    const userData: Prisma.UserUpdateInput = {};
    if (dto.fullName !== undefined) {
      userData.fullName = dto.fullName;
      userData.shortName = this.buildShortName(dto.fullName);
    }
    if (dto.phoneMasked !== undefined) userData.phoneMasked = dto.phoneMasked;
    if (dto.preferredLocale !== undefined) userData.preferredLocale = dto.preferredLocale;
    if (dto.certificateDisplayMode !== undefined) {
      userData.certificateDisplayMode = dto.certificateDisplayMode;
    }

    const hasInstructorUpdate =
      dto.bioAr !== undefined ||
      dto.bioEn !== undefined ||
      dto.specialtyAr !== undefined ||
      dto.specialtyEn !== undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      const row =
        Object.keys(userData).length > 0
          ? await tx.user.update({
              where: { id: targetId },
              data: userData,
              select: SAFE_USER_SELECT,
            })
          : await tx.user.findUniqueOrThrow({
              where: { id: targetId },
              select: SAFE_USER_SELECT,
            });

      if (hasInstructorUpdate && target.instructorProfile) {
        const instData: Prisma.InstructorUpdateInput = {};
        if (dto.bioAr !== undefined) instData.bioAr = dto.bioAr;
        if (dto.bioEn !== undefined) instData.bioEn = dto.bioEn;
        if (dto.specialtyAr !== undefined) instData.specialtyAr = dto.specialtyAr;
        if (dto.specialtyEn !== undefined) instData.specialtyEn = dto.specialtyEn;
        await tx.instructor.update({
          where: { id: target.instructorProfile.id },
          data: instData,
        });
      }

      return row;
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'USER_PROFILE_UPDATED',
      entityType: 'user',
      entityId: targetId,
      severity: SecuritySeverity.MEDIUM,
      metadata: {
        updatedUserFields: Object.keys(userData),
        updatedInstructorFields:
          hasInstructorUpdate && target.instructorProfile
            ? (['bioAr', 'bioEn', 'specialtyAr', 'specialtyEn'] as const).filter(
                (field) => dto[field] !== undefined,
              )
            : [],
        previousLocale: target.preferredLocale,
        nextLocale: updated.preferredLocale,
      },
    });

    return updated;
  }

  async updateUserTier(targetId: string, dto: AdminUpdateUserTierDto, actor: AuthenticatedUser) {
    const [target, tier] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: targetId },
        include: { role: true, accountTier: true },
      }),
      this.prisma.accountTier.findFirst({
        where: { code: dto.tierCode, isActive: true },
      }),
    ]);

    if (!target) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'Target user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (!tier) {
      throw new AppException({
        code: 'TIER_NOT_FOUND',
        title: 'Tier Not Found',
        detail: 'The requested account tier does not exist or is inactive.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    if (target.role.code === 'SUPER_ADMIN' && actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Only SUPER_ADMIN can modify the tier of a SUPER_ADMIN account.');
    }

    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      throw new AppException({
        code: 'INVALID_EXPIRES_AT',
        title: 'Invalid Date',
        detail: 'expiresAt must be a valid ISO timestamp.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const updated = await this.prisma.user.update({
      where: { id: targetId },
      data: {
        accountTierId: tier.id,
        tierSource: TierSource.MANUAL_OVERRIDE,
        tierOverrideExpiresAt: expiresAt,
      },
      select: SAFE_USER_SELECT,
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'USER_TIER_UPDATED',
      entityType: 'user',
      entityId: targetId,
      severity: SecuritySeverity.HIGH,
      reason: dto.reason,
      metadata: {
        previousTier: target.accountTier.code,
        nextTier: tier.code,
        expiresAt: expiresAt ? expiresAt.toISOString() : null,
      },
    });

    return updated;
  }

  async revokeUserSession(targetId: string, sessionFamilyId: string, actor: AuthenticatedUser) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      include: { role: true },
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
      throw new ForbiddenException('Only SUPER_ADMIN can revoke sessions of a SUPER_ADMIN account.');
    }

    const result = await this.prisma.refreshToken.updateMany({
      where: { userId: targetId, familyId: sessionFamilyId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'ADMIN_SESSION_REVOKED' },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'ADMIN_SESSION_REVOKED',
      entityType: 'user',
      entityId: targetId,
      severity: SecuritySeverity.MEDIUM,
      metadata: { sessionFamilyId, revokedCount: result.count },
    });

    return { revokedCount: result.count };
  }

  async updateUserStatus(targetId: string, dto: AdminUpdateUserStatusDto, actor: AuthenticatedUser) {
    const isDeactivating = dto.status === UserStatus.SUSPENDED || dto.status === UserStatus.LOCKED;
    if (targetId === actor.userId && isDeactivating) {
      throw new AppException({
        code: 'CANNOT_SUSPEND_SELF',
        title: 'Invalid Operation',
        detail: 'You cannot suspend or deactivate your own account.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      include: { role: true },
    });
    if (!target) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'Target user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    // Lockout protection: cannot suspend/lock the last active SUPER_ADMIN or allow manager to modify SUPER_ADMIN.
    if (target.role.code === 'SUPER_ADMIN') {
      if (actor.roleCode !== 'SUPER_ADMIN') {
        throw new AppException({
          code: 'RBAC_FORBIDDEN',
          title: 'Forbidden',
          detail: 'Only a SUPER_ADMIN can change the status of a SUPER_ADMIN.',
          status: HttpStatus.FORBIDDEN,
        });
      }
      if (isDeactivating) {
        const activeAdmins = await this.prisma.user.count({
          where: { role: { code: 'SUPER_ADMIN' }, status: UserStatus.ACTIVE },
        });
        if (activeAdmins <= 1) {
          throw new AppException({
            code: 'LAST_SUPER_ADMIN_LOCKOUT',
            title: 'Protected Account',
            detail: 'Cannot suspend or deactivate the last active SUPER_ADMIN account.',
            status: HttpStatus.CONFLICT,
          });
        }
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id: targetId },
        data: {
          status: dto.status,
          suspendedAt: isDeactivating ? new Date() : null,
          suspendReason: isDeactivating ? dto.reason : null,
        },
        select: SAFE_USER_SELECT,
      });

      if (isDeactivating) {
        await tx.refreshToken.updateMany({
          where: { userId: targetId, revokedAt: null },
          data: {
            revokedAt: new Date(),
            revokedReason: dto.status === UserStatus.LOCKED ? 'ADMIN_DEACTIVATED' : 'ADMIN_SUSPENDED',
          },
        });
        // Privacy hygiene: stop delivering Web Push alerts to suspended/locked accounts immediately
        await tx.pushSubscription.deleteMany({
          where: { userId: targetId },
        });
      }

      return row;
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action:
        dto.status === UserStatus.SUSPENDED
          ? 'ADMIN_USER_SUSPENDED'
          : dto.status === UserStatus.LOCKED
            ? 'ADMIN_USER_CANCELLED'
            : 'ADMIN_USER_STATUS_UPDATED',
      entityType: 'user',
      entityId: targetId,
      severity: isDeactivating ? SecuritySeverity.CRITICAL : SecuritySeverity.HIGH,
      reason: dto.reason,
      metadata: { previousStatus: target.status, nextStatus: dto.status },
    });

    return updated;
  }

  async assignRole(targetId: string, dto: AdminAssignRoleDto, actor: AuthenticatedUser) {
    const role = await this.prisma.role.findUnique({ where: { id: dto.roleId } });
    if (!role) {
      throw new AppException({
        code: 'ROLE_NOT_FOUND',
        title: 'Role Not Found',
        detail: 'The specified role does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      include: { role: true },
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
      (target.role.code === 'SUPER_ADMIN' || role.code === 'SUPER_ADMIN') &&
      actor.roleCode !== 'SUPER_ADMIN'
    ) {
      throw new AppException({
        code: 'RBAC_FORBIDDEN',
        title: 'Forbidden',
        detail: 'Only a SUPER_ADMIN can assign or modify a SUPER_ADMIN role.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (
        target.role.code === 'SUPER_ADMIN' &&
        role.code !== 'SUPER_ADMIN' &&
        target.status === UserStatus.ACTIVE
      ) {
        const activeAdmins = await tx.user.count({
          where: { role: { code: 'SUPER_ADMIN' }, status: UserStatus.ACTIVE },
        });
        if (activeAdmins <= 1) {
          throw new AppException({
            code: 'LAST_SUPER_ADMIN_LOCKOUT',
            title: 'Protected Account',
            detail: 'Cannot demote the last active SUPER_ADMIN account.',
            status: HttpStatus.CONFLICT,
          });
        }
      }

      const row = await tx.user.update({
        where: { id: targetId },
        data: { roleId: role.id },
        select: SAFE_USER_SELECT,
      });
      await tx.refreshToken.updateMany({
        where: { userId: targetId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'ROLE_CHANGED' },
      });
      return row;
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'ADMIN_USER_ROLE_CHANGED',
      entityType: 'user',
      entityId: targetId,
      severity: SecuritySeverity.CRITICAL,
      reason: dto.reason,
      metadata: { previousRole: target.role.code, nextRole: role.code },
    });

    return updated;
  }

  async forceLogout(targetId: string, actor: AuthenticatedUser, reason: string) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      include: { role: true },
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
      throw new ForbiddenException('Only SUPER_ADMIN can force-logout a SUPER_ADMIN account.');
    }

    const [result] = await this.prisma.$transaction([
      this.prisma.refreshToken.updateMany({
        where: { userId: targetId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'ADMIN_FORCE_LOGOUT' },
      }),
      // Privacy hygiene: clear registered Web Push devices when sessions are forcibly revoked
      this.prisma.pushSubscription.deleteMany({
        where: { userId: targetId },
      }),
    ]);

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'ADMIN_FORCE_LOGOUT',
      entityType: 'user',
      entityId: targetId,
      severity: SecuritySeverity.HIGH,
      reason,
      metadata: { revokedSessions: result.count },
    });

    return { revokedSessions: result.count };
  }
}
