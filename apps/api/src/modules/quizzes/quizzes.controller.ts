import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
  CreateQuestionDto,
  CreateQuizDto,
  GradeAttemptEssaysDto,
  ListPendingReviewQueryDto,
  SubmitQuizAttemptDto,
} from './dto/quizzes.dto';
import { QuizzesService } from './quizzes.service';

@ApiTags('Quizzes, Question Bank & Essay Grading')
@ApiBearerAuth()
@Controller('quizzes')
export class QuizzesController {
  constructor(private readonly quizzesService: QuizzesService) {}

  @Post()
  @AllowedPortals(PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Create a quiz for a course/module' })
  createQuiz(@Body() dto: CreateQuizDto, @CurrentUser() user: AuthenticatedUser) {
    return this.quizzesService.createQuiz(dto, user);
  }

  @Post(':quizId/questions')
  @AllowedPortals(PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Add MCQ/MULTI_SELECT/TRUE_FALSE/ESSAY question to a quiz' })
  addQuestion(
    @Param('quizId', new ParseUUIDPipe({ version: '4' })) quizId: string,
    @Body() dto: CreateQuestionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.quizzesService.addQuestion(quizId, dto, user);
  }

  @Get('attempts/pending-review')
  @AllowedPortals(PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @Roles('INSTRUCTOR', 'SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('quizzes:grade_essay')
  @ApiOperation({ summary: 'List quiz attempts awaiting instructor manual essay grading' })
  listPendingReview(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListPendingReviewQueryDto,
  ) {
    return this.quizzesService.listPendingReviewAttempts(user, query);
  }

  @Get('attempts/:attemptId/review')
  @AllowedPortals(PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @Roles('INSTRUCTOR', 'SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('quizzes:grade_essay')
  @ApiOperation({ summary: 'Inspect student essay responses before grading (Instructor ownership enforced)' })
  getAttemptForReview(
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.quizzesService.getAttemptForReview(attemptId, user);
  }

  @Post('attempts/:attemptId/grade')
  @HttpCode(HttpStatus.OK)
  @AllowedPortals(PortalType.INSTRUCTORS, PortalType.ADMINISTRATION)
  @Roles('INSTRUCTOR', 'SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('quizzes:grade_essay')
  @ApiOperation({ summary: 'Grade essay answers, compute final score, and issue certificate if eligible' })
  gradeAttempt(
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
    @Body() dto: GradeAttemptEssaysDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.quizzesService.gradeAttemptEssays(attemptId, dto, user);
  }

  @Post(':quizId/start')
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'Start quiz attempt (Clients Portal — server clock locked, answers hidden)' })
  start(
    @Param('quizId', new ParseUUIDPipe({ version: '4' })) quizId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.quizzesService.startAttempt(quizId, user);
  }

  @Post('attempts/:attemptId/submit')
  @HttpCode(HttpStatus.OK)
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'Submit quiz attempt (auto-grades choice questions or queues essay review)' })
  submit(
    @Param('attemptId', new ParseUUIDPipe({ version: '4' })) attemptId: string,
    @Body() dto: SubmitQuizAttemptDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.quizzesService.submitAttempt(attemptId, dto, user);
  }
}
