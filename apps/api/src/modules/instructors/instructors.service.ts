import { HttpStatus, Injectable } from '@nestjs/common';
import {
  InstructorComplianceStatus,
  PortalType,
  Prisma,
  PublishStatus,
  QuestionStatus,
  ReviewStatus,
  SecuritySeverity,
} from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  buildInstructor360Analytics,
  getBatchedInstructorBadges,
} from './instructor-analytics.helper';
import type {
  AnswerStudentQuestionDto,
  AskStudentQuestionDto,
  CreateInstructorContractDto,
  CreateInstructorDto,
  ListInstructorAttendanceQueryDto,
  ListInstructorsQueryDto,
  ListStudentQuestionsQueryDto,
  ModerateStudentQuestionDto,
  RecordInstructorAttendanceDto,
  UpdateInstructorContractDto,
  UpdateInstructorDto,
} from './dto/instructors.dto';

const SORT_ALLOWLIST: Record<string, keyof Prisma.InstructorOrderByWithRelationInput> = {
  createdAt: 'createdAt',
  specialtyEn: 'specialtyEn',
  isVerified: 'isVerified',
};

@Injectable()
export class InstructorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async list(query: ListInstructorsQueryDto) {
    const where: Prisma.InstructorWhereInput = {};
    if (query.verifiedOnly) where.isVerified = true;
    if (query.activeOnly) where.isActive = true;
    if (query.search) {
      where.OR = [
        { specialtyAr: { contains: query.search, mode: 'insensitive' } },
        { specialtyEn: { contains: query.search, mode: 'insensitive' } },
        { user: { fullName: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const sortField = SORT_ALLOWLIST[query.sortBy ?? 'createdAt'] ?? 'createdAt';
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.instructor.findMany({
        where,
        select: {
          id: true,
          bioAr: true,
          bioEn: true,
          specialtyAr: true,
          specialtyEn: true,
          avatarObjectKey: true,
          isVerified: true,
          isActive: true,
          createdAt: true,
          user: { select: { fullName: true, shortName: true } },
          _count: {
            select: {
              courses: { where: { publishStatus: PublishStatus.PUBLISHED } },
              liveSessions: true,
            },
          },
        },
        orderBy: { [sortField]: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.instructor.count({ where }),
    ]);

    const badgeMap = await getBatchedInstructorBadges(
      this.prisma,
      items.map((item) => item.id),
    );

    return {
      items: items.map((item) => ({
        ...item,
        metrics: badgeMap.get(item.id) ?? {
          studentsCount: 0,
          certificatesIssuedCount: 0,
          certifiedStudentsCount: 0,
          averageCourseRating: null,
          courseReviewsCount: 0,
        },
      })),
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }

  async getMySummary(actor: AuthenticatedUser, studentSearch?: string) {
    const profile = await this.getInstructorByUserIdOrThrow(actor.userId);
    const analytics = await buildInstructor360Analytics(this.prisma, profile.id, {
      mode: 'self',
      studentSearch,
    });
    if (!analytics) {
      throw new AppException({
        code: 'INSTRUCTOR_NOT_FOUND',
        title: 'Instructor Profile Not Found',
        detail: 'No active instructor profile is linked to your account.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    return analytics;
  }

  async getAdminInstructor360(instructorOrUserId: string, studentSearch?: string) {
    const existing =
      (await this.prisma.instructor.findUnique({
        where: { id: instructorOrUserId },
        select: { id: true },
      })) ??
      (await this.prisma.instructor.findUnique({
        where: { userId: instructorOrUserId },
        select: { id: true },
      }));

    if (!existing) {
      throw new AppException({
        code: 'INSTRUCTOR_NOT_FOUND',
        title: 'Instructor Not Found',
        detail: 'The requested instructor profile does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const analytics = await buildInstructor360Analytics(this.prisma, existing.id, {
      mode: 'admin',
      studentSearch,
    });
    if (!analytics) {
      throw new AppException({
        code: 'INSTRUCTOR_NOT_FOUND',
        title: 'Instructor Not Found',
        detail: 'The requested instructor profile does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    return analytics;
  }

  async getById(id: string) {
    const instructor = await this.prisma.instructor.findUnique({
      where: { id },
      select: {
        id: true,
        bioAr: true,
        bioEn: true,
        specialtyAr: true,
        specialtyEn: true,
        avatarObjectKey: true,
        isVerified: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        user: { select: { fullName: true, shortName: true } },
        courses: {
          where: { publishStatus: PublishStatus.PUBLISHED },
          select: {
            id: true,
            slug: true,
            titleAr: true,
            titleEn: true,
            publishStatus: true,
            requiredTier: true,
          },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
    if (!instructor) {
      throw new AppException({
        code: 'INSTRUCTOR_NOT_FOUND',
        title: 'Instructor Not Found',
        detail: 'The requested instructor profile does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const ratingSummary = await this.prisma.instructorRating.aggregate({
      where: { instructorId: id, status: ReviewStatus.APPROVED },
      _avg: { rating: true },
      _count: { _all: true },
    });

    return {
      ...instructor,
      ratingSummary: {
        averageRating: ratingSummary._avg.rating
          ? Math.round(ratingSummary._avg.rating * 100) / 100
          : null,
        approvedCount: ratingSummary._count._all,
      },
    };
  }

  async create(dto: CreateInstructorDto, actor: AuthenticatedUser) {
    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      include: { role: true },
    });
    if (!user) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'Target user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (user.role.code === 'SUPER_ADMIN' || user.role.code === 'ACADEMY_MANAGER') {
      throw new AppException({
        code: 'RBAC_FORBIDDEN',
        title: 'Protected Role',
        detail: 'Cannot overwrite SUPER_ADMIN or ACADEMY_MANAGER role by creating an instructor profile.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const existing = await this.prisma.instructor.findUnique({ where: { userId: dto.userId } });
    if (existing) {
      throw new AppException({
        code: 'INSTRUCTOR_ALREADY_EXISTS',
        title: 'Profile Exists',
        detail: 'This user already has an instructor profile.',
        status: HttpStatus.CONFLICT,
      });
    }

    const instructorRole = await this.prisma.role.findUniqueOrThrow({
      where: { code: 'INSTRUCTOR' },
    });

    const created = await this.prisma.$transaction(async (tx) => {
      if (user.roleId !== instructorRole.id) {
        await tx.user.update({
          where: { id: dto.userId },
          data: { roleId: instructorRole.id },
        });
        await tx.refreshToken.updateMany({
          where: { userId: dto.userId, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: 'ROLE_CHANGED' },
        });
      }

      return tx.instructor.create({
        data: {
          userId: dto.userId,
          bioAr: dto.bioAr,
          bioEn: dto.bioEn,
          specialtyAr: dto.specialtyAr,
          specialtyEn: dto.specialtyEn,
          avatarObjectKey: dto.avatarObjectKey ?? null,
          isVerified: dto.isVerified ?? false,
          isActive: true,
        },
      });
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'INSTRUCTOR_ASSIGNED',
      entityType: 'instructor',
      entityId: created.id,
      severity: SecuritySeverity.HIGH,
      metadata: { targetUserId: dto.userId, isVerified: created.isVerified },
    });

    return created;
  }

  async update(id: string, dto: UpdateInstructorDto, actor: AuthenticatedUser) {
    const instructor = await this.prisma.instructor.findUnique({ where: { id } });
    if (!instructor) {
      throw new AppException({
        code: 'INSTRUCTOR_NOT_FOUND',
        title: 'Instructor Not Found',
        detail: 'The requested instructor profile does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const isAdmin =
      actor.portalType === PortalType.ADMINISTRATION &&
      (actor.roleCode === 'SUPER_ADMIN' || actor.roleCode === 'ACADEMY_MANAGER');
    if (!isAdmin && instructor.userId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'You can only update your own instructor profile.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const data: Prisma.InstructorUpdateInput = {
      ...(dto.bioAr !== undefined ? { bioAr: dto.bioAr } : {}),
      ...(dto.bioEn !== undefined ? { bioEn: dto.bioEn } : {}),
      ...(dto.specialtyAr !== undefined ? { specialtyAr: dto.specialtyAr } : {}),
      ...(dto.specialtyEn !== undefined ? { specialtyEn: dto.specialtyEn } : {}),
      ...(dto.avatarObjectKey !== undefined ? { avatarObjectKey: dto.avatarObjectKey } : {}),
      ...(isAdmin && dto.isVerified !== undefined ? { isVerified: dto.isVerified } : {}),
      ...(isAdmin && dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    };

    const updated = await this.prisma.instructor.update({ where: { id }, data });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'INSTRUCTOR_UPDATED',
      entityType: 'instructor',
      entityId: id,
      severity: isAdmin ? SecuritySeverity.MEDIUM : SecuritySeverity.LOW,
    });

    return updated;
  }

  // ---------- Instructor Contracts ----------

  private async getInstructorByUserIdOrThrow(userId: string) {
    const profile = await this.prisma.instructor.findUnique({ where: { userId } });
    if (!profile) {
      throw new AppException({
        code: 'INSTRUCTOR_NOT_FOUND',
        title: 'Instructor Profile Not Found',
        detail: 'No active instructor profile is linked to your account.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    return profile;
  }

  async createContract(instructorId: string, dto: CreateInstructorContractDto, actor: AuthenticatedUser) {
    const instructor = await this.prisma.instructor.findUnique({ where: { id: instructorId } });
    if (!instructor) {
      throw new AppException({
        code: 'INSTRUCTOR_NOT_FOUND',
        title: 'Instructor Not Found',
        detail: 'Target instructor does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const contract = await this.prisma.instructorContract.create({
      data: {
        instructorId,
        contractTitle: dto.contractTitle,
        revenueSharePct: dto.revenueSharePct,
        fixedRetainerUsd: dto.fixedRetainerUsd,
        termsNotes: dto.termsNotes ?? null,
        effectiveFrom: new Date(dto.effectiveFrom),
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
        isActive: dto.isActive ?? true,
        approvedById: actor.userId,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'INSTRUCTOR_CONTRACT_CREATED',
      entityType: 'instructor_contract',
      entityId: contract.id,
      severity: SecuritySeverity.HIGH,
      metadata: { instructorId, contractTitle: dto.contractTitle },
    });

    return contract;
  }

  async listContractsByInstructor(instructorId: string) {
    return this.prisma.instructorContract.findMany({
      where: { instructorId },
      include: { approvedBy: { select: { id: true, fullName: true, academyId: true } } },
      orderBy: { effectiveFrom: 'desc' },
    });
  }

  async updateContract(contractId: string, dto: UpdateInstructorContractDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.instructorContract.findUnique({ where: { id: contractId } });
    if (!existing) {
      throw new AppException({
        code: 'CONTRACT_NOT_FOUND',
        title: 'Contract Not Found',
        detail: 'The specified instructor contract does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const updated = await this.prisma.instructorContract.update({
      where: { id: contractId },
      data: {
        ...(dto.contractTitle !== undefined ? { contractTitle: dto.contractTitle } : {}),
        ...(dto.revenueSharePct !== undefined ? { revenueSharePct: dto.revenueSharePct } : {}),
        ...(dto.fixedRetainerUsd !== undefined ? { fixedRetainerUsd: dto.fixedRetainerUsd } : {}),
        ...(dto.termsNotes !== undefined ? { termsNotes: dto.termsNotes } : {}),
        ...(dto.effectiveTo !== undefined
          ? { effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'INSTRUCTOR_CONTRACT_UPDATED',
      entityType: 'instructor_contract',
      entityId: contractId,
      severity: SecuritySeverity.HIGH,
    });

    return updated;
  }

  async listMyContracts(actor: AuthenticatedUser) {
    const profile = await this.getInstructorByUserIdOrThrow(actor.userId);
    return this.prisma.instructorContract.findMany({
      where: { instructorId: profile.id },
      select: {
        id: true,
        contractTitle: true,
        revenueSharePct: true,
        fixedRetainerUsd: true,
        termsNotes: true,
        effectiveFrom: true,
        effectiveTo: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { effectiveFrom: 'desc' },
    });
  }

  // ---------- Attendance & Compliance Logs ----------

  async recordAttendance(dto: RecordInstructorAttendanceDto, actor: AuthenticatedUser) {
    const session = await this.prisma.liveSession.findUnique({
      where: { id: dto.liveSessionId },
      include: { instructor: true },
    });
    if (!session) {
      throw new AppException({
        code: 'LIVE_SESSION_NOT_FOUND',
        title: 'Live Session Not Found',
        detail: 'Target live session does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const isAdmin = actor.portalType === PortalType.ADMINISTRATION;
    if (!isAdmin && session.instructor.userId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'Instructors can only check in/out for their own live sessions.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const targetInstructorId =
      isAdmin && dto.instructorId ? dto.instructorId : session.instructorId;

    const joinedAt = dto.joinedAt ? new Date(dto.joinedAt) : new Date();
    const leftAt = dto.leftAt ? new Date(dto.leftAt) : null;
    const computedDuration =
      dto.durationMinutes !== undefined
        ? dto.durationMinutes
        : leftAt
          ? Math.max(0, Math.round((leftAt.getTime() - joinedAt.getTime()) / 60_000))
          : 0;

    // Auto-derive late status when instructor logs self-attendance past scheduled start + 5m.
    let status = dto.complianceStatus ?? InstructorComplianceStatus.ON_TIME;
    if (!isAdmin) {
      status =
        joinedAt.getTime() > session.startAt.getTime() + 5 * 60_000
          ? InstructorComplianceStatus.LATE
          : InstructorComplianceStatus.ON_TIME;
    }

    const log = await this.prisma.instructorAttendanceLog.upsert({
      where: {
        liveSessionId_instructorId: {
          liveSessionId: dto.liveSessionId,
          instructorId: targetInstructorId,
        },
      },
      create: {
        liveSessionId: dto.liveSessionId,
        instructorId: targetInstructorId,
        joinedAt,
        leftAt,
        durationMinutes: computedDuration,
        complianceStatus: status,
        notes: isAdmin ? dto.notes ?? null : null,
        reviewedById: isAdmin ? actor.userId : null,
      },
      update: {
        joinedAt,
        ...(leftAt ? { leftAt } : {}),
        durationMinutes: computedDuration,
        ...(isAdmin && dto.complianceStatus ? { complianceStatus: dto.complianceStatus } : {}),
        ...(isAdmin && dto.notes !== undefined ? { notes: dto.notes } : {}),
        ...(isAdmin ? { reviewedById: actor.userId } : {}),
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'INSTRUCTOR_ATTENDANCE_RECORDED',
      entityType: 'instructor_attendance_log',
      entityId: log.id,
      severity: SecuritySeverity.LOW,
      metadata: { liveSessionId: dto.liveSessionId, complianceStatus: log.complianceStatus },
    });

    return log;
  }

  async listMyAttendance(actor: AuthenticatedUser, query: ListInstructorAttendanceQueryDto) {
    const profile = await this.getInstructorByUserIdOrThrow(actor.userId);
    const where: Prisma.InstructorAttendanceLogWhereInput = { instructorId: profile.id };
    if (query.complianceStatus) where.complianceStatus = query.complianceStatus;

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.instructorAttendanceLog.findMany({
        where,
        include: {
          liveSession: { select: { id: true, titleAr: true, titleEn: true, startAt: true, endAt: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.instructorAttendanceLog.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async getAdminAttendanceReport(query: ListInstructorAttendanceQueryDto) {
    const where: Prisma.InstructorAttendanceLogWhereInput = {};
    if (query.instructorId) where.instructorId = query.instructorId;
    if (query.complianceStatus) where.complianceStatus = query.complianceStatus;

    const skip = (query.page - 1) * query.limit;
    const [items, total, summaryByStatus] = await Promise.all([
      this.prisma.instructorAttendanceLog.findMany({
        where,
        include: {
          instructor: {
            select: { id: true, user: { select: { id: true, fullName: true, academyId: true } } },
          },
          liveSession: { select: { id: true, titleAr: true, titleEn: true, startAt: true, endAt: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.instructorAttendanceLog.count({ where }),
      this.prisma.instructorAttendanceLog.groupBy({
        by: ['complianceStatus'],
        where,
        _count: { _all: true },
      }),
    ]);

    return {
      items,
      summary: summaryByStatus.map((row) => ({
        complianceStatus: row.complianceStatus,
        count: row._count._all,
      })),
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }

  // ---------- Student Q&A ----------

  async askQuestion(dto: AskStudentQuestionDto, actor: AuthenticatedUser) {
    const [course, enrollment] = await Promise.all([
      this.prisma.course.findUnique({
        where: { id: dto.courseId },
        select: { id: true, instructorId: true },
      }),
      this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: actor.userId, courseId: dto.courseId } },
        select: { id: true },
      }),
    ]);

    if (!course) {
      throw new AppException({
        code: 'COURSE_NOT_FOUND',
        title: 'Course Not Found',
        detail: 'Target course does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    if (!enrollment) {
      throw new AppException({
        code: 'ENROLLMENT_REQUIRED',
        title: 'Course Enrollment Required',
        detail: 'You must be enrolled in this course to submit a question to the instructor.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    return this.prisma.studentQuestion.create({
      data: {
        courseId: course.id,
        lessonId: dto.lessonId ?? null,
        instructorId: course.instructorId,
        studentUserId: actor.userId,
        questionText: dto.questionText.trim(),
        status: QuestionStatus.OPEN,
      },
    });
  }

  async listMyQuestions(actor: AuthenticatedUser, query: ListStudentQuestionsQueryDto) {
    const where: Prisma.StudentQuestionWhereInput = { studentUserId: actor.userId };
    if (query.status) where.status = query.status;
    if (query.courseId) where.courseId = query.courseId;

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.studentQuestion.findMany({
        where,
        include: {
          course: { select: { id: true, slug: true, titleAr: true, titleEn: true } },
          lesson: { select: { id: true, titleAr: true, titleEn: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.studentQuestion.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async listMyInstructorQuestions(actor: AuthenticatedUser, query: ListStudentQuestionsQueryDto) {
    const profile = await this.getInstructorByUserIdOrThrow(actor.userId);
    const where: Prisma.StudentQuestionWhereInput = { instructorId: profile.id };
    if (query.status) where.status = query.status;
    if (query.courseId) where.courseId = query.courseId;

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.studentQuestion.findMany({
        where,
        include: {
          student: { select: { id: true, shortName: true, academyId: true } },
          course: { select: { id: true, slug: true, titleAr: true, titleEn: true } },
          lesson: { select: { id: true, titleAr: true, titleEn: true } },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.studentQuestion.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async answerQuestion(
    questionId: string,
    dto: AnswerStudentQuestionDto,
    actor: AuthenticatedUser,
  ) {
    const question = await this.prisma.studentQuestion.findUnique({
      where: { id: questionId },
      include: { instructor: true },
    });
    if (!question) {
      throw new AppException({
        code: 'QUESTION_NOT_FOUND',
        title: 'Question Not Found',
        detail: 'The specified student question does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (question.instructor.userId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'Instructors can only answer student questions on their own assigned courses.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const updated = await this.prisma.studentQuestion.update({
      where: { id: questionId },
      data: {
        answerText: dto.answerText.trim(),
        status: QuestionStatus.ANSWERED,
        answeredById: actor.userId,
        answeredAt: new Date(),
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'STUDENT_QUESTION_ANSWERED',
      entityType: 'student_question',
      entityId: questionId,
      severity: SecuritySeverity.LOW,
    });

    return updated;
  }

  async listAdminQuestions(query: ListStudentQuestionsQueryDto) {
    const where: Prisma.StudentQuestionWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.courseId) where.courseId = query.courseId;

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.studentQuestion.findMany({
        where,
        include: {
          student: { select: { id: true, fullName: true, academyId: true } },
          instructor: {
            select: { id: true, user: { select: { id: true, fullName: true, academyId: true } } },
          },
          course: { select: { id: true, titleAr: true, titleEn: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.studentQuestion.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async moderateQuestion(
    questionId: string,
    dto: ModerateStudentQuestionDto,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.prisma.studentQuestion.findUnique({ where: { id: questionId } });
    if (!existing) {
      throw new AppException({
        code: 'QUESTION_NOT_FOUND',
        title: 'Question Not Found',
        detail: 'The specified student question does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const updated = await this.prisma.studentQuestion.update({
      where: { id: questionId },
      data: { status: dto.status },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'STUDENT_QUESTION_MODERATED',
      entityType: 'student_question',
      entityId: questionId,
      severity: SecuritySeverity.MEDIUM,
      reason: dto.reason,
      metadata: { previousStatus: existing.status, nextStatus: dto.status },
    });

    return updated;
  }
}
