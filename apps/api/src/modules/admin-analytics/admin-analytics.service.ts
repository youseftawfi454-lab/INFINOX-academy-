import { Injectable, Optional } from '@nestjs/common';
import {
  BookingStatus,
  KycStatus,
  PublishStatus,
  QuizAttemptStatus,
  ReviewStatus,
  TicketStatus,
} from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { FxboIntegrationService } from '../fxbo-integration/fxbo-integration.service';

@Injectable()
export class AdminAnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly fxboService?: FxboIntegrationService,
  ) {}

  async getOverview() {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalStudents,
      active7d,
      active30d,
      totalEnrollments,
      completedEnrollments,
      totalCompletedLessons,
      publishedCourses,
      totalLessonsReady,
      totalAttempts,
      passedAttempts,
      pendingEssayReviews,
      confirmedBookings,
      waitlistedBookings,
      activeVideoSessions,
      openSecurityIncidents,
      totalCertificatesIssued,
      revokedCertificates,
      tierGroups,
      kycGroups,
      openSupportTickets,
      ratingAggregate,
      latestBackupJob,
      topCoursesRaw,
      topRatedReviewGroups,
      activeInstructorsRaw,
      fxboDualStatus,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: { code: 'STUDENT' } } }),
      this.prisma.user.count({
        where: { role: { code: 'STUDENT' }, lastLoginAt: { gte: sevenDaysAgo } },
      }),
      this.prisma.user.count({
        where: { role: { code: 'STUDENT' }, lastLoginAt: { gte: thirtyDaysAgo } },
      }),
      this.prisma.enrollment.count(),
      this.prisma.enrollment.count({ where: { completedAt: { not: null } } }),
      this.prisma.lessonProgress.count({ where: { isCompleted: true } }),
      this.prisma.course.count({ where: { publishStatus: PublishStatus.PUBLISHED } }),
      this.prisma.lesson.count({ where: { publishStatus: PublishStatus.PUBLISHED } }),
      this.prisma.quizAttempt.count({ where: { status: QuizAttemptStatus.SUBMITTED } }),
      this.prisma.quizAttempt.count({ where: { status: QuizAttemptStatus.SUBMITTED, passed: true } }),
      this.prisma.quizAttempt.count({
        where: { status: QuizAttemptStatus.PENDING_MANUAL_REVIEW },
      }),
      this.prisma.sessionBooking.count({ where: { status: BookingStatus.CONFIRMED } }),
      this.prisma.sessionBooking.count({ where: { status: BookingStatus.WAITLISTED } }),
      this.prisma.videoAccessSession.count({
        where: { revokedAt: null, expiresAt: { gt: now } },
      }),
      this.prisma.videoSecurityIncident.count({ where: { status: 'OPEN' } }),
      this.prisma.certificate.count(),
      this.prisma.certificate.count({ where: { revokedAt: { not: null } } }),
      this.prisma.accountTier.findMany({
        select: {
          code: true,
          nameAr: true,
          nameEn: true,
          _count: { select: { users: true } },
        },
        orderBy: { rank: 'asc' },
      }),
      this.prisma.kycRecord.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.supportTicket.count({
        where: {
          status: {
            in: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS, TicketStatus.WAITING_USER],
          },
        },
      }),
      this.prisma.instructorRating.aggregate({
        where: { status: ReviewStatus.APPROVED },
        _avg: { rating: true },
        _count: { _all: true },
      }),
      this.prisma.backupJob.findFirst({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          jobType: true,
          triggerType: true,
          status: true,
          encrypted: true,
          sizeBytes: true,
          createdAt: true,
          finishedAt: true,
        },
      }),
      this.prisma.course.findMany({
        take: 5,
        orderBy: { enrollments: { _count: 'desc' } },
        select: {
          id: true,
          slug: true,
          titleAr: true,
          titleEn: true,
          publishStatus: true,
          _count: { select: { enrollments: true, certificates: true } },
        },
      }),
      this.prisma.courseReview.groupBy({
        by: ['courseId'],
        where: { status: ReviewStatus.APPROVED },
        _avg: { rating: true },
        _count: { _all: true },
        orderBy: { _avg: { rating: 'desc' } },
        take: 10,
      }),
      this.prisma.instructor.findMany({
        where: { isActive: true },
        select: {
          id: true,
          specialtyAr: true,
          specialtyEn: true,
          user: { select: { id: true, fullName: true } },
          courses: { select: { id: true } },
        },
      }),
      this.fxboService ? this.fxboService.getAdminStatus() : Promise.resolve(null),
    ]);

    const ratedCourseIds = topRatedReviewGroups.map((g) => g.courseId);
    const instructorCourseIds = activeInstructorsRaw.flatMap((inst) =>
      inst.courses.map((c) => c.id),
    );
    const [ratedCoursesMeta, instCerts, instReviews] = await Promise.all([
      ratedCourseIds.length > 0
        ? this.prisma.course.findMany({
            where: { id: { in: ratedCourseIds } },
            select: {
              id: true,
              slug: true,
              titleAr: true,
              titleEn: true,
              _count: { select: { certificates: true, enrollments: true } },
            },
          })
        : Promise.resolve([]),
      instructorCourseIds.length > 0
        ? this.prisma.certificate.findMany({
            where: { courseId: { in: instructorCourseIds }, revokedAt: null },
            select: { courseId: true, userId: true },
          })
        : Promise.resolve([]),
      instructorCourseIds.length > 0
        ? this.prisma.courseReview.findMany({
            where: { courseId: { in: instructorCourseIds }, status: ReviewStatus.APPROVED },
            select: { courseId: true, rating: true },
          })
        : Promise.resolve([]),
    ]);

    const courseToInst = new Map<string, string>();
    for (const inst of activeInstructorsRaw) {
      for (const c of inst.courses) courseToInst.set(c.id, inst.id);
    }
    const instCertStats = new Map<string, { count: number; students: Set<string> }>();
    for (const cert of instCerts) {
      const iid = courseToInst.get(cert.courseId);
      if (!iid) continue;
      const b = instCertStats.get(iid) ?? { count: 0, students: new Set() };
      b.count += 1;
      b.students.add(cert.userId);
      instCertStats.set(iid, b);
    }
    const instRevStats = new Map<string, { sum: number; count: number }>();
    for (const rev of instReviews) {
      const iid = courseToInst.get(rev.courseId);
      if (!iid) continue;
      const b = instRevStats.get(iid) ?? { sum: 0, count: 0 };
      b.sum += rev.rating;
      b.count += 1;
      instRevStats.set(iid, b);
    }

    const topInstructors = activeInstructorsRaw
      .map((inst) => {
        const cs = instCertStats.get(inst.id);
        const rs = instRevStats.get(inst.id);
        return {
          instructorId: inst.id,
          userId: inst.user.id,
          fullName: inst.user.fullName,
          specialtyAr: inst.specialtyAr,
          specialtyEn: inst.specialtyEn,
          coursesCount: inst.courses.length,
          certificatesIssued: cs?.count ?? 0,
          certifiedStudentsCount: cs?.students.size ?? 0,
          avgCourseRating:
            rs && rs.count > 0 ? Math.round((rs.sum / rs.count) * 100) / 100 : null,
          reviewsCount: rs?.count ?? 0,
        };
      })
      .sort((a, b) => {
        if (b.certificatesIssued !== a.certificatesIssued) {
          return b.certificatesIssued - a.certificatesIssued;
        }
        return (b.avgCourseRating ?? 0) - (a.avgCourseRating ?? 0);
      })
      .slice(0, 5);

    const ratedMetaMap = new Map(ratedCoursesMeta.map((c) => [c.id, c]));
    const topRatedCourses = topRatedReviewGroups
      .map((g) => {
        const meta = ratedMetaMap.get(g.courseId);
        if (!meta) return null;
        return {
          id: meta.id,
          slug: meta.slug,
          titleAr: meta.titleAr,
          titleEn: meta.titleEn,
          avgRating: g._avg.rating !== null ? Math.round(g._avg.rating * 100) / 100 : null,
          reviewsCount: g._count._all,
          enrollmentsCount: meta._count.enrollments,
          certificatesCount: meta._count.certificates,
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .slice(0, 5);

    const courseCompletionRate =
      totalEnrollments > 0
        ? Math.round((completedEnrollments / totalEnrollments) * 10000) / 100
        : 0;
    const quizPassRate =
      totalAttempts > 0 ? Math.round((passedAttempts / totalAttempts) * 10000) / 100 : 0;

    const kycCounts: Record<KycStatus, number> = {
      NOT_STARTED: 0,
      PENDING: 0,
      VERIFIED: 0,
      REJECTED: 0,
      EXPIRED: 0,
    };
    for (const row of kycGroups) {
      kycCounts[row.status] = row._count._all;
    }

    return {
      students: {
        total: totalStudents,
        active7d,
        active30d,
        byTier: tierGroups.map((tier) => ({
          tierCode: tier.code,
          nameAr: tier.nameAr,
          nameEn: tier.nameEn,
          count: tier._count.users,
        })),
      },
      learning: {
        totalEnrollments,
        completedEnrollments,
        totalCompletedLessons,
        publishedCourses,
        totalLessonsReady,
        courseCompletionRate,
        quizAttemptsSubmitted: totalAttempts,
        pendingEssayReviews,
        quizPassRate,
        topCourses: topCoursesRaw.map((c) => ({
          id: c.id,
          slug: c.slug,
          titleAr: c.titleAr,
          titleEn: c.titleEn,
          publishStatus: c.publishStatus,
          enrollmentsCount: c._count.enrollments,
          certificatesCount: c._count.certificates,
        })),
      },
      certificates: {
        issued: totalCertificatesIssued,
        revoked: revokedCertificates,
      },
      liveSessions: {
        confirmedBookings,
        waitlistedBookings,
      },
      videoSecurity: {
        activePlaybackSessions: activeVideoSessions,
        openSecurityIncidents,
      },
      kycSummary: kycCounts,
      support: {
        openTickets: openSupportTickets,
      },
      instructorQuality: {
        averageApprovedRating:
          ratingAggregate._avg.rating !== null
            ? Math.round(ratingAggregate._avg.rating * 100) / 100
            : null,
        totalApprovedRatings: ratingAggregate._count._all,
        topInstructors,
        topRatedCourses,
      },
      backups: {
        latestJob: latestBackupJob
          ? {
              ...latestBackupJob,
              sizeBytes:
                latestBackupJob.sizeBytes !== null ? Number(latestBackupJob.sizeBytes) : null,
            }
          : null,
      },
      fxboDualStatus,
      generatedAt: now.toISOString(),
    };
  }
}
