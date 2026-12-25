import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
  AdminUpdateTicketDto,
  CreateSupportTicketDto,
  ListSupportTicketsQueryDto,
  ReplySupportTicketDto,
} from './dto/support.dto';
import { SupportService } from './support.service';

@ApiTags('Support & Service Desk')
@ApiBearerAuth()
@Controller('support')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post('tickets')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS)
  @Roles('STUDENT', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Create a portal-scoped support ticket with optional validated attachment' })
  createTicket(@Body() dto: CreateSupportTicketDto, @CurrentUser() user: AuthenticatedUser) {
    return this.supportService.createTicket(dto, user);
  }

  @Get('tickets/my')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS)
  @Roles('STUDENT', 'INSTRUCTOR')
  @ApiOperation({ summary: 'List own support tickets in the active portal' })
  listMyTickets(@Query() query: ListSupportTicketsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.supportService.listMyTickets(query, user);
  }

  @Get('tickets/:id')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @Roles('STUDENT', 'INSTRUCTOR', 'SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @ApiOperation({ summary: 'Get ticket thread (internal notes hidden from non-admin portals)' })
  getTicket(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.supportService.getTicketById(id, user);
  }

  @Get('tickets/:id/messages/:messageId/attachment')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @Roles('STUDENT', 'INSTRUCTOR', 'SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @ApiOperation({ summary: 'Get short-lived signed read URL for a ticket attachment' })
  getAttachmentUrl(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Param('messageId', new ParseUUIDPipe({ version: '4' })) messageId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.supportService.getAttachmentReadUrl(id, messageId, user);
  }

  @Post('tickets/:id/reply')
  @AllowedPortals(PortalType.CLIENTS, PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @Roles('STUDENT', 'INSTRUCTOR', 'SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @ApiOperation({ summary: 'Reply to a support ticket (internal notes allowed on ADMINISTRATION portal only)' })
  reply(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReplySupportTicketDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.supportService.replyToTicket(id, dto, user);
  }

  @Get('admin/tickets')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('support:read')
  @ApiOperation({ summary: 'List all support tickets across portals (Administration Portal)' })
  listAdminTickets(@Query() query: ListSupportTicketsQueryDto) {
    return this.supportService.listAdminTickets(query);
  }

  @Patch('admin/tickets/:id')
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('support:manage')
  @ApiOperation({ summary: 'Update ticket status, priority, or assigned agent (Administration Portal)' })
  adminUpdateTicket(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AdminUpdateTicketDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.supportService.adminUpdateTicket(id, dto, user);
  }
}
