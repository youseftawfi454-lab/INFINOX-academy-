import { Injectable } from '@nestjs/common';
import { Prisma, SecuritySeverity } from '@prisma/client';
import { buildPaginatedMeta } from '../dto/pagination-query.dto';
import { PrismaService } from '../prisma/prisma.service';
import { PinoLoggerService } from '../logger/pino-logger.service';

export interface AuditEntryInput {
  actorId?: string | null;
  actorRoleCode?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  severity?: SecuritySeverity;
  reason?: string | null;
  metadata?: Record<string, unknown>;
  ipHash?: string | null;
  userAgentHash?: string | null;
  requestId?: string | null;
}

export interface AuditLogListQuery {
  page: number;
  limit: number;
  action?: string;
  actorId?: string;
  severity?: SecuritySeverity;
}

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|authorization|cookie|email|phone|totp|recovery|apikey|signedurl|kyc|passport|iban)/i;

@Injectable()
export class AuditLogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: PinoLoggerService,
  ) {}

  sanitize(value: unknown, depth = 0): Prisma.InputJsonValue {
    if (depth > 5 || value === null || value === undefined) {
      return null as unknown as Prisma.InputJsonValue;
    }
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return value;
    }
    if (value instanceof Date) {
      return value.toISOString();
    }
    if (Array.isArray(value)) {
      return value.slice(0, 50).map((item) => this.sanitize(item, depth + 1));
    }
    if (typeof value === 'object') {
      const output: Record<string, Prisma.InputJsonValue> = {};
      for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
        if (SENSITIVE_KEY_PATTERN.test(key)) {
          output[key] = '[REDACTED]';
        } else {
          output[key] = this.sanitize(entry, depth + 1);
        }
      }
      return output;
    }
    return String(value);
  }

  async record(input: AuditEntryInput): Promise<void> {
    try {
      const sanitizedMetadata = this.sanitize(input.metadata ?? {});
      await this.prisma.auditLog.create({
        data: {
          actorId: input.actorId ?? null,
          actorRoleCode: input.actorRoleCode ?? null,
          action: input.action,
          entityType: input.entityType,
          entityId: input.entityId ?? null,
          severity: input.severity ?? SecuritySeverity.LOW,
          reason: input.reason ?? null,
          sanitizedMetadata: sanitizedMetadata as Prisma.InputJsonValue,
          ipHash: input.ipHash ?? null,
          userAgentHash: input.userAgentHash ?? null,
          requestId: input.requestId ?? null,
        },
      });
    } catch (error) {
      this.logger.error(
        {
          event: 'audit_log_write_failed',
          action: input.action,
          entityType: input.entityType,
          errMessage: error instanceof Error ? error.message : String(error),
        },
        undefined,
        'AuditLogService',
      );
    }
  }

  async listAuditLogs(query: AuditLogListQuery) {
    const where: Prisma.AuditLogWhereInput = {};
    if (query.action) {
      where.action = { contains: query.action.trim(), mode: 'insensitive' };
    }
    if (query.actorId) {
      where.actorId = query.actorId;
    }
    if (query.severity) {
      where.severity = query.severity;
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        select: {
          id: true,
          actorId: true,
          actorRoleCode: true,
          action: true,
          entityType: true,
          entityId: true,
          severity: true,
          reason: true,
          sanitizedMetadata: true,
          requestId: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }
}
