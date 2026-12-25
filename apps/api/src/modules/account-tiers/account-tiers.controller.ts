import { Body, Controller, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  Public,
  RequirePermissions,
  Roles,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { AccountTiersService } from './account-tiers.service';
import { UpdateTierEntitlementsDto } from './dto/account-tiers.dto';

@ApiTags('Account Tiers & Entitlements')
@Controller('account-tiers')
export class AccountTiersController {
  constructor(private readonly tiersService: AccountTiersService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List the 5 account tiers and their educational entitlements' })
  listTiers() {
    return this.tiersService.listTiers();
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get single account tier with entitlements' })
  getTier(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.tiersService.getTierById(id);
  }

  @Put(':id')
  @ApiBearerAuth()
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('tiers:write')
  @ApiOperation({ summary: 'Update account tier rules & entitlements (Admin only)' })
  updateTier(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateTierEntitlementsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tiersService.updateTier(id, dto, user);
  }
}
