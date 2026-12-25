import { Body, Controller, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions, Roles } from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { UpdateRolePermissionsDto } from './dto/roles.dto';
import { RolesService } from './roles.service';

@ApiTags('Roles & Permissions (RBAC)')
@ApiBearerAuth()
@Controller('admin/rbac')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get('roles')
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @ApiOperation({ summary: 'List all system roles with assigned permissions' })
  listRoles() {
    return this.rolesService.listRoles();
  }

  @Get('permissions')
  @Roles('SUPER_ADMIN')
  @RequirePermissions('rbac:write')
  @ApiOperation({ summary: 'List all registered system permissions' })
  listPermissions() {
    return this.rolesService.listPermissions();
  }

  @Put('roles/:id/permissions')
  @Roles('SUPER_ADMIN')
  @RequirePermissions('rbac:write')
  @ApiOperation({ summary: 'Update role permissions and MFA policy (SUPER_ADMIN only)' })
  updateRolePermissions(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.rolesService.updateRolePermissions(id, dto, user);
  }
}
