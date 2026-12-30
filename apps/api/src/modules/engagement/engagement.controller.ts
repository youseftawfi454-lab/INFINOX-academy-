import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import {
  AllowedPortals,
  CurrentUser,
  RequirePermissions,
  Roles,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  AdminAdjustLoyaltyDto,
  CreateAnnouncementDto,
  CreateDirectNotificationDto,
  ListAnnouncementsQueryDto,
  ListLoyaltyLedgerQueryDto,
  ListNotificationsQueryDto,
  UpdateAnnouncementDto,
  UpdateLoyaltySettingDto,
} from './dto/engagement.dto';
import { EngagementService } from './engagement.service';

@ApiTags('Engagement, Announcements & Loyalty')
@ApiBearerAuth()
@Controller('engagement')
export class EngagementController {
  constructor(private readonly engagementService: EngagementService) {}

  @Get('announcements')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @ApiOperation({ summary: 'List active announcements scoped to caller portal and account tier' })
  listPortalAnnouncements(@CurrentUser() user: AuthenticatedUser) {
    return this.engagementService.listPortalAnnouncements(user);
  }

  @Get('admin/announcements')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('engagement:manage')
  @ApiOperation({ summary: 'List all announcements for administration portal' })
  listAdminAnnouncements(@Query() query: ListAnnouncementsQueryDto) {
    return this.engagementService.listAdminAnnouncements(query);
  }

  @Post('admin/announcements')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('engagement:manage')
  @ApiOperation({ summary: 'Create a portal/tier targeted announcement' })
  createAnnouncement(
    @Body() dto: CreateAnnouncementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.createAnnouncement(dto, user);
  }

  @Patch('admin/announcements/:id')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('engagement:manage')
  @ApiOperation({ summary: 'Update a portal/tier targeted announcement' })
  updateAnnouncement(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateAnnouncementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.updateAnnouncement(id, dto, user);
  }

  @Delete('admin/announcements/:id')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('engagement:manage')
  @ApiOperation({ summary: 'Delete an announcement' })
  deleteAnnouncement(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.deleteAnnouncement(id, user);
  }

  @Get('loyalty/me')
  @AllowedPortals(PortalType.CLIENTS)
  @Roles('STUDENT')
  @ApiOperation({ summary: 'Get client loyalty balance, badges, settings, and ledger' })
  getMyLoyalty(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListLoyaltyLedgerQueryDto,
  ) {
    return this.engagementService.getMyLoyaltyOverview(user, query);
  }

  @Get('admin/loyalty/settings')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('engagement:manage')
  @ApiOperation({ summary: 'Read global loyalty and contest settings' })
  getLoyaltySettings() {
    return this.engagementService.getLoyaltySettings();
  }

  @Put('admin/loyalty/settings')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('engagement:manage')
  @ApiOperation({ summary: 'Update global loyalty points and contest toggle' })
  updateLoyaltySettings(
    @Body() dto: UpdateLoyaltySettingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.updateLoyaltySettings(dto, user);
  }

  @Post('admin/loyalty/adjust')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('engagement:manage')
  @ApiOperation({ summary: 'Manually adjust a client loyalty balance or award a badge' })
  adminAdjustLoyalty(
    @Body() dto: AdminAdjustLoyaltyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.adminAdjustLoyalty(dto, user);
  }

  @Get('notifications/me')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @ApiOperation({ summary: 'List caller notifications and action requests inbox' })
  listMyNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListNotificationsQueryDto,
  ) {
    return this.engagementService.listMyNotifications(user, query);
  }

  @Patch('notifications/:id/read')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @ApiOperation({ summary: 'Mark a single notification as read (ownership enforced)' })
  markNotificationRead(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.markNotificationRead(id, user);
  }

  @Post('notifications/read-all')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @ApiOperation({ summary: 'Mark all notifications for the caller as read' })
  markAllNotificationsRead(@CurrentUser() user: AuthenticatedUser) {
    return this.engagementService.markAllNotificationsRead(user);
  }

  @Post('admin/notifications')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('engagement:manage')
  @ApiOperation({ summary: 'Send a direct notification or action request to a user' })
  sendDirectNotification(
    @Body() dto: CreateDirectNotificationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.sendDirectNotification(dto, user);
  }

  @Get('admin/notifications/user/:userId')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('students:read')
  @ApiOperation({ summary: 'List notifications and action requests sent to a specific user' })
  listUserNotificationsForAdmin(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.listUserNotificationsForAdmin(userId, user);
  }
}

