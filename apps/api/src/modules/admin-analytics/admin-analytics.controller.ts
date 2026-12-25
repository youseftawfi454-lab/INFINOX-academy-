import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import { AllowedPortals, RequirePermissions, Roles } from '../auth/decorators/auth.decorators';
import { AdminAnalyticsService } from './admin-analytics.service';

@ApiTags('Admin Analytics')
@ApiBearerAuth()
@AllowedPortals(PortalType.ADMINISTRATION)
@Controller('admin/analytics')
export class AdminAnalyticsController {
  constructor(private readonly analyticsService: AdminAnalyticsService) {}

  @Get('overview')
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('analytics:read_all')
  @ApiOperation({ summary: 'Executive KPI overview for INFINOX Trading Academy' })
  overview() {
    return this.analyticsService.getOverview();
  }
}
