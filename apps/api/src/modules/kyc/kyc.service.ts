import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { KycStatus, Prisma, SecuritySeverity } from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { FxboIntegrationService } from '../fxbo-integration/fxbo-integration.service';
import { KYC_STORAGE_ADAPTER, type KycStorageAdapter } from './adapters/kyc-storage.adapter';
import type {
  AdminKycEligibilityDto,
  AdminListKycQueryDto,
  AdminReviewKycDto,
  AdminToggleKycLockDto,
} from './dto/kyc.dto';

function sanitizeRejectReason(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().slice(0, 300);
  // Strip accidental 12+ digit ID/IBAN sequences from compliance notes.
  return cleaned.replace(/\b[A-Z]{2}\d{2}[A-Z0-9]{10,30}\b/gi, '[REDACTED_IBAN]').replace(/\d{10,}/g, '[REDACTED_ID]');
}

@Injectable()
export class KycService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly fxboService: FxboIntegrationService,
    @Inject(KYC_STORAGE_ADAPTER) private readonly kycStorage: KycStorageAdapter,
  ) {}

  private serializeClientView(record: {
    id: string;
    userId: string;
    status: KycStatus;
    providerName: string;
    externalKycRef: string | null;
    isolatedEncryptedStorageRef: string | null;
    sanitizedRejectReason: string | null;
    requireVerifiedForAdvanced: boolean;
    manualEditLocked: boolean;
    fxboSyncedAt: Date | null;
    verifiedAt: Date | null;
    expiresAt: Date | null;
    updatedAt: Date;
  }) {
    return {
      id: record.id,
      userId: record.userId,
      status: record.status,
      providerName: record.providerName,
      externalKycRef: record.externalKycRef,
      hasIsolatedEncryptedRef: Boolean(record.isolatedEncryptedStorageRef),
      sanitizedRejectReason: record.sanitizedRejectReason,
      requireVerifiedForAdvanced: record.requireVerifiedForAdvanced,
      manualEditLocked: record.manualEditLocked,
      fxboSyncedAt: record.fxboSyncedAt?.toISOString() ?? null,
      verifiedAt: record.verifiedAt?.toISOString() ?? null,
      expiresAt: record.expiresAt?.toISOString() ?? null,
      updatedAt: record.updatedAt.toISOString(),
    };
  }

  async getMyKycStatus(actor: AuthenticatedUser) {
    const record = await this.prisma.kycRecord.upsert({
      where: { userId: actor.userId },
      create: {
        userId: actor.userId,
        status: KycStatus.NOT_STARTED,
        providerName: 'FXBACKOFFICE',
      },
      update: {},
    });
    return this.serializeClientView(record);
  }

  async syncKycByUserId(userId: string, actor: AuthenticatedUser, sourceReason = 'client_sync') {
    const link = await this.prisma.fxboLink.findUnique({
      where: { userId },
      select: { id: true, fxboClientId: true },
    });

    if (!link?.fxboClientId) {
      throw new AppException({
        code: 'FXBO_LINK_NOT_FOUND',
        title: 'FXBO Account Not Linked',
        detail: 'Connect your FXBackOffice account before synchronizing KYC verification status.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const snapshot = await this.fxboService.syncKycFromRest(link.fxboClientId);
    const existing = await this.prisma.kycRecord.findUnique({ where: { userId } });

    const now = new Date();
    const isolatedRef =
      existing?.isolatedEncryptedStorageRef ??
      (await this.kycStorage.issueOpaqueStorageRef(userId)).isolatedEncryptedStorageRef;

    let updatedRecord;
    if (!existing) {
      updatedRecord = await this.prisma.kycRecord.create({
        data: {
          userId,
          status: snapshot.kycStatus,
          providerName: 'FXBACKOFFICE',
          externalKycRef: snapshot.externalKycRef,
          isolatedEncryptedStorageRef: isolatedRef,
          sanitizedRejectReason: sanitizeRejectReason(snapshot.sanitizedRejectReason),
          fxboSyncedAt: now,
          verifiedAt: snapshot.verifiedAtIso ? new Date(snapshot.verifiedAtIso) : null,
          expiresAt: snapshot.expiresAtIso ? new Date(snapshot.expiresAtIso) : null,
        },
      });
    } else if (!existing.manualEditLocked) {
      throw new AppException({
        code: 'KYC_MANUAL_OVERRIDE_ACTIVE',
        title: 'Manual Compliance Review Active',
        detail: 'Re-enable manualEditLocked before overwriting KYC status from FXBackOffice.',
        status: HttpStatus.CONFLICT,
      });
    } else {
      updatedRecord = await this.prisma.kycRecord.update({
        where: { userId },
        data: {
          status: snapshot.kycStatus,
          externalKycRef: snapshot.externalKycRef,
          isolatedEncryptedStorageRef: isolatedRef,
          sanitizedRejectReason: sanitizeRejectReason(snapshot.sanitizedRejectReason),
          fxboSyncedAt: now,
          verifiedAt: snapshot.verifiedAtIso ? new Date(snapshot.verifiedAtIso) : null,
          expiresAt: snapshot.expiresAtIso ? new Date(snapshot.expiresAtIso) : null,
        },
      });
    }

    await this.prisma.fxboLink.update({
      where: { id: link.id },
      data: {
        kycSyncStatus: snapshot.kycStatus,
        lastSyncedAt: now,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'KYC_STATUS_SYNCED',
      entityType: 'kyc_record',
      entityId: updatedRecord.id,
      severity: SecuritySeverity.MEDIUM,
      reason: sourceReason,
      metadata: {
        targetUserId: userId,
        fxboClientId: link.fxboClientId,
        status: updatedRecord.status,
      },
    });

    return this.serializeClientView(updatedRecord);
  }

  async assertVerifiedIfRequired(userId: string): Promise<void> {
    const record = await this.prisma.kycRecord.findUnique({
      where: { userId },
      select: { status: true, requireVerifiedForAdvanced: true, expiresAt: true },
    });

    if (!record || !record.requireVerifiedForAdvanced) {
      return;
    }

    const isExpired = record.expiresAt !== null && record.expiresAt <= new Date();
    if (record.status !== KycStatus.VERIFIED || isExpired) {
      throw new AppException({
        code: 'KYC_VERIFICATION_REQUIRED',
        title: 'KYC Verification Required',
        detail: 'Verified KYC status is required before accessing this advanced resource.',
        status: HttpStatus.FORBIDDEN,
      });
    }
  }

  async listAdminKyc(query: AdminListKycQueryDto) {
    const where: Prisma.KycRecordWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.manualEditLocked !== undefined) where.manualEditLocked = query.manualEditLocked;
    if (query.search) {
      where.user = {
        OR: [
          { fullName: { contains: query.search, mode: 'insensitive' } },
          { academyId: { contains: query.search, mode: 'insensitive' } },
          { email: { contains: query.search, mode: 'insensitive' } },
        ],
      };
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.kycRecord.findMany({
        where,
        select: {
          id: true,
          userId: true,
          status: true,
          providerName: true,
          externalKycRef: true,
          sanitizedRejectReason: true,
          requireVerifiedForAdvanced: true,
          manualEditLocked: true,
          fxboSyncedAt: true,
          verifiedAt: true,
          expiresAt: true,
          updatedAt: true,
          user: {
            select: {
              id: true,
              academyId: true,
              fullName: true,
              accountTier: { select: { code: true } },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.kycRecord.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async getAdminKycByUserId(userId: string) {
    const record = await this.prisma.kycRecord.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            academyId: true,
            fullName: true,
            email: true,
            accountTier: { select: { code: true, nameAr: true, nameEn: true } },
            fxboLink: {
              select: {
                fxboClientId: true,
                tradingAccountType: true,
                accountStatus: true,
                kycSyncStatus: true,
              },
            },
          },
        },
        reviewedBy: { select: { id: true, fullName: true, academyId: true } },
      },
    });
    if (!record) {
      throw new AppException({
        code: 'KYC_RECORD_NOT_FOUND',
        title: 'KYC Record Not Found',
        detail: 'No KYC compliance record exists for the specified user.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    return record;
  }

  async adminSetManualLock(userId: string, dto: AdminToggleKycLockDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.kycRecord.findUnique({ where: { userId } });
    if (!existing) {
      throw new AppException({
        code: 'KYC_RECORD_NOT_FOUND',
        title: 'KYC Record Not Found',
        detail: 'No KYC compliance record exists for this user.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const updated = await this.prisma.kycRecord.update({
      where: { userId },
      data: {
        manualEditLocked: dto.manualEditLocked,
        reviewedById: actor.userId,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: dto.manualEditLocked ? 'KYC_MANUAL_EDIT_LOCKED' : 'KYC_MANUAL_EDIT_UNLOCKED',
      entityType: 'kyc_record',
      entityId: updated.id,
      severity: SecuritySeverity.HIGH,
      reason: dto.reason,
      metadata: { targetUserId: userId, manualEditLocked: dto.manualEditLocked },
    });

    return this.serializeClientView(updated);
  }

  async adminReviewKyc(userId: string, dto: AdminReviewKycDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.kycRecord.findUnique({ where: { userId } });
    if (!existing) {
      throw new AppException({
        code: 'KYC_RECORD_NOT_FOUND',
        title: 'KYC Record Not Found',
        detail: 'No KYC compliance record exists for this user.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (existing.manualEditLocked) {
      throw new AppException({
        code: 'KYC_MANUAL_EDIT_LOCKED',
        title: 'KYC Edit Locked',
        detail: 'Unlock manualEditLocked before applying a manual KYC compliance decision.',
        status: HttpStatus.CONFLICT,
      });
    }

    const now = new Date();
    const updated = await this.prisma.kycRecord.update({
      where: { userId },
      data: {
        status: dto.status,
        sanitizedRejectReason: sanitizeRejectReason(dto.sanitizedRejectReason),
        ...(dto.requireVerifiedForAdvanced !== undefined
          ? { requireVerifiedForAdvanced: dto.requireVerifiedForAdvanced }
          : {}),
        ...(dto.expiresAt !== undefined
          ? { expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null }
          : {}),
        verifiedAt: dto.status === KycStatus.VERIFIED ? now : existing.verifiedAt,
        reviewedById: actor.userId,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'KYC_MANUAL_REVIEW_DECISION',
      entityType: 'kyc_record',
      entityId: updated.id,
      severity: SecuritySeverity.HIGH,
      reason: dto.reason,
      metadata: {
        targetUserId: userId,
        previousStatus: existing.status,
        nextStatus: dto.status,
      },
    });

    return this.serializeClientView(updated);
  }

  async adminUpdateEligibilityRule(
    userId: string,
    dto: AdminKycEligibilityDto,
    actor: AuthenticatedUser,
  ) {
    const updated = await this.prisma.kycRecord.upsert({
      where: { userId },
      create: {
        userId,
        status: KycStatus.NOT_STARTED,
        requireVerifiedForAdvanced: dto.requireVerifiedForAdvanced,
        reviewedById: actor.userId,
      },
      update: {
        requireVerifiedForAdvanced: dto.requireVerifiedForAdvanced,
        reviewedById: actor.userId,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'KYC_ELIGIBILITY_RULE_UPDATED',
      entityType: 'kyc_record',
      entityId: updated.id,
      severity: SecuritySeverity.MEDIUM,
      reason: dto.reason,
      metadata: {
        targetUserId: userId,
        requireVerifiedForAdvanced: dto.requireVerifiedForAdvanced,
      },
    });

    return this.serializeClientView(updated);
  }
}
