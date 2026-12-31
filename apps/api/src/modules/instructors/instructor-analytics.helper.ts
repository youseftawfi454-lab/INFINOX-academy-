import {
  PublishStatus,
  QuizAttemptStatus,
  ReviewStatus,
  VideoAssetStatus,
} from '@prisma/client';
import type { PrismaService } from '../../common/prisma/prisma.service';

export interface InstructorCourseMetric {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  publishStatus: PublishStatus;
  requiredTier: string;
  lessonsCount: number;
  readyVideosCount: number;
  studentsCount: number;
  completedStudentsCount: number;
  completionPercent: number;
  certificatesCount: number;
  avgRating: number | null;
  reviewsCount: number;
}

export interface InstructorCertificatesByStudentRow {
  userId: string;
  studentName: string;
  studentCode: string;
  certificatesCount: number;
  courseTitlesAr: string[];
  courseTitlesEn: string[];
  latestIssuedAt: string;
}

export interface InstructorCertificateRecord {
  id: string;
  serialCode: string;
  userId: string;
  studentName: string;
  studentCode: string;
  courseId: string;
  courseTitleAr: string;
  courseTitleEn: string;
  issuedAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
}

export interface InstructorCourseReviewItem {
  id: string;
  courseId: string;
  courseTitleAr: string;
  courseTitleEn: string;
  studentName: string;
  studentCode: string;
  rating: number;
  comment: string | null;
  status: ReviewStatus;
  createdAt: string;
}

export interface Instructor360Analytics {
  attributionMode: 'COURSE_INSTRUCTOR';
  profile: {
    id: string;
    userId: string;
    fullName: string;
    academyId: string;
    bioAr: string;
    bioEn: string;
    specialtyAr: string;
    specialtyEn: string;
    avatarObjectKey: string | null;
    isVerified: boolean;
    isActive: boolean;
    createdAt: string;
    email?: string;
    status?: string;
    lastLoginAt?: string | null;
  };
  kpis: {
    totalCourses: number;
    publishedCourses: number;
    draftCourses: number;
    totalUniqueStudents: number;
    totalEnrollments: number;
    completedEnrollments: number;
    averageCompletionPercent: number;
    totalCertificatesIssued: number;
    certifiedStudentsCount: number;
    totalLiveSessions: number;
    totalLiveBookings: number;
    pendingEssayCount: number;
    gradedEssayCount: number;
    avgEssayTurnaroundMinutes: number | null;
    avgCourseRating: number | null;
    courseReviewsCount: number;
    avgInstructorRating: number | null;
    instructorRatingsCount: number;
  };
  courses: InstructorCourseMetric[];
  certificatesByStudent: InstructorCertificatesByStudentRow[];
  certificates: InstructorCertificateRecord[];
  courseReviews: InstructorCourseReviewItem[];
  ratingDistribution: Record<'1' | '2' | '3' | '4' | '5', number>;
  pendingEssayAttempts: Array<{
    id: string;
    submittedAt: string | null;
    quizTitleAr: string;
    quizTitleEn: string;
    studentId: string;
    studentName: string;
    studentCode: string;
  }>;
}

/**
 * Pure batched analytics loader for an instructor's 360° profile.
 * - `mode: 'admin'` returns full student names, revoked certificates, all review statuses, and optional email matching on search.
 * - `mode: 'self'` strictly hides student email/full PII and limits reviews to APPROVED with short names.
 * - Certificates are attributed solely via `certificate.course.instructorId` because `model Certificate` has no explicit issuer/grantor column.
 */
export async function buildInstructor360Analytics(
  prisma: PrismaService,
  instructorId: string,
  options: { mode: 'admin' | 'self'; studentSearch?: string },
): Promise<Instructor360Analytics | null> {
  const isAdmin = options.mode === 'admin';
  const instructor = await prisma.instructor.findUnique({
    where: { id: instructorId },
    select: {
      id: true,
      userId: true,
      bioAr: true,
      bioEn: true,
      specialtyAr: true,
      specialtyEn: true,
      avatarObjectKey: true,
      isVerified: true,
      isActive: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          academyId: true,
          fullName: true,
          shortName: true,
          email: isAdmin,
          status: isAdmin,
          lastLoginAt: isAdmin,
        },
      },
    },
  });

  if (!instructor) return null;

  const [courses, liveSessions, instructorRatingAgg, gradedAnswers] = await Promise.all([
    prisma.course.findMany({
      where: { instructorId: instructor.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        slug: true,
        titleAr: true,
        titleEn: true,
        publishStatus: true,
        requiredTier: true,
        modules: {
          select: {
            lessons: {
              select: {
                id: true,
                videoAsset: { select: { status: true } },
              },
            },
          },
        },
      },
    }),
    prisma.liveSession.findMany({
      where: { instructorId: instructor.id },
      select: { id: true, bookedCount: true },
    }),
    prisma.instructorRating.aggregate({
      where: { instructorId: instructor.id, status: ReviewStatus.APPROVED },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.quizAnswer.findMany({
      where: {
        gradedById: instructor.userId,
        gradedAt: { not: null },
        attempt: { submittedAt: { not: null } },
      },
      orderBy: { gradedAt: 'desc' },
      take: 250,
      select: {
        gradedAt: true,
        attempt: { select: { submittedAt: true } },
      },
    }),
  ]);

  const courseIds = courses.map((c) => c.id);

  const [enrollments, allCertificates, courseReviews, pendingEssays] =
    courseIds.length > 0
      ? await Promise.all([
          prisma.enrollment.findMany({
            where: { courseId: { in: courseIds } },
            select: {
              courseId: true,
              userId: true,
              progressPercent: true,
              completedAt: true,
            },
          }),
          prisma.certificate.findMany({
            where: {
              courseId: { in: courseIds },
              ...(isAdmin ? {} : { revokedAt: null }),
            },
            orderBy: { issuedAt: 'desc' },
            select: {
              id: true,
              serialCode: true,
              userId: true,
              courseId: true,
              issuedAt: true,
              revokedAt: true,
              revokeReason: true,
              user: {
                select: {
                  id: true,
                  fullName: true,
                  shortName: true,
                  academyId: true,
                  ...(isAdmin ? { email: true } : {}),
                },
              },
              course: { select: { id: true, titleAr: true, titleEn: true } },
            },
          }),
          prisma.courseReview.findMany({
            where: {
              courseId: { in: courseIds },
              ...(isAdmin ? {} : { status: ReviewStatus.APPROVED }),
            },
            orderBy: { createdAt: 'desc' },
            take: 200,
            select: {
              id: true,
              courseId: true,
              rating: true,
              comment: true,
              status: true,
              createdAt: true,
              course: { select: { id: true, titleAr: true, titleEn: true } },
              student: { select: { id: true, fullName: true, shortName: true, academyId: true } },
            },
          }),
          prisma.quizAttempt.findMany({
            where: {
              status: QuizAttemptStatus.PENDING_MANUAL_REVIEW,
              quiz: { courseId: { in: courseIds } },
            },
            orderBy: { submittedAt: 'asc' },
            take: 30,
            select: {
              id: true,
              submittedAt: true,
              quiz: { select: { titleAr: true, titleEn: true } },
              user: { select: { id: true, fullName: true, shortName: true, academyId: true } },
            },
          }),
        ])
      : [[], [], [], []];

  // Aggregate per-course metrics in memory (single pass, O(N))
  const enrolledByCourse = new Map<string, { count: number; completed: number; sumPct: number }>();
  const uniqueStudentIds = new Set<string>();
  let completedEnrollments = 0;
  let totalPctSum = 0;

  for (const enr of enrollments) {
    uniqueStudentIds.add(enr.userId);
    totalPctSum += enr.progressPercent ?? 0;
    const isCompleted = Boolean(enr.completedAt) || (enr.progressPercent ?? 0) >= 100;
    if (isCompleted) completedEnrollments += 1;

    const bucket = enrolledByCourse.get(enr.courseId) ?? { count: 0, completed: 0, sumPct: 0 };
    bucket.count += 1;
    if (isCompleted) bucket.completed += 1;
    bucket.sumPct += enr.progressPercent ?? 0;
    enrolledByCourse.set(enr.courseId, bucket);
  }

  // Valid (non-revoked) certificates drive totals & per-student breakdown
  const validCertificates = allCertificates.filter((c) => !c.revokedAt);
  const certsByCourse = new Map<string, number>();
  const certByStudentMap = new Map<
    string,
    {
      userId: string;
      studentName: string;
      studentCode: string;
      emailLower: string;
      certificatesCount: number;
      courseTitlesAr: Set<string>;
      courseTitlesEn: Set<string>;
      latestIssuedAt: Date;
    }
  >();

  for (const cert of validCertificates) {
    certsByCourse.set(cert.courseId, (certsByCourse.get(cert.courseId) ?? 0) + 1);
    const displayName = isAdmin ? cert.user.fullName : cert.user.shortName;
    const emailLower =
      isAdmin && 'email' in cert.user && typeof cert.user.email === 'string'
        ? cert.user.email.toLowerCase()
        : '';

    const existing = certByStudentMap.get(cert.userId);
    if (!existing) {
      certByStudentMap.set(cert.userId, {
        userId: cert.userId,
        studentName: displayName,
        studentCode: cert.user.academyId,
        emailLower,
        certificatesCount: 1,
        courseTitlesAr: new Set([cert.course.titleAr]),
        courseTitlesEn: new Set([cert.course.titleEn]),
        latestIssuedAt: cert.issuedAt,
      });
    } else {
      existing.certificatesCount += 1;
      existing.courseTitlesAr.add(cert.course.titleAr);
      existing.courseTitlesEn.add(cert.course.titleEn);
      if (cert.issuedAt.getTime() > existing.latestIssuedAt.getTime()) {
        existing.latestIssuedAt = cert.issuedAt;
      }
    }
  }

  const normalizedSearch = (options.studentSearch ?? '').trim().toLowerCase();
  const certificatesByStudent: InstructorCertificatesByStudentRow[] = Array.from(
    certByStudentMap.values(),
  )
    .filter((row) => {
      if (!normalizedSearch) return true;
      return (
        row.studentName.toLowerCase().includes(normalizedSearch) ||
        row.studentCode.toLowerCase().includes(normalizedSearch) ||
        (isAdmin && row.emailLower.includes(normalizedSearch))
      );
    })
    .sort((a, b) => {
      if (b.certificatesCount !== a.certificatesCount) {
        return b.certificatesCount - a.certificatesCount;
      }
      return b.latestIssuedAt.getTime() - a.latestIssuedAt.getTime();
    })
    .map((row) => ({
      userId: row.userId,
      studentName: row.studentName,
      studentCode: row.studentCode,
      certificatesCount: row.certificatesCount,
      courseTitlesAr: Array.from(row.courseTitlesAr),
      courseTitlesEn: Array.from(row.courseTitlesEn),
      latestIssuedAt: row.latestIssuedAt.toISOString(),
    }));

  // Reviews metrics (always compute headline avg & distribution from APPROVED CourseReviews)
  const approvedReviews = courseReviews.filter((r) => r.status === ReviewStatus.APPROVED);
  const ratingDistribution: Record<'1' | '2' | '3' | '4' | '5', number> = {
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
  };
  const reviewsByCourse = new Map<string, { sum: number; count: number }>();
  let ratingSum = 0;

  for (const rev of approvedReviews) {
    const clamped = Math.min(5, Math.max(1, rev.rating)) as 1 | 2 | 3 | 4 | 5;
    ratingDistribution[String(clamped) as '1' | '2' | '3' | '4' | '5'] += 1;
    ratingSum += clamped;
    const bucket = reviewsByCourse.get(rev.courseId) ?? { sum: 0, count: 0 };
    bucket.sum += clamped;
    bucket.count += 1;
    reviewsByCourse.set(rev.courseId, bucket);
  }

  // Average essay turnaround time in minutes from real DB timestamps
  let turnaroundMinutesSum = 0;
  let turnaroundCount = 0;
  for (const ans of gradedAnswers) {
    if (ans.gradedAt && ans.attempt.submittedAt) {
      const diffMs = ans.gradedAt.getTime() - ans.attempt.submittedAt.getTime();
      if (diffMs >= 0) {
        turnaroundMinutesSum += diffMs / 60_000;
        turnaroundCount += 1;
      }
    }
  }

  const courseMetrics: InstructorCourseMetric[] = courses.map((course) => {
    const lessons = course.modules.flatMap((m) => m.lessons);
    const readyVideosCount = lessons.filter(
      (l) => l.videoAsset?.status === VideoAssetStatus.ENCRYPTED,
    ).length;
    const enr = enrolledByCourse.get(course.id) ?? { count: 0, completed: 0, sumPct: 0 };
    const rev = reviewsByCourse.get(course.id);

    return {
      id: course.id,
      slug: course.slug,
      titleAr: course.titleAr,
      titleEn: course.titleEn,
      publishStatus: course.publishStatus,
      requiredTier: course.requiredTier,
      lessonsCount: lessons.length,
      readyVideosCount,
      studentsCount: enr.count,
      completedStudentsCount: enr.completed,
      completionPercent: enr.count > 0 ? Math.round(enr.sumPct / enr.count) : 0,
      certificatesCount: certsByCourse.get(course.id) ?? 0,
      avgRating: rev && rev.count > 0 ? Math.round((rev.sum / rev.count) * 100) / 100 : null,
      reviewsCount: rev?.count ?? 0,
    };
  });

  const publishedCourses = courses.filter((c) => c.publishStatus === PublishStatus.PUBLISHED).length;
  const totalLiveBookings = liveSessions.reduce((acc, s) => acc + (s.bookedCount ?? 0), 0);

  return {
    attributionMode: 'COURSE_INSTRUCTOR',
    profile: {
      id: instructor.id,
      userId: instructor.userId,
      fullName: instructor.user.fullName,
      academyId: instructor.user.academyId,
      bioAr: instructor.bioAr,
      bioEn: instructor.bioEn,
      specialtyAr: instructor.specialtyAr,
      specialtyEn: instructor.specialtyEn,
      avatarObjectKey: instructor.avatarObjectKey,
      isVerified: instructor.isVerified,
      isActive: instructor.isActive,
      createdAt: instructor.createdAt.toISOString(),
      ...(isAdmin && 'email' in instructor.user ? { email: instructor.user.email } : {}),
      ...(isAdmin && 'status' in instructor.user ? { status: instructor.user.status } : {}),
      ...(isAdmin && 'lastLoginAt' in instructor.user
        ? {
            lastLoginAt: instructor.user.lastLoginAt
              ? instructor.user.lastLoginAt.toISOString()
              : null,
          }
        : {}),
    },
    kpis: {
      totalCourses: courses.length,
      publishedCourses,
      draftCourses: courses.length - publishedCourses,
      totalUniqueStudents: uniqueStudentIds.size,
      totalEnrollments: enrollments.length,
      completedEnrollments,
      averageCompletionPercent:
        enrollments.length > 0 ? Math.round(totalPctSum / enrollments.length) : 0,
      totalCertificatesIssued: validCertificates.length,
      certifiedStudentsCount: certByStudentMap.size,
      totalLiveSessions: liveSessions.length,
      totalLiveBookings,
      pendingEssayCount: pendingEssays.length,
      gradedEssayCount: gradedAnswers.length,
      avgEssayTurnaroundMinutes:
        turnaroundCount > 0 ? Math.round(turnaroundMinutesSum / turnaroundCount) : null,
      avgCourseRating:
        approvedReviews.length > 0
          ? Math.round((ratingSum / approvedReviews.length) * 100) / 100
          : null,
      courseReviewsCount: approvedReviews.length,
      avgInstructorRating: instructorRatingAgg._avg.rating
        ? Math.round(instructorRatingAgg._avg.rating * 100) / 100
        : null,
      instructorRatingsCount: instructorRatingAgg._count._all,
    },
    courses: courseMetrics,
    certificatesByStudent,
    certificates: allCertificates.map((c) => ({
      id: c.id,
      serialCode: c.serialCode,
      userId: c.userId,
      studentName: isAdmin ? c.user.fullName : c.user.shortName,
      studentCode: c.user.academyId,
      courseId: c.courseId,
      courseTitleAr: c.course.titleAr,
      courseTitleEn: c.course.titleEn,
      issuedAt: c.issuedAt.toISOString(),
      revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
      revokeReason: isAdmin ? c.revokeReason : null,
    })),
    courseReviews: courseReviews.map((r) => ({
      id: r.id,
      courseId: r.courseId,
      courseTitleAr: r.course.titleAr,
      courseTitleEn: r.course.titleEn,
      studentName: isAdmin ? r.student.fullName : r.student.shortName,
      studentCode: r.student.academyId,
      rating: r.rating,
      comment: r.comment,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    })),
    ratingDistribution,
    pendingEssayAttempts: pendingEssays.map((a) => ({
      id: a.id,
      submittedAt: a.submittedAt ? a.submittedAt.toISOString() : null,
      quizTitleAr: a.quiz.titleAr,
      quizTitleEn: a.quiz.titleEn,
      studentId: a.user.id,
      studentName: isAdmin ? a.user.fullName : a.user.shortName,
      studentCode: a.user.academyId,
    })),
  };
}

/**
 * Batched non-PII summary stats for multiple instructors (used on directory cards & course catalogs).
 */
export async function getBatchedInstructorBadges(
  prisma: PrismaService,
  instructorIds: string[],
): Promise<
  Map<
    string,
    {
      studentsCount: number;
      certificatesIssuedCount: number;
      certifiedStudentsCount: number;
      averageCourseRating: number | null;
      courseReviewsCount: number;
    }
  >
> {
  const result = new Map<
    string,
    {
      studentsCount: number;
      certificatesIssuedCount: number;
      certifiedStudentsCount: number;
      averageCourseRating: number | null;
      courseReviewsCount: number;
    }
  >();

  const uniqueIds = Array.from(new Set(instructorIds.filter(Boolean)));
  if (uniqueIds.length === 0) return result;

  const courses = await prisma.course.findMany({
    where: { instructorId: { in: uniqueIds } },
    select: { id: true, instructorId: true },
  });

  const courseToInstructor = new Map<string, string>();
  for (const c of courses) courseToInstructor.set(c.id, c.instructorId);
  const courseIds = courses.map((c) => c.id);

  if (courseIds.length === 0) {
    for (const id of uniqueIds) {
      result.set(id, {
        studentsCount: 0,
        certificatesIssuedCount: 0,
        certifiedStudentsCount: 0,
        averageCourseRating: null,
        courseReviewsCount: 0,
      });
    }
    return result;
  }

  const [enrollments, certificates, reviews] = await Promise.all([
    prisma.enrollment.findMany({
      where: { courseId: { in: courseIds } },
      select: { courseId: true, userId: true },
    }),
    prisma.certificate.findMany({
      where: { courseId: { in: courseIds }, revokedAt: null },
      select: { courseId: true, userId: true },
    }),
    prisma.courseReview.findMany({
      where: { courseId: { in: courseIds }, status: ReviewStatus.APPROVED },
      select: { courseId: true, rating: true },
    }),
  ]);

  const studentsByInst = new Map<string, Set<string>>();
  const certCountByInst = new Map<string, number>();
  const certStudentsByInst = new Map<string, Set<string>>();
  const ratingByInst = new Map<string, { sum: number; count: number }>();

  for (const e of enrollments) {
    const instId = courseToInstructor.get(e.courseId);
    if (!instId) continue;
    let set = studentsByInst.get(instId);
    if (!set) {
      set = new Set();
      studentsByInst.set(instId, set);
    }
    set.add(e.userId);
  }

  for (const c of certificates) {
    const instId = courseToInstructor.get(c.courseId);
    if (!instId) continue;
    certCountByInst.set(instId, (certCountByInst.get(instId) ?? 0) + 1);
    let set = certStudentsByInst.get(instId);
    if (!set) {
      set = new Set();
      certStudentsByInst.set(instId, set);
    }
    set.add(c.userId);
  }

  for (const r of reviews) {
    const instId = courseToInstructor.get(r.courseId);
    if (!instId) continue;
    const bucket = ratingByInst.get(instId) ?? { sum: 0, count: 0 };
    bucket.sum += r.rating;
    bucket.count += 1;
    ratingByInst.set(instId, bucket);
  }

  for (const id of uniqueIds) {
    const r = ratingByInst.get(id);
    result.set(id, {
      studentsCount: studentsByInst.get(id)?.size ?? 0,
      certificatesIssuedCount: certCountByInst.get(id) ?? 0,
      certifiedStudentsCount: certStudentsByInst.get(id)?.size ?? 0,
      averageCourseRating: r && r.count > 0 ? Math.round((r.sum / r.count) * 100) / 100 : null,
      courseReviewsCount: r?.count ?? 0,
    });
  }

  return result;
}
