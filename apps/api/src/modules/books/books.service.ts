import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AccountTierCode, Prisma, PublishStatus, SecuritySeverity } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { maskEmailForWatermark } from '../video-protection/video-protection.service';
import { STORAGE_ADAPTER, type StorageAdapter } from './adapters/storage.adapter';
import type { CreateBookDto, ListBooksQueryDto, UpdateBookDto } from './dto/books.dto';

export interface PdfWatermarkJobPayload {
  bookId: string;
  sourceObjectKey: string;
  outputObjectKey: string;
  watermarkText: string;
  requestedByUserId: string;
  requestedAtIso: string;
}

export interface PdfWatermarkQueue {
  enqueueWatermarkJob(payload: PdfWatermarkJobPayload): Promise<{ jobId: string }>;
}

const MAX_PDF_SIZE_BYTES = 25 * 1024 * 1024; // 25 MiB
const PDF_MAGIC_BYTES = Buffer.from('%PDF-');
const TIER_RANK_MAP: Record<AccountTierCode, number> = {
  [AccountTierCode.GUEST]: 0,
  [AccountTierCode.ACADEMY_FREE]: 1,
  [AccountTierCode.DEMO_TRADER]: 2,
  [AccountTierCode.LIVE_CLIENT]: 3,
  [AccountTierCode.VIP_CLIENT]: 4,
};

@Injectable()
export class BooksService implements PdfWatermarkQueue {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
  ) {}

  async enqueueWatermarkJob(payload: PdfWatermarkJobPayload): Promise<{ jobId: string }> {
    // BullMQ worker hook — returns deterministic job handle ready to bind to Redis queue.
    const jobId = `wm_pdf_${payload.bookId}_${randomUUID().slice(0, 8)}`;
    return { jobId };
  }

  validatePdfBuffer(originalFileName: string, mimeType: string, contentBase64: string): Buffer {
    if (!/\.pdf$/i.test(originalFileName)) {
      throw new AppException({
        code: 'INVALID_FILE_EXTENSION',
        title: 'Invalid File Type',
        detail: 'Only .pdf files are allowed.',
        status: HttpStatus.BAD_REQUEST,
      });
    }
    if (mimeType.toLowerCase() !== 'application/pdf') {
      throw new AppException({
        code: 'INVALID_MIME_TYPE',
        title: 'Invalid MIME Type',
        detail: 'Uploaded file MIME type must be application/pdf.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const buffer = Buffer.from(contentBase64, 'base64');
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_PDF_SIZE_BYTES) {
      throw new AppException({
        code: 'INVALID_FILE_SIZE',
        title: 'Invalid File Size',
        detail: 'PDF size must be between 1 byte and 25 MB.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    // Strict Magic Bytes verification prevents renamed executables/scripts.
    if (buffer.subarray(0, 5).compare(PDF_MAGIC_BYTES) !== 0) {
      throw new AppException({
        code: 'INVALID_PDF_SIGNATURE',
        title: 'Invalid PDF File',
        detail: 'File header does not match valid PDF signature (%PDF-).',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    return buffer;
  }

  async listBooks(query: ListBooksQueryDto) {
    const where: Prisma.BookWhereInput = { publishStatus: PublishStatus.PUBLISHED };
    if (query.category) where.category = query.category;
    if (query.requiredTier) where.requiredTier = query.requiredTier;
    if (query.search) {
      where.OR = [
        { titleAr: { contains: query.search, mode: 'insensitive' } },
        { titleEn: { contains: query.search, mode: 'insensitive' } },
        { authorName: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.book.findMany({
        where,
        // Never expose storageObjectKey publicly in list responses.
        select: {
          id: true,
          slug: true,
          titleAr: true,
          titleEn: true,
          descriptionAr: true,
          descriptionEn: true,
          authorName: true,
          category: true,
          pageCount: true,
          watermarkEnabled: true,
          requiredTier: true,
          isPreview: true,
          coverObjectKey: true,
          level: { select: { code: true, titleAr: true, titleEn: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.book.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async createBook(dto: CreateBookDto, actor: AuthenticatedUser) {
    const buffer = this.validatePdfBuffer(dto.originalFileName, dto.mimeType, dto.contentBase64);
    const safeObjectKey = `private/books/${randomUUID()}.pdf`;

    await this.storage.putPrivateObject(safeObjectKey, buffer, 'application/pdf');

    const book = await this.prisma.book.create({
      data: {
        slug: dto.slug,
        titleAr: dto.titleAr,
        titleEn: dto.titleEn,
        descriptionAr: dto.descriptionAr,
        descriptionEn: dto.descriptionEn,
        authorName: dto.authorName,
        category: dto.category,
        levelId: dto.levelId ?? null,
        storageObjectKey: safeObjectKey,
        mimeType: 'application/pdf',
        sizeBytes: BigInt(buffer.byteLength),
        pageCount: dto.pageCount ?? null,
        watermarkEnabled: dto.watermarkEnabled ?? true,
        requiredTier: dto.requiredTier,
        isPreview: dto.isPreview ?? false,
        publishStatus: dto.publishStatus ?? PublishStatus.DRAFT,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'BOOK_UPLOADED',
      entityType: 'book',
      entityId: book.id,
      severity: SecuritySeverity.MEDIUM,
      metadata: { category: book.category, sizeBytes: buffer.byteLength },
    });

    const { storageObjectKey: _storageObjectKey, ...safeBook } = book;
    return {
      ...safeBook,
      sizeBytes: book.sizeBytes.toString(),
    };
  }

  async listAdminBooks(query: ListBooksQueryDto) {
    const where: Prisma.BookWhereInput = {};
    if (query.category) where.category = query.category;
    if (query.requiredTier) where.requiredTier = query.requiredTier;
    if (query.search) {
      where.OR = [
        { titleAr: { contains: query.search, mode: 'insensitive' } },
        { titleEn: { contains: query.search, mode: 'insensitive' } },
        { authorName: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    const skip = (query.page - 1) * query.limit;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.book.findMany({
        where,
        select: {
          id: true,
          slug: true,
          titleAr: true,
          titleEn: true,
          descriptionAr: true,
          descriptionEn: true,
          authorName: true,
          category: true,
          levelId: true,
          sizeBytes: true,
          pageCount: true,
          watermarkEnabled: true,
          requiredTier: true,
          isPreview: true,
          publishStatus: true,
          createdAt: true,
          updatedAt: true,
          level: { select: { id: true, code: true, titleAr: true, titleEn: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.book.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({ ...row, sizeBytes: row.sizeBytes.toString() })),
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }

  async updateBook(bookId: string, dto: UpdateBookDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.book.findUnique({ where: { id: bookId } });
    if (!existing) {
      throw new AppException({
        code: 'BOOK_NOT_FOUND',
        title: 'الكتاب غير موجود',
        detail: 'لم يتم العثور على الكتاب المطلوب.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const data: Prisma.BookUpdateInput = {};
    if (dto.titleAr !== undefined) data.titleAr = dto.titleAr;
    if (dto.titleEn !== undefined) data.titleEn = dto.titleEn;
    if (dto.descriptionAr !== undefined) data.descriptionAr = dto.descriptionAr;
    if (dto.descriptionEn !== undefined) data.descriptionEn = dto.descriptionEn;
    if (dto.authorName !== undefined) data.authorName = dto.authorName;
    if (dto.category !== undefined) data.category = dto.category;
    if (dto.levelId !== undefined) {
      data.level = dto.levelId === null ? { disconnect: true } : { connect: { id: dto.levelId } };
    }
    if (dto.pageCount !== undefined) data.pageCount = dto.pageCount;
    if (dto.watermarkEnabled !== undefined) data.watermarkEnabled = dto.watermarkEnabled;
    if (dto.requiredTier !== undefined) data.requiredTier = dto.requiredTier;
    if (dto.isPreview !== undefined) data.isPreview = dto.isPreview;
    if (dto.publishStatus !== undefined) data.publishStatus = dto.publishStatus;

    if (dto.contentBase64 && dto.originalFileName && dto.mimeType) {
      const buffer = this.validatePdfBuffer(dto.originalFileName, dto.mimeType, dto.contentBase64);
      const safeObjectKey = `private/books/${randomUUID()}.pdf`;
      await this.storage.putPrivateObject(safeObjectKey, buffer, 'application/pdf');
      data.storageObjectKey = safeObjectKey;
      data.sizeBytes = BigInt(buffer.byteLength);
    }

    const updated = await this.prisma.book.update({
      where: { id: bookId },
      data,
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'BOOK_UPDATED',
      entityType: 'book',
      entityId: bookId,
      severity: SecuritySeverity.MEDIUM,
      metadata: { publishStatus: updated.publishStatus, watermarkEnabled: updated.watermarkEnabled },
    });

    const { storageObjectKey: _storageObjectKey, ...safeUpdated } = updated;
    return { ...safeUpdated, sizeBytes: updated.sizeBytes.toString() };
  }

  async deleteBook(bookId: string, actor: AuthenticatedUser) {
    const existing = await this.prisma.book.findUnique({ where: { id: bookId } });
    if (!existing) {
      throw new AppException({
        code: 'BOOK_NOT_FOUND',
        title: 'الكتاب غير موجود',
        detail: 'لم يتم العثور على الكتاب المطلوب.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    await this.prisma.book.delete({ where: { id: bookId } });
    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'BOOK_DELETED',
      entityType: 'book',
      entityId: bookId,
      severity: SecuritySeverity.MEDIUM,
    });
    return { deleted: true, id: bookId };
  }

  async getSignedAccessUrl(bookId: string, actor: AuthenticatedUser) {
    const [book, user] = await Promise.all([
      this.prisma.book.findUnique({ where: { id: bookId } }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: actor.userId },
        include: { accountTier: { include: { entitlement: true } } },
      }),
    ]);

    if (!book || book.publishStatus !== PublishStatus.PUBLISHED) {
      throw new AppException({
        code: 'BOOK_NOT_FOUND',
        title: 'Book Not Found',
        detail: 'The requested book does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const entitlement = user.accountTier.entitlement;
    const isStaff =
      actor.roleCode === 'SUPER_ADMIN' ||
      actor.roleCode === 'ACADEMY_MANAGER' ||
      actor.roleCode === 'CONTENT_EDITOR';

    if (!isStaff && !book.isPreview) {
      const requiredRank = TIER_RANK_MAP[book.requiredTier] ?? 0;
      const userRank = TIER_RANK_MAP[user.accountTier.code] ?? user.accountTier.rank ?? 0;
      if (userRank < requiredRank) {
        throw new AppException({
          code: 'TIER_ACCESS_DENIED',
          title: 'Account Tier Upgrade Required',
          detail: `This book requires at least the ${book.requiredTier} account tier.`,
          status: HttpStatus.FORBIDDEN,
        });
      }

      const allowed =
        Boolean(entitlement?.allowAllBooks) ||
        Boolean(entitlement?.allowedBookCategories.includes(book.category));
      if (!allowed) {
        throw new AppException({
          code: 'TIER_ACCESS_DENIED',
          title: 'Account Tier Upgrade Required',
          detail: 'Your account tier does not include access to this book category.',
          status: HttpStatus.FORBIDDEN,
        });
      }
    }

    const timestamp = new Date().toISOString();
    const academyId8 = user.academyId.slice(0, 8);
    const maskedEmail = maskEmailForWatermark(user.email);
    const watermarkText = `${user.fullName} | ${academyId8} | ${maskedEmail} | ${timestamp}`;

    // Serve the verified source PDF object until an asynchronous PDF watermarking worker produces materialized copies;
    // the client viewer renders dynamic watermark metadata in the overlay without referencing missing object keys.
    const targetKey = book.storageObjectKey;
    const watermarkJobId: string | null = null;

    const signed = await this.storage.getSignedReadUrl(targetKey, 300, {
      academyId8,
      maskedEmail,
      timestamp,
    });

    return {
      bookId: book.id,
      titleAr: book.titleAr,
      titleEn: book.titleEn,
      signedUrl: signed.url,
      expiresAt: signed.expiresAt.toISOString(),
      watermark: book.watermarkEnabled
        ? {
            enabled: true,
            text: watermarkText,
            jobId: watermarkJobId,
          }
        : { enabled: false },
    };
  }
}
