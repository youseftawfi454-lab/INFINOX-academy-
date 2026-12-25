import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions, Roles } from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { ClientsService } from './clients.service';
import { ListClientsQueryDto, OverrideClientTierDto } from './dto/clients.dto';

@ApiTags('Clients / Students (Admin & Support)')
@ApiBearerAuth()
@Controller('admin/clients')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Get()
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('students:read')
  @ApiOperation({ summary: 'List clients/students filtered by AccountTier and FXBO status' })
  list(@Query() query: ListClientsQueryDto) {
    return this.clientsService.listClients(query);
  }

  @Get(':id')
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('students:read')
  @ApiOperation({ summary: 'Get minimized 360 summary of a student/client' })
  getSummary(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.clientsService.getClientSummary(id);
  }

  @Post(':id/tier-override')
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('students:override_tier')
  @ApiOperation({ summary: 'Manually override student account tier with audit reason' })
  overrideTier(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: OverrideClientTierDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.clientsService.overrideTier(id, dto, user);
  }
}
