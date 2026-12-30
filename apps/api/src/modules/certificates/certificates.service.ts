import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  CertificateDisplayMode,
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
        course: { select: { titleAr: true, titleEn: true, slug: true } },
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
      serialCode: cert.serialCode,
      status: cert.revokedAt ? 'REVOKED' : 'VALID',
      holderName: displayedHolderName,
      displayMode: cert.publicDisplayMode,
      courseTitleAr: cert.course.titleAr,
      courseTitleEn: cert.course.titleEn,
      issuedAt: cert.issuedAt.toISOString(),
      revokedAt: cert.revokedAt?.toISOString() ?? null,
      qrVerifyUrl,
      qrCodeDataUrl,
    };
  }

  async listMyCertificates(actor: AuthenticatedUser) {
    return this.prisma.certificate.findMany({
      where: { userId: actor.userId },
      select: {
        id: true,
        serialCode: true,
        publicDisplayMode: true,
        issuedAt: true,
        revokedAt: true,
        course: { select: { id: true, slug: true, titleAr: true, titleEn: true } },
      },
      orderBy: { issuedAt: 'desc' },
    });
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
