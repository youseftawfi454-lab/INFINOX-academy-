import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RateLimit } from '../../common/throttler/redis-throttler.guard';
import { CurrentUser, RequirePermissions, Roles } from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  CreatePlaybackSessionDto,
  RegisterVideoAssetDto,
  ReportVideoIncidentDto,
  UpsertWatermarkProfileDto,
  VideoHeartbeatDto,
} from './dto/video-protection.dto';
import { NoRawVideoResponseInterceptor } from './interceptors/no-raw-video.interceptor';
import { VideoProtectionService } from './video-protection.service';

@ApiTags('Video Protection & Anti-Download')
@ApiBearerAuth()
@UseInterceptors(NoRawVideoResponseInterceptor)
@Controller()
export class VideoProtectionController {
  constructor(private readonly videoService: VideoProtectionService) {}

  @Post('lessons/:lessonId/playback-session')
  @RateLimit({ limit: 15, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Issue short-TTL encrypted HLS/DASH session + dynamic watermark' })
  createPlaybackSession(
    @Param('lessonId', new ParseUUIDPipe({ version: '4' })) lessonId: string,
    @Body() dto: CreatePlaybackSessionDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.videoService.createPlaybackSession(lessonId, dto, user, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @Post('video-sessions/:sessionId/heartbeat')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 12, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Validate IP/UA/Device binding and renew playback TTL' })
  heartbeat(
    @Param('sessionId', new ParseUUIDPipe({ version: '4' })) sessionId: string,
    @Body() dto: VideoHeartbeatDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.videoService.heartbeat(sessionId, dto, user, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @Delete('video-sessions/:sessionId')
  @ApiOperation({ summary: 'Revoke/kick an active playback session or device' })
  revokeSession(
    @Param('sessionId', new ParseUUIDPipe({ version: '4' })) sessionId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.videoService.revokeSession(sessionId, user);
  }

  @Get('video-sessions/active')
  @ApiOperation({ summary: 'List active video playback devices/sessions for current user' })
  listActiveSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.videoService.listActiveSessions(user);
  }

  @Post('video-security/incidents')
  @RateLimit({ limit: 20, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Report client-side capture or watermark tamper incident' })
  reportIncident(
    @Body() dto: ReportVideoIncidentDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.videoService.reportIncident(dto, user, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @Post('video-assets')
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Register encrypted VideoAsset provider ID (ZERO MP4 URLs allowed)' })
  registerAsset(
    @Body() dto: RegisterVideoAssetDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.videoService.registerVideoAsset(dto, user);
  }

  @Get('video-assets')
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'List registered encrypted video assets' })
  listAssets() {
    return this.videoService.listVideoAssets();
  }

  @Get('watermark-profiles')
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @ApiOperation({ summary: 'List dynamic watermark profiles' })
  listWatermarkProfiles() {
    return this.videoService.listWatermarkProfiles();
  }

  @Post('watermark-profiles')
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @ApiOperation({ summary: 'Create dynamic watermark profile' })
  createWatermarkProfile(
    @Body() dto: UpsertWatermarkProfileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.videoService.createWatermarkProfile(dto, user);
  }

  @Get('video-security/incidents')
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('video_security:review')
  @ApiOperation({ summary: 'List video security incidents for admin review' })
  listIncidents() {
    return this.videoService.listIncidents();
  }
}
