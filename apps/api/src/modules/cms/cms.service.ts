import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, PublishStatus, SecuritySeverity } from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import type { UpsertCmsSectionDto, UpsertRegulatoryLicenseDto } from './dto/cms.dto';

@Injectable()
export class CmsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async listPublicSections() {
    return this.prisma.cmsSection.findMany({
      where: { publishStatus: PublishStatus.PUBLISHED },
      select: {
        key: true,
        titleAr: true,
        titleEn: true,
        payloadJson: true,
        version: true,
        publishedAt: true,
      },
      orderBy: { key: 'asc' },
    });
  }

  async listAdminSections() {
    return this.prisma.cmsSection.findMany({
      include: {
        updatedBy: { select: { id: true, academyId: true, fullName: true } },
      },
      orderBy: { key: 'asc' },
    });
  }

  async getPublicSection(key: string) {
    const section = await this.prisma.cmsSection.findFirst({
      where: { key, publishStatus: PublishStatus.PUBLISHED },
    });
    if (!section) {
      throw new AppException({
        code: 'CMS_SECTION_NOT_FOUND',
        title: 'Section Not Found',
        detail: `No published CMS section found for key "${key}".`,
        status: HttpStatus.NOT_FOUND,
      });
    }
    return section;
  }

  async upsertSection(key: string, dto: UpsertCmsSectionDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.cmsSection.findUnique({ where: { key } });
    const nextVersion = (existing?.version ?? 0) + 1;
    const status = dto.publishStatus ?? PublishStatus.PUBLISHED;

    const section = await this.prisma.cmsSection.upsert({
      where: { key },
      update: {
        titleAr: dto.titleAr,
        titleEn: dto.titleEn,
        payloadJson: dto.payloadJson as Prisma.InputJsonValue,
        publishStatus: status,
        version: nextVersion,
        publishedAt: status === PublishStatus.PUBLISHED ? new Date() : existing?.publishedAt ?? null,
        updatedById: actor.userId,
      },
      create: {
        key,
        titleAr: dto.titleAr,
        titleEn: dto.titleEn,
        payloadJson: dto.payloadJson as Prisma.InputJsonValue,
        publishStatus: status,
        version: 1,
        publishedAt: status === PublishStatus.PUBLISHED ? new Date() : null,
        updatedById: actor.userId,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'CMS_SECTION_UPDATED',
      entityType: 'cms_section',
      entityId: section.id,
      severity: SecuritySeverity.MEDIUM,
      metadata: { key, version: section.version, publishStatus: status },
    });

    return section;
  }

  async listPublicLicenses() {
    return this.prisma.regulatoryLicense.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async listAdminLicenses() {
    return this.prisma.regulatoryLicense.findMany({
      orderBy: { sortOrder: 'asc' },
    });
  }

  async upsertLicense(code: string, dto: UpsertRegulatoryLicenseDto, actor: AuthenticatedUser) {
    const normalizedCode = code.trim().toUpperCase();
    const license = await this.prisma.regulatoryLicense.upsert({
      where: { code: normalizedCode },
      update: {
        ...dto,
        registeredAddress: dto.registeredAddress ?? null,
      },
      create: {
        code: normalizedCode,
        sortOrder: dto.sortOrder,
        jurisdictionAr: dto.jurisdictionAr,
        jurisdictionEn: dto.jurisdictionEn,
        entityName: dto.entityName,
        regulatorLabelAr: dto.regulatorLabelAr,
        regulatorLabelEn: dto.regulatorLabelEn,
        licenseNumber: dto.licenseNumber,
        registeredAddress: dto.registeredAddress ?? null,
        isPrimaryFour: dto.isPrimaryFour ?? true,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'REGULATORY_LICENSE_UPDATED',
      entityType: 'regulatory_license',
      entityId: license.id,
      severity: SecuritySeverity.HIGH,
      metadata: { code: normalizedCode, licenseNumber: license.licenseNumber },
    });

    return license;
  }
}
