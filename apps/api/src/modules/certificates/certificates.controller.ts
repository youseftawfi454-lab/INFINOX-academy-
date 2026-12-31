import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import { ParseSafeUuidPipe } from '../../common/pipes/parse-safe-uuid.pipe';
import { RateLimit } from '../../common/throttler/redis-throttler.guard';
import {
  AllowedPortals,
  CurrentUser,
  Public,
  RequirePermissions,
  Roles,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { CertificatesService } from './certificates.service';
import { RevokeCertificateDto } from './dto/certificates.dto';

@ApiTags('Certificates & Public Verification')
@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certsService: CertificatesService) {}

  @Public()
  @Get('verify/:code')
  @RateLimit({ limit: 15, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Public rate-limited certificate verification honoring student privacy mode' })
  verify(@Param('code') code: string) {
    return this.certsService.verifyPublic(code);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List authenticated student certificates' })
  listMine(@CurrentUser() user: AuthenticatedUser) {
    return this.certsService.listMyCertificates(user);
  }

  @Get('me/achievements')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({
    summary:
      'Student achievements summary: completed/in-progress courses, certificates by instructor, and KPIs',
  })
  getMyAchievements(@CurrentUser() user: AuthenticatedUser) {
    return this.certsService.getMyAchievements(user);
  }

  @Get(':id/download')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Issue signed expiring URL for own certificate PDF' })
  download(
    @Param('id', new ParseSafeUuidPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.certsService.getSignedDownloadUrl(id, user);
  }

  @Post(':id/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('certificates:revoke')
  @ApiOperation({ summary: 'Revoke a certificate with mandatory audit reason' })
  revoke(
    @Param('id', new ParseSafeUuidPipe()) id: string,
    @Body() dto: RevokeCertificateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.certsService.revoke(id, dto.reason, user);
  }

  @Post(':id/reissue')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('certificates:issue')
  @ApiOperation({ summary: 'Re-render and reissue a certificate PDF' })
  reissue(
    @Param('id', new ParseSafeUuidPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.certsService.reissue(id, user);
  }
}
