import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import type { Response } from 'express';
import { THEME_COOKIE_NAME } from '../auth/constants/portal.constants';
import {
  AllowedPortals,
  CurrentUser,
  OwnerParam,
  RequirePermissions,
  Roles,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  AdminAssignRoleDto,
  AdminListUsersQueryDto,
  AdminUpdateUserProfileDto,
  AdminUpdateUserStatusDto,
  AdminUpdateUserTierDto,
  ChangePasswordDto,
  ForceLogoutDto,
  UpdateProfileDto,
  UpdateThemeDto,
} from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS, PortalType.CLIENTS)
  @ApiOperation({ summary: 'Get own profile including theme & certificate display preferences' })
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getMyProfile(user.userId);
  }

  @Patch('me')
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS, PortalType.CLIENTS)
  @ApiOperation({ summary: 'Update own profile and preferences' })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const updated = await this.usersService.updateMyProfile(user.userId, dto);
    if (dto.preferredTheme) {
      res.cookie(THEME_COOKIE_NAME, dto.preferredTheme, {
        httpOnly: false,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 365 * 24 * 60 * 60 * 1000,
      });
    }
    return updated;
  }

  @Patch('me/theme')
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS, PortalType.CLIENTS)
  @ApiOperation({ summary: 'Update preferred theme (DARK/LIGHT) in DB and sync infx_theme cookie' })
  async updateMyTheme(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateThemeDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const updated = await this.usersService.updateMyTheme(user.userId, dto.preferredTheme);
    res.cookie(THEME_COOKIE_NAME, updated.preferredTheme, {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 365 * 24 * 60 * 60 * 1000,
    });
    return updated;
  }

  @Patch(':id/profile')
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS, PortalType.CLIENTS)
  @OwnerParam('id', ['SUPER_ADMIN', 'ACADEMY_MANAGER'])
  @ApiOperation({ summary: 'Update user profile (Anti-IDOR enforced: self or admin only)' })
  updateProfileById(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.updateProfileById(id, dto, user);
  }

  @Post('me/change-password')
  @HttpCode(HttpStatus.OK)
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS, PortalType.CLIENTS)
  @ApiOperation({ summary: 'Change own password and revoke other active sessions' })
  changePassword(@CurrentUser() user: AuthenticatedUser, @Body() dto: ChangePasswordDto) {
    return this.usersService.changePassword(user.userId, dto, user.sessionId);
  }

  @Get()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @ApiOperation({ summary: 'Admin paginated users directory with search and filters' })
  list(@Query() query: AdminListUsersQueryDto) {
    return this.usersService.listUsers(query);
  }

  @Get(':id/overview')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('students:read')
  @ApiOperation({ summary: 'Unified 360-degree sanitized profile view tailored to account type' })
  getOverview(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.getUserOverview(id, user);
  }

  @Get(':id')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @ApiOperation({ summary: 'Admin view single user details' })
  getById(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.usersService.getUserById(id);
  }

  @Patch(':id')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('users:suspend')
  @ApiOperation({ summary: 'Admin edit explicitly whitelisted basic user or instructor profile fields' })
  updateProfileByAdmin(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AdminUpdateUserProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.updateUserProfileByAdmin(id, dto, user);
  }

  @Patch(':id/tier')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('students:override_tier')
  @ApiOperation({ summary: 'Upgrade or downgrade user account tier with mandatory audit reason' })
  updateTier(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AdminUpdateUserTierDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.updateUserTier(id, dto, user);
  }

  @Delete(':id/sessions/:sessionId')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('users:suspend')
  @ApiOperation({ summary: 'Revoke a single active refresh session family for a user' })
  revokeSession(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('sessionId', new ParseUUIDPipe({ version: '4' })) sessionId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.revokeUserSession(id, sessionId, user);
  }

  @Patch(':id/status')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('users:suspend')
  @ApiOperation({ summary: 'Activate, suspend, or lock a user account with mandatory reason' })
  updateStatus(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AdminUpdateUserStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.updateUserStatus(id, dto, user);
  }

  @Patch(':id/role')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN')
  @RequirePermissions('users:manage_staff', 'rbac:write')
  @ApiOperation({ summary: 'Assign a system role (SUPER_ADMIN only)' })
  assignRole(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AdminAssignRoleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.assignRole(id, dto, user);
  }

  @Post(':id/force-logout')
  @HttpCode(HttpStatus.OK)
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('users:suspend')
  @ApiOperation({ summary: 'Revoke all refresh tokens for a user immediately' })
  forceLogout(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ForceLogoutDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.usersService.forceLogout(id, user, dto.reason);
  }
}
