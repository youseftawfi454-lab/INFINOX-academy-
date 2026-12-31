import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  CertificateDisplayMode,
  NotificationType,
  PublishStatus,
  QuizAttemptStatus,
  SecuritySeverity,
} from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import * as QRCode from 'qrcode';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { STORAGE_ADAPTER, type StorageAdapter } from '../books/adapters/storage.adapter';

function buildMinimalBrandedPdf(params: {
  serialCode: string;
  holderName: string;
  courseTitle: string;
  issuedAtIso: string;
}): Buffer {
  // Generates a standards-compliant single-page PDF stamped with INFINOX Academy identity.
  // Note: full Arabic glyph shaping requires pdfkit/puppeteer with an embedded Arabic TTF font.
  const escapePdf = (text: string) =>
    Array.from(text, (ch) => {
      const code = ch.charCodeAt(0);
      return code <= 0x1f || code === 0x7f ? ' ' : ch;
    })
      .join('')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .trim();

  const streamContent = [
    '0 0 0 rg',
    '0 0 842 595 re f',
    '0.96 0.77 0 rg',
    '24 24 794 547 re S',
    '1 1 1 rg',
    'BT /F1 28 Tf 180 460 Td (INFINOX TRADING ACADEMY) Tj ET',
    '0.96 0.77 0 rg',
    'BT /F1 18 Tf 260 410 Td (CERTIFICATE OF COMPLETION) Tj ET',
    '1 1 1 rg',
    `BT /F1 24 Tf 180 330 Td (${escapePdf(params.holderName)}) Tj ET`,
    '0.85 0.85 0.85 rg',
    `BT /F1 14 Tf 180 280 Td (Course: ${escapePdf(params.courseTitle)}) Tj ET`,
    `BT /F1 12 Tf 180 240 Td (Serial Code: ${escapePdf(params.serialCode)}) Tj ET`,
    `BT /F1 12 Tf 180 210 Td (Issued At: ${escapePdf(params.issuedAtIso)}) Tj ET`,
  ].join('\n');

  const objects: string[] = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n',
    `5 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >> stream\n${streamContent}\nendstream endobj\n`,
  ];

  let body = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'utf8'));
    body += obj;
  }

  const xrefStart = Buffer.byteLength(body, 'utf8');
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    body += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(body, 'utf8');
}

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
  ) {}

  private generateSerialCode(): string {
    const year = new Date().getUTCFullYear();
    const token = randomBytes(6).toString('hex').toUpperCase();
    return `INFX-${year}-${token}`;
  }

  private formatShortName(fullName: string): string {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length <= 1) return parts[0] ?? fullName;
    return `${parts[0]} ${parts[parts.length - 1][0]}.`;
  }

  async issueIfEligible(userId: string, courseId: string) {
    const existing = await this.prisma.certificate.findFirst({
      where: { userId, courseId, revokedAt: null },
    });
    if (existing) {
      return existing;
    }

    const [user, course, enrollment] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        include: { accountTier: { include: { entitlement: true } } },
      }),
      this.prisma.course.findUniqueOrThrow({ where: { id: courseId } }),
      this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId } },
      }),
    ]);

    const entitlement = user.accountTier.entitlement;
    const tierEligible = course.isExclusive
      ? Boolean(entitlement?.exclusiveCertificatesEligible)
      : Boolean(entitlement?.certificateEligible);

    if (!tierEligible) {
      return null;
    }

    if (!enrollment || enrollment.progressPercent < 100) {
      return null;
    }

    const publishedQuizzes = await this.prisma.quiz.findMany({
      where: { courseId, publishStatus: PublishStatus.PUBLISHED },
      select: { id: true },
    });
    if (publishedQuizzes.length > 0) {
      const passedAttempts = await this.prisma.quizAttempt.findMany({
        where: {
          userId,
          quizId: { in: publishedQuizzes.map((q) => q.id) },
          status: QuizAttemptStatus.SUBMITTED,
          passed: true,
        },
        select: { quizId: true },
        distinct: ['quizId'],
      });
      if (passedAttempts.length < publishedQuizzes.length) {
        return null;
      }
    }

    const serialCode = this.generateSerialCode();
    const issuedAt = new Date();
    const verificationHash = createHash('sha256')
      .update(`${serialCode}:${user.id}:${course.id}:${issuedAt.toISOString()}`)
      .digest('hex');

    const holderShortName = this.formatShortName(user.fullName);
    const pdfBuffer = buildMinimalBrandedPdf({
      serialCode,
      holderName:
        user.certificateDisplayMode === CertificateDisplayMode.FIRST_NAME_INITIAL
          ? holderShortName
          : user.fullName,
      courseTitle: course.titleEn,
      issuedAtIso: issuedAt.toISOString(),
    });
    const pdfSha256 = createHash('sha256').update(pdfBuffer).digest('hex');
    const pdfObjectKey = `private/certificates/${serialCode}.pdf`;
    await this.storage.putPrivateObject(pdfObjectKey, pdfBuffer, 'application/pdf');

    const certificate = await this.prisma.certificate.create({
      data: {
        serialCode,
        verificationHash,
        userId: user.id,
        courseId: course.id,
        holderFullName: user.fullName,
        holderShortName,
        publicDisplayMode: user.certificateDisplayMode,
        issuedAt,
        pdfObjectKey,
        pdfSha256,
      },
    });

    await this.prisma.notification
      .create({
        data: {
          userId: user.id,
          type: NotificationType.CERTIFICATE,
          titleAr: 'تهانينا! صدرت شهادتك الجديدة',
          titleEn: 'Congratulations! Your certificate is ready',
          bodyAr: `تم إصدار شهادة إتمام كورس «${course.titleAr}» برقم ${serialCode}.`,
          bodyEn: `Your completion certificate for "${course.titleEn}" has been issued (${serialCode}).`,
          actionPath: '/clients/certificates',
        },
      })
      .catch(() => undefined);

    await this.auditLog.record({
      actorId: user.id,
      action: 'CERTIFICATE_ISSUED',
      entityType: 'certificate',
      entityId: certificate.id,
      severity: SecuritySeverity.MEDIUM,
      metadata: { serialCode, courseId },
    });

    return certificate;
  }

  async verifyPublic(serialCode: string) {
    const cert = await this.prisma.certificate.findUnique({
      where: { serialCode: serialCode.trim().toUpperCase() },
      include: {
        course: {
          select: {
            titleAr: true,
            titleEn: true,
            slug: true,
            instructor: {
              select: {
                specialtyAr: true,
                specialtyEn: true,
                user: { select: { fullName: true } },
              },
            },
          },
        },
      },
    });

    if (!cert) {
      throw new AppException({
        code: 'CERTIFICATE_NOT_FOUND',
        title: 'Certificate Not Found',
        detail: 'No certificate matches the provided serial code.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    // Strict privacy honoring student's display preference (FULL_NAME default / FIRST_NAME_INITIAL optional).
    const displayedHolderName =
      cert.publicDisplayMode === CertificateDisplayMode.FIRST_NAME_INITIAL
        ? cert.holderShortName
        : cert.holderFullName;

    const webBaseUrl = (
      process.env.WEB_PUBLIC_BASE_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      'https://academy.infinox.com'
    ).replace(/\/+$/, '');
    const qrVerifyUrl = `${webBaseUrl}/ar/verify/${encodeURIComponent(cert.serialCode)}`;
    const qrCodeDataUrl = await QRCode.toDataURL(qrVerifyUrl);

    return {
      valid: !cert.revokedAt,
      serialCode: cert.serialCode,
      verificationCode: cert.serialCode,
      status: cert.revokedAt ? 'REVOKED' : 'VALID',
      holderName: displayedHolderName,
      recipientDisplayName: displayedHolderName,
      displayMode: cert.publicDisplayMode,
      courseTitleAr: cert.course.titleAr,
      courseTitleEn: cert.course.titleEn,
      instructorName: cert.course.instructor?.user?.fullName ?? null,
      issuedAt: cert.issuedAt.toISOString(),
      revokedAt: cert.revokedAt?.toISOString() ?? null,
      qrVerifyUrl,
      qrCodeDataUrl,
    };
  }

  async listMyCertificates(actor: AuthenticatedUser) {
    const rows = await this.prisma.certificate.findMany({
      where: { userId: actor.userId },
      select: {
        id: true,
        serialCode: true,
        publicDisplayMode: true,
        issuedAt: true,
        revokedAt: true,
        course: {
          select: {
            id: true,
            slug: true,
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
      orderBy: { issuedAt: 'desc' },
    });

    return rows.map((row) => ({
      ...row,
      instructorId: row.course.instructor?.id ?? null,
      instructorName: row.course.instructor?.user?.fullName ?? null,
    }));
  }

  async getMyAchievements(actor: AuthenticatedUser) {
    const userId = actor.userId;

    const [enrollments, certificates, watchedLessonsCount, quizAgg, myReviews] = await Promise.all([
      this.prisma.enrollment.findMany({
        where: { userId },
        orderBy: [{ completedAt: 'desc' }, { lastAccessedAt: 'desc' }, { enrolledAt: 'desc' }],
        select: {
          id: true,
          courseId: true,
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
              instructor: {
                select: {
                  id: true,
                  specialtyAr: true,
                  specialtyEn: true,
                  user: { select: { fullName: true } },
                },
              },
              modules: {
                select: {
                  lessons: { select: { id: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.certificate.findMany({
        where: { userId },
        orderBy: { issuedAt: 'desc' },
        select: {
          id: true,
          serialCode: true,
          publicDisplayMode: true,
          issuedAt: true,
          revokedAt: true,
          courseId: true,
          course: {
            select: {
              id: true,
              slug: true,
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
      this.prisma.lessonProgress.count({
        where: { userId, isCompleted: true },
      }),
      this.prisma.quizAttempt.findMany({
        where: { userId, status: QuizAttemptStatus.SUBMITTED, scorePercent: { not: null } },
        select: {
          scorePercent: true,
          quiz: { select: { courseId: true } },
        },
      }),
      this.prisma.courseReview.findMany({
        where: { studentUserId: userId },
        select: {
          id: true,
          courseId: true,
          rating: true,
          comment: true,
          status: true,
          updatedAt: true,
        },
      }),
    ]);

    // Batched completed lesson counts per enrolled course
    const lessonIdsByCourse = new Map<string, string[]>();
    const allEnrolledLessonIds: string[] = [];
    for (const enr of enrollments) {
      const ids = enr.course.modules.flatMap((m) => m.lessons.map((l) => l.id));
      lessonIdsByCourse.set(enr.courseId, ids);
      allEnrolledLessonIds.push(...ids);
    }

    const completedLessonRows =
      allEnrolledLessonIds.length > 0
        ? await this.prisma.lessonProgress.findMany({
            where: { userId, isCompleted: true, lessonId: { in: allEnrolledLessonIds } },
            select: { lessonId: true },
          })
        : [];
    const completedLessonSet = new Set(completedLessonRows.map((r) => r.lessonId));

    const reviewByCourse = new Map(myReviews.map((r) => [r.courseId, r]));
    const certByCourse = new Map(
      certificates.filter((c) => !c.revokedAt).map((c) => [c.courseId, c]),
    );

    // Quiz average overall & per course
    const quizByCourse = new Map<string, { sum: number; count: number }>();
    let quizSumAll = 0;
    let quizCountAll = 0;
    for (const qa of quizAgg) {
      const score = qa.scorePercent ?? 0;
      quizSumAll += score;
      quizCountAll += 1;
      const cid = qa.quiz.courseId;
      const b = quizByCourse.get(cid) ?? { sum: 0, count: 0 };
      b.sum += score;
      b.count += 1;
      quizByCourse.set(cid, b);
    }

    // Group valid certificates by instructor
    const byInstructorMap = new Map<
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
      const existing = byInstructorMap.get(inst.id);
      if (!existing) {
        byInstructorMap.set(inst.id, {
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

    const completedCourses = [];
    const inProgressCourses = [];

    for (const enr of enrollments) {
      const courseLessonIds = lessonIdsByCourse.get(enr.courseId) ?? [];
      const doneCount = courseLessonIds.filter((id) => completedLessonSet.has(id)).length;
      const isCompleted = Boolean(enr.completedAt) || (enr.progressPercent ?? 0) >= 100;
      const cert = certByCourse.get(enr.courseId) ?? null;
      const rev = reviewByCourse.get(enr.courseId) ?? null;
      const qBucket = quizByCourse.get(enr.courseId);
      const entry = {
        courseId: enr.courseId,
        slug: enr.course.slug,
        titleAr: enr.course.titleAr,
        titleEn: enr.course.titleEn,
        instructorId: enr.course.instructor?.id ?? null,
        instructorName: enr.course.instructor?.user?.fullName ?? null,
        progressPercent: Math.round(enr.progressPercent ?? 0),
        completedLessonsCount: doneCount,
        totalLessonsCount: courseLessonIds.length,
        lastAccessedAt: enr.lastAccessedAt ? enr.lastAccessedAt.toISOString() : null,
        completedAt: enr.completedAt ? enr.completedAt.toISOString() : null,
        quizAveragePercent:
          qBucket && qBucket.count > 0 ? Math.round(qBucket.sum / qBucket.count) : null,
        certificateId: cert?.id ?? null,
        certificateSerialCode: cert?.serialCode ?? null,
        canReview: isCompleted || doneCount > 0,
        myReview: rev
          ? {
              id: rev.id,
              rating: rev.rating,
              comment: rev.comment,
              status: rev.status,
              updatedAt: rev.updatedAt.toISOString(),
            }
          : null,
      };

      if (isCompleted) completedCourses.push(entry);
      else inProgressCourses.push(entry);
    }

    return {
      stats: {
        completedCoursesCount: completedCourses.length,
        inProgressCoursesCount: inProgressCourses.length,
        certificatesCount: certificates.filter((c) => !c.revokedAt).length,
        watchedLessonsCount,
        averageQuizScorePercent:
          quizCountAll > 0 ? Math.round((quizSumAll / quizCountAll) * 10) / 10 : null,
      },
      byInstructor: Array.from(byInstructorMap.values())
        .sort((a, b) => b.certificatesCount - a.certificatesCount)
        .map((r) => ({
          instructorId: r.instructorId,
          instructorName: r.instructorName,
          specialtyAr: r.specialtyAr,
          specialtyEn: r.specialtyEn,
          certificatesCount: r.certificatesCount,
          courseTitlesAr: Array.from(r.courseTitlesAr),
          courseTitlesEn: Array.from(r.courseTitlesEn),
        })),
      completedCourses,
      inProgressCourses,
      certificates: certificates.map((c) => ({
        id: c.id,
        serialCode: c.serialCode,
        publicDisplayMode: c.publicDisplayMode,
        issuedAt: c.issuedAt.toISOString(),
        revokedAt: c.revokedAt ? c.revokedAt.toISOString() : null,
        course: {
          id: c.course.id,
          slug: c.course.slug,
          titleAr: c.course.titleAr,
          titleEn: c.course.titleEn,
        },
        instructorId: c.course.instructor?.id ?? null,
        instructorName: c.course.instructor?.user?.fullName ?? null,
      })),
    };
  }

  async getSignedDownloadUrl(certificateId: string, actor: AuthenticatedUser) {
    const cert = await this.prisma.certificate.findUnique({ where: { id: certificateId } });
    if (!cert) {
      throw new AppException({
        code: 'CERTIFICATE_NOT_FOUND',
        title: 'Certificate Not Found',
        detail: 'Certificate not found.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    const isAdmin = actor.roleCode === 'SUPER_ADMIN' || actor.roleCode === 'ACADEMY_MANAGER';
    if (!isAdmin && cert.userId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'You can only download your own certificates.',
        status: HttpStatus.FORBIDDEN,
      });
    }
    if (!cert.pdfObjectKey) {
      throw new AppException({
        code: 'CERTIFICATE_PDF_UNAVAILABLE',
        title: 'PDF Unavailable',
        detail: 'Certificate PDF is not yet rendered.',
        status: HttpStatus.CONFLICT,
      });
    }

    const signed = await this.storage.getSignedReadUrl(cert.pdfObjectKey, 300);
    return {
      serialCode: cert.serialCode,
      signedUrl: signed.url,
      expiresAt: signed.expiresAt.toISOString(),
    };
  }

  async revoke(certificateId: string, reason: string, actor: AuthenticatedUser) {
    const cert = await this.prisma.certificate.findUnique({ where: { id: certificateId } });
    if (!cert) {
      throw new AppException({
        code: 'CERTIFICATE_NOT_FOUND',
        title: 'Certificate Not Found',
        detail: 'Certificate not found.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    if (cert.revokedAt) {
      return cert;
    }

    const updated = await this.prisma.certificate.update({
      where: { id: certificateId },
      data: {
        revokedAt: new Date(),
        revokeReason: reason,
        revokedById: actor.userId,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'CERTIFICATE_REVOKED',
      entityType: 'certificate',
      entityId: cert.id,
      severity: SecuritySeverity.CRITICAL,
      reason,
      metadata: { serialCode: cert.serialCode },
    });

    return updated;
  }

  async reissue(certificateId: string, actor: AuthenticatedUser) {
    const cert = await this.prisma.certificate.findUnique({
      where: { id: certificateId },
      include: { course: true, user: true },
    });
    if (!cert) {
      throw new AppException({
        code: 'CERTIFICATE_NOT_FOUND',
        title: 'Certificate Not Found',
        detail: 'Certificate not found.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const pdfBuffer = buildMinimalBrandedPdf({
      serialCode: cert.serialCode,
      holderName:
        cert.user.certificateDisplayMode === CertificateDisplayMode.FIRST_NAME_INITIAL
          ? cert.holderShortName
          : cert.holderFullName,
      courseTitle: cert.course.titleEn,
      issuedAtIso: cert.issuedAt.toISOString(),
    });
    const pdfSha256 = createHash('sha256').update(pdfBuffer).digest('hex');
    const pdfObjectKey = `private/certificates/${cert.serialCode}-reissued.pdf`;
    await this.storage.putPrivateObject(pdfObjectKey, pdfBuffer, 'application/pdf');

    const updated = await this.prisma.certificate.update({
      where: { id: cert.id },
      data: {
        pdfObjectKey,
        pdfSha256,
        publicDisplayMode: cert.user.certificateDisplayMode,
        revokedAt: null,
        revokeReason: null,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'CERTIFICATE_REISSUED',
      entityType: 'certificate',
      entityId: cert.id,
      severity: SecuritySeverity.HIGH,
      metadata: { serialCode: cert.serialCode },
    });

    return updated;
  }
}
