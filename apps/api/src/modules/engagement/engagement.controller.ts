import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import { ParseSafeUuidPipe } from '../../common/pipes/parse-safe-uuid.pipe';
import { RateLimit } from '../../common/throttler/redis-throttler.guard';
import {
  AllowedPortals,
  CurrentUser,
  RequirePermissions,
  Roles,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  AdminAdjustLoyaltyDto,
  BroadcastAudienceDto,
  BroadcastNotificationDto,
  CreateAnnouncementDto,
  CreateDirectNotificationDto,
  ListAnnouncementsQueryDto,
  ListBroadcastHistoryQueryDto,
  ListLoyaltyLedgerQueryDto,
  ListNotificationsQueryDto,
  PushSubscribeDto,
  PushUnsubscribeDto,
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
    @Param('id', new ParseSafeUuidPipe()) id: string,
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
    @Param('id', new ParseSafeUuidPipe()) id: string,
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
    @Param('id', new ParseSafeUuidPipe()) id: string,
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
    @Param('userId', new ParseSafeUuidPipe()) userId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.listUserNotificationsForAdmin(userId, user);
  }

  @Get('push/public-key')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @ApiOperation({ summary: 'Fetch public VAPID key (never exposes private key)' })
  getPushPublicKey() {
    return this.engagementService.getPushPublicKey();
  }

  @Get('push/status')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @ApiOperation({ summary: 'Get Web Push configuration status and caller active devices count' })
  getMyPushStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.engagementService.getMyPushStatus(user);
  }

  @Post('push/subscribe')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @RateLimit({ limit: 15, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Register or refresh a validated Web Push subscription for caller' })
  subscribePush(
    @Body() dto: PushSubscribeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const userAgent =
      typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
    return this.engagementService.subscribePush(dto, user, userAgent);
  }

  @Post('push/unsubscribe')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @RateLimit({ limit: 20, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Remove a Web Push subscription owned by caller' })
  unsubscribePush(
    @Body() dto: PushUnsubscribeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.unsubscribePush(dto.endpoint, user);
  }

  @Post('admin/notifications/preview-count')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('engagement:manage')
  @RateLimit({ limit: 30, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Preview exact recipient count and push devices for an audience' })
  previewBroadcastCount(
    @Body() dto: BroadcastAudienceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.previewBroadcastCount(dto, user);
  }

  @Post('admin/notifications/broadcast')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('engagement:manage')
  @RateLimit({ limit: 6, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Broadcast a one-way notification or action request + optional Web Push' })
  broadcastNotification(
    @Body() dto: BroadcastNotificationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.engagementService.broadcastNotification(dto, user);
  }

  @Get('admin/notifications/history')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('engagement:manage')
  @ApiOperation({ summary: 'Read immutable audit history of sent admin broadcasts and alerts' })
  listBroadcastHistory(@Query() query: ListBroadcastHistoryQueryDto) {
    return this.engagementService.listBroadcastHistory(query);
  }

  @Get('admin/notifications/push-stats')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('engagement:manage')
  @ApiOperation({ summary: 'Read server Web Push readiness and total active device subscriptions' })
  getAdminPushStats() {
    return this.engagementService.getAdminPushStats();
  }
}

