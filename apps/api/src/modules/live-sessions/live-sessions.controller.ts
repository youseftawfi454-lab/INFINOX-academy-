import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public, Roles } from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  CreateLiveSessionDto,
  LinkSessionRecordingDto,
  RecordAttendanceDto,
  UpdateLiveSessionDto,
} from './dto/live-sessions.dto';
import { LiveSessionsService } from './live-sessions.service';

@ApiTags('Live Sessions & Atomic Bookings')
@Controller('live-sessions')
export class LiveSessionsController {
  constructor(private readonly liveService: LiveSessionsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List upcoming scheduled and live sessions' })
  list() {
    return this.liveService.listUpcoming();
  }

  @Get('admin')
  @ApiBearerAuth()
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'INSTRUCTOR')
  @ApiOperation({ summary: 'List all live sessions including ended and cancelled for admin' })
  listAdmin() {
    return this.liveService.listAdminSessions();
  }

  @Post()
  @ApiBearerAuth()
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Schedule a new live session' })
  create(@Body() dto: CreateLiveSessionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.liveService.createSession(dto, user);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Update a live session' })
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateLiveSessionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.liveService.updateSession(id, dto, user);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Delete a live session' })
  remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.liveService.deleteSession(id, user);
  }

  @Post(':id/book')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atomically book a seat or enter waitlist (zero overbooking)' })
  book(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.liveService.bookSeat(id, user);
  }

  @Delete(':id/book')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cancel booking and auto-promote first waitlisted student' })
  cancel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.liveService.cancelBooking(id, user);
  }

  @Post(':id/join-token')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Issue short-lived join token for confirmed attendees or host' })
  joinToken(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.liveService.getJoinToken(id, user);
  }

  @Post(':id/attendance')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Record attendee presence for a live session (ownership enforced)' })
  attendance(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: RecordAttendanceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.liveService.recordAttendance(id, dto, user);
  }

  @Post(':id/recording')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Link encrypted VideoAsset recording after session ends' })
  linkRecording(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: LinkSessionRecordingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.liveService.linkRecording(id, dto, user);
  }
}
