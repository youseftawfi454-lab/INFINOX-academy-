import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import { RateLimit } from '../../common/throttler/redis-throttler.guard';
import {
  AllowedPortals,
  CurrentUser,
  RequirePermissions,
  Roles,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  AdminKycEligibilityDto,
  AdminListKycQueryDto,
  AdminReviewKycDto,
  AdminToggleKycLockDto,
} from './dto/kyc.dto';
import { KycService } from './kyc.service';

@ApiTags('KYC & Compliance')
@ApiBearerAuth()
@Controller('kyc')
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @Get('me')
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'Get authenticated client KYC status (zero raw document exposure)' })
  getMyKyc(@CurrentUser() actor: AuthenticatedUser) {
    return this.kycService.getMyKycStatus(actor);
  }

  @Post('me/sync')
  @HttpCode(HttpStatus.OK)
  @AllowedPortals(PortalType.CLIENTS)
  @RateLimit({ limit: 8, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Synchronize KYC status from FXBackOffice REST API' })
  syncMyKyc(@CurrentUser() actor: AuthenticatedUser) {
    return this.kycService.syncKycByUserId(actor.userId, actor, 'client_self_sync');
  }

  @Get('admin')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('kyc:read')
  @ApiOperation({ summary: 'List client KYC verification records (Admin Portal)' })
  listAdmin(@Query() query: AdminListKycQueryDto) {
    return this.kycService.listAdminKyc(query);
  }

  @Get('admin/:userId')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('kyc:read')
  @ApiOperation({ summary: 'Inspect client KYC status record (Admin Portal)' })
  getAdminRecord(@Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string) {
    return this.kycService.getAdminKycByUserId(userId);
  }

  @Patch('admin/:userId/lock')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('kyc:write')
  @ApiOperation({ summary: 'Toggle manualEditLocked safeguard on a client KYC record' })
  toggleLock(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: AdminToggleKycLockDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.kycService.adminSetManualLock(userId, dto, actor);
  }

  @Patch('admin/:userId')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('kyc:write')
  @ApiOperation({ summary: 'Review and update KYC status manually (requires unlocked record)' })
  reviewKyc(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: AdminReviewKycDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.kycService.adminReviewKyc(userId, dto, actor);
  }

  @Patch('admin/:userId/eligibility')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('kyc:write')
  @ApiOperation({ summary: 'Toggle requireVerifiedForAdvanced eligibility gate for a client' })
  updateEligibility(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: AdminKycEligibilityDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.kycService.adminUpdateEligibilityRule(userId, dto, actor);
  }

  @Post('admin/:userId/sync')
  @HttpCode(HttpStatus.OK)
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('kyc:write')
  @ApiOperation({ summary: 'Force immediate FXBackOffice REST API KYC sync for a client' })
  adminSync(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.kycService.syncKycByUserId(userId, actor, 'admin_forced_kyc_sync');
  }
}
