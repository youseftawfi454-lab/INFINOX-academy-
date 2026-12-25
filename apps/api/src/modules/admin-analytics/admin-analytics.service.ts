import { Injectable, Optional } from '@nestjs/common';
import {
  BookingStatus,
  KycStatus,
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
    const [
      totalStudents,
      totalEnrollments,
      completedEnrollments,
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
      fxboDualStatus,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: { code: 'STUDENT' } } }),
      this.prisma.enrollment.count(),
      this.prisma.enrollment.count({ where: { completedAt: { not: null } } }),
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
      this.fxboService ? this.fxboService.getAdminStatus() : Promise.resolve(null),
    ]);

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
        courseCompletionRate,
        quizAttemptsSubmitted: totalAttempts,
        pendingEssayReviews,
        quizPassRate,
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
