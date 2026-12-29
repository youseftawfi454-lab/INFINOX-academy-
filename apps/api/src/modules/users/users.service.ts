import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, SecuritySeverity, ThemeMode, UserStatus } from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { CryptoService } from '../../common/crypto/crypto.service';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import type {
  AdminAssignRoleDto,
  AdminListUsersQueryDto,
  AdminUpdateUserStatusDto,
  ChangePasswordDto,
  UpdateProfileDto,
} from './dto/users.dto';

const SORT_FIELD_ALLOWLIST: Record<string, keyof Prisma.UserOrderByWithRelationInput> = {
  createdAt: 'createdAt',
  fullName: 'fullName',
  email: 'email',
  status: 'status',
  lastLoginAt: 'lastLoginAt',
};

const SAFE_USER_SELECT = {
  id: true,
  academyId: true,
  email: true,
  fullName: true,
  shortName: true,
  preferredLocale: true,
  preferredTheme: true,
  status: true,
  certificateDisplayMode: true,
  emailVerifiedAt: true,
  mfaEnabled: true,
  lastLoginAt: true,
  suspendedAt: true,
  suspendReason: true,
  createdAt: true,
  updatedAt: true,
  role: {
    select: { id: true, code: true, nameAr: true, nameEn: true, requireMfa: true, recommendMfa: true },
  },
  accountTier: {
    select: { id: true, code: true, nameAr: true, nameEn: true, rank: true },
  },
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly auditLog: AuditLogService,
  ) {}

  private buildShortName(fullName: string): string {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length <= 1) return parts[0] ?? fullName;
    return `${parts[0]} ${parts[parts.length - 1][0]}.`;
  }

  async getMyProfile(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });
  }

  async updateMyProfile(userId: string, dto: UpdateProfileDto) {
    const data: Prisma.UserUpdateInput = {};
    if (dto.fullName !== undefined) {
      data.fullName = dto.fullName;
      data.shortName = this.buildShortName(dto.fullName);
    }
    if (dto.preferredLocale !== undefined) {
      data.preferredLocale = dto.preferredLocale;
    }
    if (dto.certificateDisplayMode !== undefined) {
      data.certificateDisplayMode = dto.certificateDisplayMode;
    }
    if (dto.preferredTheme !== undefined) {
      data.preferredTheme = dto.preferredTheme;
    }

    return this.prisma.user.update({
      where: { id: userId },
      data,
      select: SAFE_USER_SELECT,
    });
  }

  async updateMyTheme(userId: string, preferredTheme: ThemeMode) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { preferredTheme },
      select: { id: true, preferredTheme: true },
    });
  }

  async updateProfileById(targetUserId: string, dto: UpdateProfileDto, actor: AuthenticatedUser) {
    // Explicit ownership defense-in-depth inside service layer as well as guard layer.
    const isAdmin = actor.roleCode === 'SUPER_ADMIN' || actor.roleCode === 'ACADEMY_MANAGER';
    if (!isAdmin && targetUserId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'You cannot modify another user profile.',
        status: HttpStatus.FORBIDDEN,
      });
    }
    return this.updateMyProfile(targetUserId, dto);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const valid = await this.crypto.verifyPassword(user.passwordHash, dto.currentPassword);
    if (!valid) {
      throw new AppException({
        code: 'AUTH_INVALID_CREDENTIALS',
        title: 'Invalid Password',
        detail: 'Current password is incorrect.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const newHash = await this.crypto.hashPassword(dto.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: newHash },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'PASSWORD_CHANGED' },
      }),
    ]);

    await this.auditLog.record({
      actorId: userId,
      action: 'USER_PASSWORD_CHANGED',
      entityType: 'user',
      entityId: userId,
      severity: SecuritySeverity.MEDIUM,
    });

    return { changed: true };
  }

  async listUsers(query: AdminListUsersQueryDto) {
    const where: Prisma.UserWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.roleCode) where.role = { code: query.roleCode };
    if (query.search) {
      where.OR = [
        { fullName: { contains: query.search, mode: 'insensitive' } },
        { email: { contains: query.search, mode: 'insensitive' } },
        { academyId: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const sortField = SORT_FIELD_ALLOWLIST[query.sortBy ?? 'createdAt'] ?? 'createdAt';
    const orderBy: Prisma.UserOrderByWithRelationInput = { [sortField]: query.sortOrder };
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: SAFE_USER_SELECT,
        orderBy,
        skip,
        take: query.limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }

  async getUserById(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });
    if (!user) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'The requested user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    return user;
  }

  async updateUserStatus(targetId: string, dto: AdminUpdateUserStatusDto, actor: AuthenticatedUser) {
    if (targetId === actor.userId && dto.status === UserStatus.SUSPENDED) {
      throw new AppException({
        code: 'CANNOT_SUSPEND_SELF',
        title: 'Invalid Operation',
        detail: 'You cannot suspend your own account.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      include: { role: true },
    });
    if (!target) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'Target user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    // Lockout protection: cannot suspend the last active SUPER_ADMIN or allow manager to suspend SUPER_ADMIN.
    if (target.role.code === 'SUPER_ADMIN') {
      if (actor.roleCode !== 'SUPER_ADMIN') {
        throw new AppException({
          code: 'RBAC_FORBIDDEN',
          title: 'Forbidden',
          detail: 'Only a SUPER_ADMIN can change the status of a SUPER_ADMIN.',
          status: HttpStatus.FORBIDDEN,
        });
      }
      if (dto.status === UserStatus.SUSPENDED) {
        const activeAdmins = await this.prisma.user.count({
          where: { role: { code: 'SUPER_ADMIN' }, status: UserStatus.ACTIVE },
        });
        if (activeAdmins <= 1) {
          throw new AppException({
            code: 'LAST_SUPER_ADMIN_LOCKOUT',
            title: 'Protected Account',
            detail: 'Cannot suspend the last active SUPER_ADMIN account.',
            status: HttpStatus.CONFLICT,
          });
        }
      }
    }

    const isSuspending = dto.status === UserStatus.SUSPENDED;
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id: targetId },
        data: {
          status: dto.status,
          suspendedAt: isSuspending ? new Date() : null,
          suspendReason: isSuspending ? dto.reason : null,
        },
        select: SAFE_USER_SELECT,
      });

      if (isSuspending || dto.status === UserStatus.LOCKED) {
        await tx.refreshToken.updateMany({
          where: { userId: targetId, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: 'ADMIN_SUSPENDED' },
        });
      }

      return row;
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: isSuspending ? 'ADMIN_USER_SUSPENDED' : 'ADMIN_USER_STATUS_UPDATED',
      entityType: 'user',
      entityId: targetId,
      severity: isSuspending ? SecuritySeverity.CRITICAL : SecuritySeverity.HIGH,
      reason: dto.reason,
      metadata: { previousStatus: target.status, nextStatus: dto.status },
    });

    return updated;
  }

  async assignRole(targetId: string, dto: AdminAssignRoleDto, actor: AuthenticatedUser) {
    const role = await this.prisma.role.findUnique({ where: { id: dto.roleId } });
    if (!role) {
      throw new AppException({
        code: 'ROLE_NOT_FOUND',
        title: 'Role Not Found',
        detail: 'The specified role does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      include: { role: true },
    });
    if (!target) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'Target user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (
      (target.role.code === 'SUPER_ADMIN' || role.code === 'SUPER_ADMIN') &&
      actor.roleCode !== 'SUPER_ADMIN'
    ) {
      throw new AppException({
        code: 'RBAC_FORBIDDEN',
        title: 'Forbidden',
        detail: 'Only a SUPER_ADMIN can assign or modify a SUPER_ADMIN role.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (
        target.role.code === 'SUPER_ADMIN' &&
        role.code !== 'SUPER_ADMIN' &&
        target.status === UserStatus.ACTIVE
      ) {
        const activeAdmins = await tx.user.count({
          where: { role: { code: 'SUPER_ADMIN' }, status: UserStatus.ACTIVE },
        });
        if (activeAdmins <= 1) {
          throw new AppException({
            code: 'LAST_SUPER_ADMIN_LOCKOUT',
            title: 'Protected Account',
            detail: 'Cannot demote the last active SUPER_ADMIN account.',
            status: HttpStatus.CONFLICT,
          });
        }
      }

      const row = await tx.user.update({
        where: { id: targetId },
        data: { roleId: role.id },
        select: SAFE_USER_SELECT,
      });
      await tx.refreshToken.updateMany({
        where: { userId: targetId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'ROLE_CHANGED' },
      });
      return row;
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'ADMIN_USER_ROLE_CHANGED',
      entityType: 'user',
      entityId: targetId,
      severity: SecuritySeverity.CRITICAL,
      reason: dto.reason,
      metadata: { previousRole: target.role.code, nextRole: role.code },
    });

    return updated;
  }

  async forceLogout(targetId: string, actor: AuthenticatedUser, reason: string) {
    const target = await this.prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
    if (!target) {
      throw new AppException({
        code: 'USER_NOT_FOUND',
        title: 'User Not Found',
        detail: 'Target user does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const result = await this.prisma.refreshToken.updateMany({
      where: { userId: targetId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'ADMIN_FORCE_LOGOUT' },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'ADMIN_FORCE_LOGOUT',
      entityType: 'user',
      entityId: targetId,
      severity: SecuritySeverity.HIGH,
      reason,
      metadata: { revokedSessions: result.count },
    });

    return { revokedSessions: result.count };
  }
}
