import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  NotificationType,
  PortalType,
  Prisma,
  SecuritySeverity,
  TicketPriority,
  TicketStatus,
} from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import * as path from 'node:path';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { STORAGE_ADAPTER, type StorageAdapter } from '../books/adapters/storage.adapter';
import {
  SERVICE_DESK_ADAPTER,
  type ServiceDeskAdapter,
} from './adapters/service-desk.adapter';
import type {
  AdminUpdateTicketDto,
  CreateSupportTicketDto,
  ListSupportTicketsQueryDto,
  ReplySupportTicketDto,
  SupportAttachmentInputDto,
} from './dto/support.dto';

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MiB

const ALLOWED_EXTENSION_BY_MIME: Record<string, readonly string[]> = {
  'application/pdf': ['.pdf'],
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
};

export interface ValidatedAttachmentResult {
  buffer: Buffer;
  sanitizedFilename: string;
  mimeType: string;
  extension: string;
}

/**
 * Validates uploaded support attachments using filename allowlist, MIME allowlist,
 * strict decoded byte limit, and magic-byte header verification.
 */
export function validateSupportAttachmentBuffer(
  filename: string,
  mimeType: string,
  base64Data: string,
): ValidatedAttachmentResult {
  const cleanName = path.basename(filename.trim());
  if (!/^[a-zA-Z0-9._-]+$/.test(cleanName)) {
    throw new AppException({
      code: 'SUPPORT_ATTACHMENT_FILENAME_INVALID',
      title: 'Invalid Attachment Filename',
      detail: 'Attachment filename contains prohibited characters.',
      status: HttpStatus.BAD_REQUEST,
    });
  }

  const allowedExtensions = ALLOWED_EXTENSION_BY_MIME[mimeType];
  if (!allowedExtensions) {
    throw new AppException({
      code: 'SUPPORT_ATTACHMENT_MIME_FORBIDDEN',
      title: 'Unsupported Attachment Type',
      detail: 'Only PDF, PNG, JPEG, and WEBP attachments are permitted.',
      status: HttpStatus.BAD_REQUEST,
    });
  }

  const ext = path.extname(cleanName).toLowerCase();
  if (!allowedExtensions.includes(ext)) {
    throw new AppException({
      code: 'SUPPORT_ATTACHMENT_EXTENSION_MISMATCH',
      title: 'Attachment Extension Mismatch',
      detail: `File extension "${ext || 'none'}" does not match MIME type "${mimeType}".`,
      status: HttpStatus.BAD_REQUEST,
    });
  }

  let buffer: Buffer;
  try {
    buffer = Buffer.from(base64Data, 'base64');
  } catch {
    throw new AppException({
      code: 'SUPPORT_ATTACHMENT_INVALID_BASE64',
      title: 'Invalid Attachment Payload',
      detail: 'Attachment base64 encoding is malformed.',
      status: HttpStatus.BAD_REQUEST,
    });
  }

  if (buffer.byteLength === 0 || buffer.byteLength > MAX_ATTACHMENT_BYTES) {
    throw new AppException({
      code: 'SUPPORT_ATTACHMENT_SIZE_EXCEEDED',
      title: 'Invalid Attachment Size',
      detail: `Attachment size must be between 1 byte and ${MAX_ATTACHMENT_BYTES} bytes.`,
      status: HttpStatus.PAYLOAD_TOO_LARGE,
    });
  }

  const magicValid = verifyMagicBytes(mimeType, buffer);
  if (!magicValid) {
    throw new AppException({
      code: 'SUPPORT_ATTACHMENT_MAGIC_MISMATCH',
      title: 'Malformed or Spoofed Attachment',
      detail: 'File binary signature does not match the declared file type.',
      status: HttpStatus.BAD_REQUEST,
    });
  }

  return {
    buffer,
    sanitizedFilename: cleanName,
    mimeType,
    extension: ext,
  };
}

function verifyMagicBytes(mimeType: string, buffer: Buffer): boolean {
  if (mimeType === 'application/pdf') {
    return buffer.byteLength >= 5 && buffer.subarray(0, 5).toString('utf8') === '%PDF-';
  }
  if (mimeType === 'image/png') {
    return (
      buffer.byteLength >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/jpeg') {
    return buffer.byteLength >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.byteLength >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
    @Inject(SERVICE_DESK_ADAPTER) private readonly serviceDesk: ServiceDeskAdapter,
  ) {}

  private generateTicketNumber(): string {
    const year = new Date().getUTCFullYear();
    const code = randomBytes(3).toString('hex').toUpperCase();
    return `INF-TK-${year}-${code}`;
  }

  private async storeAttachmentIfPresent(
    ticketNumber: string,
    attachment?: SupportAttachmentInputDto,
  ): Promise<string | null> {
    if (!attachment) return null;
    const validated = validateSupportAttachmentBuffer(
      attachment.filename,
      attachment.mimeType,
      attachment.base64,
    );
    const objectKey = `private/support/${ticketNumber}/${randomUUID()}-${validated.sanitizedFilename}`;
    await this.storage.putPrivateObject(objectKey, validated.buffer, validated.mimeType);
    return objectKey;
  }

  async createTicket(dto: CreateSupportTicketDto, actor: AuthenticatedUser) {
    if (
      actor.portalType !== PortalType.CLIENTS &&
      actor.portalType !== PortalType.INSTRUCTORS
    ) {
      throw new AppException({
        code: 'PORTAL_ACCESS_DENIED',
        title: 'Portal Access Denied',
        detail: 'Support tickets are initiated from Client or Instructor portals.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const ticketNumber = this.generateTicketNumber();
    const attachmentStorageKey = await this.storeAttachmentIfPresent(ticketNumber, dto.attachment);

    const [fxboLink, created] = await Promise.all([
      this.prisma.fxboLink.findUnique({
        where: { userId: actor.userId },
        select: { fxboClientId: true },
      }),
      this.prisma.$transaction(async (tx) => {
        const ticket = await tx.supportTicket.create({
          data: {
            ticketNumber,
            portalType: actor.portalType,
            requesterId: actor.userId,
            priority: dto.priority ?? TicketPriority.MEDIUM,
            status: TicketStatus.OPEN,
            category: dto.category.trim().toUpperCase(),
            subject: dto.subject.trim(),
          },
        });

        const firstMessage = await tx.supportMessage.create({
          data: {
            ticketId: ticket.id,
            senderId: actor.userId,
            senderRoleCode: actor.roleCode,
            body: dto.message.trim(),
            attachmentStorageKey,
            isInternalNote: false,
          },
        });

        return { ticket, firstMessage };
      }),
    ]);

    const syncResult = await this.serviceDesk.notifyTicketCreated({
      ticketNumber,
      portalType: actor.portalType,
      category: created.ticket.category,
      priority: created.ticket.priority,
      subject: created.ticket.subject,
      requesterAcademyId: actor.academyId,
      fxboClientId: fxboLink?.fxboClientId ?? null,
    });

    const finalTicket = syncResult.externalServiceDeskRef
      ? await this.prisma.supportTicket.update({
          where: { id: created.ticket.id },
          data: { externalServiceDeskRef: syncResult.externalServiceDeskRef },
        })
      : created.ticket;

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'SUPPORT_TICKET_CREATED',
      entityType: 'support_ticket',
      entityId: finalTicket.id,
      severity: SecuritySeverity.LOW,
      metadata: {
        ticketNumber,
        portalType: actor.portalType,
        category: finalTicket.category,
        priority: finalTicket.priority,
        hasAttachment: Boolean(attachmentStorageKey),
        serviceDeskMode: syncResult.mode,
      },
    });

    return {
      ...finalTicket,
      messages: [created.firstMessage],
    };
  }

  async listMyTickets(query: ListSupportTicketsQueryDto, actor: AuthenticatedUser) {
    const where: Prisma.SupportTicketWhereInput = {
      requesterId: actor.userId,
      portalType: actor.portalType,
    };
    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.category) where.category = query.category.trim().toUpperCase();
    if (query.search) {
      where.OR = [
        { ticketNumber: { contains: query.search, mode: 'insensitive' } },
        { subject: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        include: {
          _count: { select: { messages: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async getTicketById(ticketId: string, actor: AuthenticatedUser) {
    const isAdminPortal = actor.portalType === PortalType.ADMINISTRATION;

    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        requester: {
          select: { id: true, academyId: true, fullName: true, shortName: true },
        },
        assignedAgent: {
          select: { id: true, academyId: true, fullName: true, shortName: true },
        },
        messages: {
          ...(isAdminPortal ? {} : { where: { isInternalNote: false } }),
          orderBy: { createdAt: 'asc' },
          include: {
            sender: {
              select: { id: true, fullName: true, shortName: true, academyId: true },
            },
          },
        },
      },
    });

    if (!ticket) {
      throw new AppException({
        code: 'SUPPORT_TICKET_NOT_FOUND',
        title: 'Ticket Not Found',
        detail: 'The requested support ticket does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (
      !isAdminPortal &&
      (ticket.requesterId !== actor.userId || ticket.portalType !== actor.portalType)
    ) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'You can only view your own support tickets in this portal.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    return ticket;
  }

  async getAttachmentReadUrl(ticketId: string, messageId: string, actor: AuthenticatedUser) {
    const ticket = await this.getTicketById(ticketId, actor);
    const message = ticket.messages.find((item) => item.id === messageId);
    if (!message || !message.attachmentStorageKey) {
      throw new AppException({
        code: 'SUPPORT_ATTACHMENT_NOT_FOUND',
        title: 'Attachment Not Found',
        detail: 'No accessible attachment found on this ticket message.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const signed = await this.storage.getSignedReadUrl(message.attachmentStorageKey, 120, {
      viewerId: actor.userId,
      ticketNumber: ticket.ticketNumber,
    });

    return {
      url: signed.url,
      expiresAt: signed.expiresAt.toISOString(),
    };
  }

  async replyToTicket(ticketId: string, dto: ReplySupportTicketDto, actor: AuthenticatedUser) {
    const isAdminPortal = actor.portalType === PortalType.ADMINISTRATION;
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });

    if (!ticket) {
      throw new AppException({
        code: 'SUPPORT_TICKET_NOT_FOUND',
        title: 'Ticket Not Found',
        detail: 'The requested support ticket does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (
      !isAdminPortal &&
      (ticket.requesterId !== actor.userId || ticket.portalType !== actor.portalType)
    ) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'You can only reply to your own support tickets in this portal.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    if (ticket.status === TicketStatus.CLOSED && !isAdminPortal) {
      throw new AppException({
        code: 'SUPPORT_TICKET_CLOSED',
        title: 'Ticket Closed',
        detail: 'This support ticket is closed. Please open a new ticket.',
        status: HttpStatus.CONFLICT,
      });
    }

    const isInternalNote = isAdminPortal ? Boolean(dto.isInternalNote) : false;
    const attachmentStorageKey = await this.storeAttachmentIfPresent(
      ticket.ticketNumber,
      dto.attachment,
    );

    const nextStatus = isInternalNote
      ? ticket.status
      : isAdminPortal
        ? TicketStatus.WAITING_USER
        : TicketStatus.IN_PROGRESS;

    const message = await this.prisma.$transaction(async (tx) => {
      const createdMessage = await tx.supportMessage.create({
        data: {
          ticketId: ticket.id,
          senderId: actor.userId,
          senderRoleCode: actor.roleCode,
          body: dto.body.trim(),
          attachmentStorageKey,
          isInternalNote,
        },
        include: {
          sender: { select: { id: true, fullName: true, shortName: true } },
        },
      });

      await tx.supportTicket.update({
        where: { id: ticket.id },
        data: {
          status: nextStatus,
          ...(isAdminPortal && !ticket.assignedAgentId ? { assignedAgentId: actor.userId } : {}),
        },
      });

      if (isAdminPortal && !isInternalNote) {
        await tx.notification.create({
          data: {
            userId: ticket.requesterId,
            type: NotificationType.SUPPORT_TICKET,
            titleAr: `رد جديد على التذكرة ${ticket.ticketNumber}`,
            titleEn: `New reply on ticket ${ticket.ticketNumber}`,
            bodyAr: `قام فريق الدعم بالرد على تذكرتك: ${ticket.subject}`,
            bodyEn: `Support replied to your ticket: ${ticket.subject}`,
            actionPath: `/support/${ticket.id}`,
          },
        });
      }

      return createdMessage;
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: isInternalNote ? 'SUPPORT_INTERNAL_NOTE_ADDED' : 'SUPPORT_MESSAGE_SENT',
      entityType: 'support_ticket',
      entityId: ticket.id,
      severity: SecuritySeverity.LOW,
      metadata: {
        ticketNumber: ticket.ticketNumber,
        isInternalNote,
        hasAttachment: Boolean(attachmentStorageKey),
      },
    });

    return message;
  }

  async listAdminTickets(query: ListSupportTicketsQueryDto) {
    const where: Prisma.SupportTicketWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.portalType) where.portalType = query.portalType;
    if (query.category) where.category = query.category.trim().toUpperCase();
    if (query.search) {
      where.OR = [
        { ticketNumber: { contains: query.search, mode: 'insensitive' } },
        { subject: { contains: query.search, mode: 'insensitive' } },
        { requester: { academyId: { contains: query.search, mode: 'insensitive' } } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.supportTicket.findMany({
        where,
        include: {
          requester: {
            select: { id: true, academyId: true, fullName: true, shortName: true },
          },
          assignedAgent: {
            select: { id: true, academyId: true, fullName: true, shortName: true },
          },
          _count: { select: { messages: true } },
        },
        orderBy: [{ priority: 'desc' }, { updatedAt: 'desc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async adminUpdateTicket(
    ticketId: string,
    dto: AdminUpdateTicketDto,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!existing) {
      throw new AppException({
        code: 'SUPPORT_TICKET_NOT_FOUND',
        title: 'Ticket Not Found',
        detail: 'The requested support ticket does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const nextStatus = dto.status ?? existing.status;
    const isResolved =
      nextStatus === TicketStatus.RESOLVED || nextStatus === TicketStatus.CLOSED;

    const updated = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.assignedAgentId !== undefined ? { assignedAgentId: dto.assignedAgentId } : {}),
        ...(isResolved && !existing.resolvedAt ? { resolvedAt: new Date() } : {}),
      },
      include: {
        requester: { select: { id: true, academyId: true, fullName: true } },
        assignedAgent: { select: { id: true, academyId: true, fullName: true } },
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'SUPPORT_TICKET_UPDATED',
      entityType: 'support_ticket',
      entityId: ticketId,
      severity: SecuritySeverity.MEDIUM,
      metadata: {
        ticketNumber: updated.ticketNumber,
        status: updated.status,
        priority: updated.priority,
        assignedAgentId: updated.assignedAgentId,
      },
    });

    return updated;
  }
}
