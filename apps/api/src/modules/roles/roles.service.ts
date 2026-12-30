import { HttpStatus, Injectable } from '@nestjs/common';
import { SecuritySeverity } from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import type { UpdateRolePermissionsDto } from './dto/roles.dto';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async listRoles() {
    const roles = await this.prisma.role.findMany({
      include: {
        rolePermissions: {
          include: { permission: true },
        },
        _count: { select: { users: true } },
      },
      orderBy: { code: 'asc' },
    });

    return roles.map((role) => ({
      id: role.id,
      code: role.code,
      nameAr: role.nameAr,
      nameEn: role.nameEn,
      descriptionAr: role.descriptionAr,
      descriptionEn: role.descriptionEn,
      requireMfa: role.requireMfa,
      recommendMfa: role.recommendMfa,
      isSystem: role.isSystem,
      usersCount: role._count.users,
      permissions: role.rolePermissions.map((rp) => rp.permission.code).sort(),
    }));
  }

  async listPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ resource: 'asc' }, { action: 'asc' }],
    });
  }

  async updateRolePermissions(
    roleId: string,
    dto: UpdateRolePermissionsDto,
    actor: AuthenticatedUser,
  ) {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      include: { rolePermissions: { include: { permission: true } } },
    });

    if (!role) {
      throw new AppException({
        code: 'ROLE_NOT_FOUND',
        title: 'Role Not Found',
        detail: 'The requested role does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const uniqueCodes = Array.from(new Set(dto.permissionCodes));

    // Lockout protection: SUPER_ADMIN must retain core RBAC privileges and mandatory MFA.
    if (role.code === 'SUPER_ADMIN') {
      if (dto.requireMfa === false) {
        throw new AppException({
          code: 'SUPER_ADMIN_MFA_LOCKED',
          title: 'Protected Policy',
          detail: 'Mandatory MFA cannot be disabled for SUPER_ADMIN.',
          status: HttpStatus.CONFLICT,
        });
      }
      if (!uniqueCodes.includes('rbac:write')) {
        throw new AppException({
          code: 'SUPER_ADMIN_RBAC_LOCKED',
          title: 'Protected Policy',
          detail: 'SUPER_ADMIN must retain rbac:write permission to prevent system lockout.',
          status: HttpStatus.CONFLICT,
        });
      }
    }

    const permissions = await this.prisma.permission.findMany({
      where: { code: { in: uniqueCodes } },
    });

    if (permissions.length !== uniqueCodes.length) {
      const foundCodes = new Set(permissions.map((p) => p.code));
      const missing = uniqueCodes.filter((c) => !foundCodes.has(c));
      throw new AppException({
        code: 'PERMISSION_NOT_FOUND',
        title: 'Invalid Permissions',
        detail: `Unknown permission code(s): ${missing.join(', ')}`,
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const previousPermissions = role.rolePermissions.map((rp) => rp.permission.code).sort();

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: permissions.map((perm) => ({
            roleId: role.id,
            permissionId: perm.id,
          })),
        });
      }
      if (dto.requireMfa !== undefined || dto.recommendMfa !== undefined) {
        await tx.role.update({
          where: { id: role.id },
          data: {
            ...(dto.requireMfa !== undefined ? { requireMfa: dto.requireMfa } : {}),
            ...(dto.recommendMfa !== undefined ? { recommendMfa: dto.recommendMfa } : {}),
          },
        });
      }
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'RBAC_ROLE_PERMISSIONS_UPDATED',
      entityType: 'role',
      entityId: role.id,
      severity: SecuritySeverity.CRITICAL,
      reason: dto.reason,
      metadata: {
        roleCode: role.code,
        previousPermissions,
        nextPermissions: [...uniqueCodes].sort(),
      },
    });

    return this.listRoles();
  }
}
