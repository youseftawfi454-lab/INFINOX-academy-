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
  Public,
  RequirePermissions,
  Roles,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  AnswerStudentQuestionDto,
  AskStudentQuestionDto,
  CreateInstructorContractDto,
  CreateInstructorDto,
  ListInstructorAttendanceQueryDto,
  ListInstructorsQueryDto,
  ListStudentQuestionsQueryDto,
  ModerateStudentQuestionDto,
  RecordInstructorAttendanceDto,
  UpdateInstructorContractDto,
  UpdateInstructorDto,
} from './dto/instructors.dto';
import { InstructorsService } from './instructors.service';

@ApiTags('Instructors, Contracts, Attendance & Q&A')
@Controller('instructors')
export class InstructorsController {
  constructor(private readonly instructorsService: InstructorsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List instructors with search, pagination, and filters' })
  list(@Query() query: ListInstructorsQueryDto) {
    return this.instructorsService.list(query);
  }

  // ---------- Instructor Self Portal Endpoints (ordered before :id) ----------

  @Get('me/summary')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.INSTRUCTORS)
  @Roles('INSTRUCTOR')
  @ApiOperation({
    summary: 'Self-scoped instructor performance summary, certificates by student, and approved reviews',
  })
  getMySummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query('search') search?: string,
  ) {
    return this.instructorsService.getMySummary(user, search);
  }

  @Get('me/contracts')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.INSTRUCTORS)
  @Roles('INSTRUCTOR')
  @ApiOperation({ summary: 'View own sanitized instructor contracts (Instructors Portal)' })
  listMyContracts(@CurrentUser() user: AuthenticatedUser) {
    return this.instructorsService.listMyContracts(user);
  }

  @Get('me/attendance')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.INSTRUCTORS)
  @Roles('INSTRUCTOR')
  @ApiOperation({ summary: 'View own live session attendance & compliance logs' })
  listMyAttendance(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListInstructorAttendanceQueryDto,
  ) {
    return this.instructorsService.listMyAttendance(user, query);
  }

  @Get('me/questions')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.INSTRUCTORS)
  @Roles('INSTRUCTOR')
  @ApiOperation({ summary: 'List student questions for own assigned courses' })
  listMyQuestions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListStudentQuestionsQueryDto,
  ) {
    return this.instructorsService.listMyInstructorQuestions(user, query);
  }

  // ---------- Client Q&A Endpoints ----------

  @Post('questions')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'Submit a question to the instructor of an enrolled course' })
  askQuestion(@Body() dto: AskStudentQuestionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.instructorsService.askQuestion(dto, user);
  }

  @Get('questions/my')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'List own submitted questions and instructor replies' })
  listMyAskedQuestions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListStudentQuestionsQueryDto,
  ) {
    return this.instructorsService.listMyQuestions(user, query);
  }

  @Patch('questions/:questionId/answer')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.INSTRUCTORS)
  @Roles('INSTRUCTOR')
  @RequirePermissions('qa:answer')
  @ApiOperation({ summary: 'Answer a student question (Instructor course ownership enforced)' })
  answerQuestion(
    @Param('questionId', new ParseUUIDPipe({ version: '4' })) questionId: string,
    @Body() dto: AnswerStudentQuestionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.instructorsService.answerQuestion(questionId, dto, user);
  }

  // ---------- Attendance Check-In & Admin Reporting ----------

  @Post('attendance')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @Roles('INSTRUCTOR', 'SUPER_ADMIN', 'ACADEMY_MANAGER')
  @ApiOperation({ summary: 'Record instructor live session attendance check-in/out or admin compliance log' })
  recordAttendance(
    @Body() dto: RecordInstructorAttendanceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.instructorsService.recordAttendance(dto, user);
  }

  @Get('admin/attendance-report')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('analytics:read_all')
  @ApiOperation({ summary: 'Instructor attendance & punctuality compliance report (Admin Portal)' })
  getAttendanceReport(@Query() query: ListInstructorAttendanceQueryDto) {
    return this.instructorsService.getAdminAttendanceReport(query);
  }

  @Get('admin/:id/360')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @ApiOperation({
    summary:
      'Full Instructor 360 profile: courses, KPIs, certificates by student, individual certs, and reviews',
  })
  getAdminInstructor360(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query('search') search?: string,
  ) {
    return this.instructorsService.getAdminInstructor360(id, search);
  }

  @Get('admin/questions')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @ApiOperation({ summary: 'List all student Q&A threads for moderation (Admin Portal)' })
  listAdminQuestions(@Query() query: ListStudentQuestionsQueryDto) {
    return this.instructorsService.listAdminQuestions(query);
  }

  @Patch('admin/questions/:questionId/moderate')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @ApiOperation({ summary: 'Moderate/close a student Q&A thread (Admin Portal)' })
  moderateQuestion(
    @Param('questionId', new ParseUUIDPipe({ version: '4' })) questionId: string,
    @Body() dto: ModerateStudentQuestionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.instructorsService.moderateQuestion(questionId, dto, user);
  }

  @Patch('contracts/:contractId')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('contracts:manage')
  @ApiOperation({ summary: 'Update an instructor revenue/retainer contract (Admin Portal)' })
  updateContract(
    @Param('contractId', new ParseUUIDPipe({ version: '4' })) contractId: string,
    @Body() dto: UpdateInstructorContractDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.instructorsService.updateContract(contractId, dto, user);
  }

  // ---------- Core Instructor Profile CRUD ----------

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get public instructor profile, rating summary, and courses' })
  getById(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.instructorsService.getById(id);
  }

  @Post()
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('instructors:write')
  @ApiOperation({ summary: 'Approve and assign a user as instructor (Admin Portal only)' })
  create(@Body() dto: CreateInstructorDto, @CurrentUser() user: AuthenticatedUser) {
    return this.instructorsService.create(dto, user);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Update instructor profile (Admins or profile owner only)' })
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateInstructorDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.instructorsService.update(id, dto, user);
  }

  @Get(':id/contracts')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('contracts:manage')
  @ApiOperation({ summary: 'List instructor contracts (Admin Portal)' })
  listContracts(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.instructorsService.listContractsByInstructor(id);
  }

  @Post(':id/contracts')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
  @RequirePermissions('contracts:manage')
  @ApiOperation({ summary: 'Create an instructor contract (Admin Portal)' })
  createContract(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CreateInstructorContractDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.instructorsService.createContract(id, dto, user);
  }
}
