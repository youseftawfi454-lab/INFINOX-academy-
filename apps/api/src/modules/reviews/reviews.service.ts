import { HttpStatus, Injectable } from '@nestjs/common';
import { BookingStatus, Prisma, ReviewStatus, SecuritySeverity } from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import type {
  CreateCourseReviewDto,
  CreateInstructorRatingDto,
  ListReviewsQueryDto,
  ModerateReviewDto,
} from './dto/reviews.dto';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  private async assertEligibleForCourseReview(courseId: string, userId: string) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { id: true, completedAt: true, progressPercent: true },
    });
    if (!enrollment) {
      throw new AppException({
        code: 'ENROLLMENT_REQUIRED',
        title: 'Enrollment Required',
        detail: 'You must be enrolled in this course before submitting a review.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const completedLessons = await this.prisma.lessonProgress.count({
      where: {
        userId,
        isCompleted: true,
        lesson: { module: { courseId } },
      },
    });
    const hasProgress =
      Boolean(enrollment.completedAt) ||
      (enrollment.progressPercent ?? 0) >= 100 ||
      completedLessons > 0;

    if (!hasProgress) {
      throw new AppException({
        code: 'COURSE_PROGRESS_REQUIRED',
        title: 'Progress Required',
        detail: 'Complete at least one lesson in this course before submitting a review.',
        status: HttpStatus.FORBIDDEN,
      });
    }
  }

  async getMyCourseReview(courseId: string, actor: AuthenticatedUser) {
    const [review, enrollment, completedLessons] = await Promise.all([
      this.prisma.courseReview.findUnique({
        where: { courseId_studentUserId: { courseId, studentUserId: actor.userId } },
        select: {
          id: true,
          courseId: true,
          rating: true,
          comment: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: actor.userId, courseId } },
        select: { id: true, completedAt: true, progressPercent: true },
      }),
      this.prisma.lessonProgress.count({
        where: {
          userId: actor.userId,
          isCompleted: true,
          lesson: { module: { courseId } },
        },
      }),
    ]);

    const eligible = Boolean(
      enrollment &&
        (Boolean(enrollment.completedAt) ||
          (enrollment.progressPercent ?? 0) >= 100 ||
          completedLessons > 0),
    );

    return { eligible, review };
  }

  async createCourseReview(courseId: string, dto: CreateCourseReviewDto, actor: AuthenticatedUser) {
    await this.assertEligibleForCourseReview(courseId, actor.userId);

    const existing = await this.prisma.courseReview.findUnique({
      where: { courseId_studentUserId: { courseId, studentUserId: actor.userId } },
      select: { id: true },
    });
    if (existing) {
      throw new AppException({
        code: 'DUPLICATE_COURSE_REVIEW',
        title: 'Duplicate Review',
        detail: 'You have already submitted a review for this course.',
        status: HttpStatus.CONFLICT,
      });
    }

    return this.prisma.courseReview.create({
      data: {
        courseId,
        studentUserId: actor.userId,
        rating: dto.rating,
        comment: dto.comment?.trim() || null,
        status: ReviewStatus.PENDING,
      },
    });
  }

  async upsertMyCourseReview(
    courseId: string,
    dto: CreateCourseReviewDto,
    actor: AuthenticatedUser,
  ) {
    await this.assertEligibleForCourseReview(courseId, actor.userId);

    const existing = await this.prisma.courseReview.findUnique({
      where: { courseId_studentUserId: { courseId, studentUserId: actor.userId } },
      select: { id: true, status: true },
    });

    if (!existing) {
      return this.prisma.courseReview.create({
        data: {
          courseId,
          studentUserId: actor.userId,
          rating: dto.rating,
          comment: dto.comment?.trim() || null,
          status: ReviewStatus.PENDING,
        },
      });
    }

    // Prevent a student from self-unhiding a review moderated as HIDDEN.
    const nextStatus =
      existing.status === ReviewStatus.HIDDEN ? ReviewStatus.HIDDEN : ReviewStatus.PENDING;

    return this.prisma.courseReview.update({
      where: { id: existing.id },
      data: {
        rating: dto.rating,
        comment: dto.comment?.trim() || null,
        status: nextStatus,
      },
    });
  }

  async createInstructorRating(
    instructorId: string,
    dto: CreateInstructorRatingDto,
    actor: AuthenticatedUser,
  ) {
    if (!dto.courseId && !dto.liveSessionId) {
      throw new AppException({
        code: 'RATING_CONTEXT_REQUIRED',
        title: 'Context Required',
        detail: 'Provide either courseId or liveSessionId to rate an instructor.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    if (dto.courseId) {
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
      if (!course || course.instructorId !== instructorId) {
        throw new AppException({
          code: 'COURSE_INSTRUCTOR_MISMATCH',
          title: 'Invalid Course Context',
          detail: 'The specified course does not belong to this instructor.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
      if (!enrollment) {
        throw new AppException({
          code: 'ENROLLMENT_REQUIRED',
          title: 'Enrollment Required',
          detail: 'You must be enrolled in this instructor course before rating.',
          status: HttpStatus.FORBIDDEN,
        });
      }
    }

    if (dto.liveSessionId) {
      const [session, booking] = await Promise.all([
        this.prisma.liveSession.findUnique({
          where: { id: dto.liveSessionId },
          select: { id: true, instructorId: true },
        }),
        this.prisma.sessionBooking.findUnique({
          where: {
            liveSessionId_userId: { liveSessionId: dto.liveSessionId, userId: actor.userId },
          },
          select: { id: true, status: true },
        }),
      ]);
      if (!session || session.instructorId !== instructorId) {
        throw new AppException({
          code: 'SESSION_INSTRUCTOR_MISMATCH',
          title: 'Invalid Live Session Context',
          detail: 'The specified live session does not belong to this instructor.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
      if (
        !booking ||
        (booking.status !== BookingStatus.CONFIRMED && booking.status !== BookingStatus.ATTENDED)
      ) {
        throw new AppException({
          code: 'SESSION_ATTENDANCE_REQUIRED',
          title: 'Session Booking Required',
          detail: 'Only students with a confirmed or attended booking can rate this live session.',
          status: HttpStatus.FORBIDDEN,
        });
      }
    }

    const existing = await this.prisma.instructorRating.findFirst({
      where: {
        instructorId,
        studentUserId: actor.userId,
        ...(dto.courseId ? { courseId: dto.courseId } : {}),
        ...(dto.liveSessionId ? { liveSessionId: dto.liveSessionId } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw new AppException({
        code: 'DUPLICATE_INSTRUCTOR_RATING',
        title: 'Duplicate Rating',
        detail: 'You have already rated this instructor for the selected course or live session.',
        status: HttpStatus.CONFLICT,
      });
    }

    return this.prisma.instructorRating.create({
      data: {
        instructorId,
        studentUserId: actor.userId,
        courseId: dto.courseId ?? null,
        liveSessionId: dto.liveSessionId ?? null,
        rating: dto.rating,
        comment: dto.comment?.trim() ?? null,
        status: ReviewStatus.PENDING,
      },
    });
  }

  async listPublicCourseReviews(courseId: string, query: ListReviewsQueryDto) {
    const where: Prisma.CourseReviewWhereInput = {
      courseId,
      status: ReviewStatus.APPROVED,
    };
    const skip = (query.page - 1) * query.limit;
    const [items, total, agg] = await Promise.all([
      this.prisma.courseReview.findMany({
        where,
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          student: { select: { shortName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.courseReview.count({ where }),
      this.prisma.courseReview.aggregate({
        where,
        _avg: { rating: true },
      }),
    ]);

    return {
      averageRating: agg._avg.rating ? Math.round(agg._avg.rating * 100) / 100 : null,
      items,
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }

  async listPublicInstructorRatings(instructorId: string, query: ListReviewsQueryDto) {
    const where: Prisma.InstructorRatingWhereInput = {
      instructorId,
      status: ReviewStatus.APPROVED,
    };
    const skip = (query.page - 1) * query.limit;
    const [items, total, agg] = await Promise.all([
      this.prisma.instructorRating.findMany({
        where,
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          student: { select: { shortName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.instructorRating.count({ where }),
      this.prisma.instructorRating.aggregate({
        where,
        _avg: { rating: true },
      }),
    ]);

    return {
      averageRating: agg._avg.rating ? Math.round(agg._avg.rating * 100) / 100 : null,
      items,
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }

  async listMyInstructorApprovedRatings(actor: AuthenticatedUser, query: ListReviewsQueryDto) {
    const instructor = await this.prisma.instructor.findUnique({
      where: { userId: actor.userId },
      select: { id: true },
    });
    if (!instructor) {
      throw new AppException({
        code: 'INSTRUCTOR_NOT_FOUND',
        title: 'Instructor Profile Not Found',
        detail: 'No instructor profile is associated with this account.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    return this.listPublicInstructorRatings(instructor.id, query);
  }

  async listAdminReviews(query: ListReviewsQueryDto) {
    const whereCourse: Prisma.CourseReviewWhereInput = query.status ? { status: query.status } : {};
    const whereInstructor: Prisma.InstructorRatingWhereInput = query.status
      ? { status: query.status }
      : {};
    const skip = (query.page - 1) * query.limit;

    const [courseReviews, instructorRatings] = await Promise.all([
      this.prisma.courseReview.findMany({
        where: whereCourse,
        include: {
          course: { select: { id: true, titleAr: true, titleEn: true } },
          student: { select: { id: true, fullName: true, academyId: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.instructorRating.findMany({
        where: whereInstructor,
        include: {
          instructor: {
            select: { id: true, user: { select: { id: true, fullName: true, academyId: true } } },
          },
          student: { select: { id: true, fullName: true, academyId: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
    ]);

    return { courseReviews, instructorRatings };
  }

  async moderateCourseReview(id: string, dto: ModerateReviewDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.courseReview.findUnique({ where: { id } });
    if (!existing) {
      throw new AppException({
        code: 'REVIEW_NOT_FOUND',
        title: 'Review Not Found',
        detail: 'Course review not found.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    const updated = await this.prisma.courseReview.update({
      where: { id },
      data: {
        status: dto.status,
        moderatedById: actor.userId,
        moderatedAt: new Date(),
      },
    });
    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'COURSE_REVIEW_MODERATED',
      entityType: 'course_review',
      entityId: id,
      severity: SecuritySeverity.MEDIUM,
      reason: dto.reason,
      metadata: { previousStatus: existing.status, nextStatus: dto.status },
    });
    return updated;
  }

  async moderateInstructorRating(id: string, dto: ModerateReviewDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.instructorRating.findUnique({ where: { id } });
    if (!existing) {
      throw new AppException({
        code: 'RATING_NOT_FOUND',
        title: 'Rating Not Found',
        detail: 'Instructor rating not found.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    const updated = await this.prisma.instructorRating.update({
      where: { id },
      data: {
        status: dto.status,
        moderatedById: actor.userId,
        moderatedAt: new Date(),
      },
    });
    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'INSTRUCTOR_RATING_MODERATED',
      entityType: 'instructor_rating',
      entityId: id,
      severity: SecuritySeverity.MEDIUM,
      reason: dto.reason,
      metadata: { previousStatus: existing.status, nextStatus: dto.status },
    });
    return updated;
  }
}
