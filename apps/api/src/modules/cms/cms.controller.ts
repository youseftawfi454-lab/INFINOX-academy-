import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import {
  AllowedPortals,
  CurrentUser,
  Public,
  RequirePermissions,
  Roles,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { CmsService } from './cms.service';
import { UpsertCmsSectionDto, UpsertRegulatoryLicenseDto } from './dto/cms.dto';

@ApiTags('CMS & Regulatory Licenses')
@Controller('cms')
export class CmsController {
  constructor(private readonly cmsService: CmsService) {}

  @Public()
  @Get('sections')
  @ApiOperation({ summary: 'Public AR/EN CMS sections for landing page' })
  listSections() {
    return this.cmsService.listPublicSections();
  }

  @Get('admin/sections')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('cms:write')
  @ApiOperation({ summary: 'Admin list all CMS sections including drafts' })
  listAdminSections() {
    return this.cmsService.listAdminSections();
  }

  @Public()
  @Get('sections/:key')
  @ApiOperation({ summary: 'Public single CMS section by key' })
  getSection(@Param('key') key: string) {
    return this.cmsService.getPublicSection(key);
  }

  @Put('sections/:key')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('cms:write')
  @ApiOperation({ summary: 'Create/update CMS section with version tracking' })
  upsertSection(
    @Param('key') key: string,
    @Body() dto: UpsertCmsSectionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cmsService.upsertSection(key, dto, user);
  }

  @Public()
  @Get('regulatory-licenses')
  @ApiOperation({ summary: 'Public list of active regulatory licenses (LTR license numbers)' })
  listLicenses() {
    return this.cmsService.listPublicLicenses();
  }

  @Get('admin/regulatory-licenses')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('cms:publish')
  @ApiOperation({ summary: 'Admin list all regulatory licenses including inactive' })
  listAdminLicenses() {
    return this.cmsService.listAdminLicenses();
  }

  @Put('regulatory-licenses/:code')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('cms:publish')
  @ApiOperation({ summary: 'Create/update a regulatory license record (audited)' })
  upsertLicense(
    @Param('code') code: string,
    @Body() dto: UpsertRegulatoryLicenseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cmsService.upsertLicense(code, dto, user);
  }
}
