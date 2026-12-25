import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import { AllowedPortals, CurrentUser, Public, Roles } from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { CoursesService } from './courses.service';
import {
  CreateCourseDto,
  CreateLessonDto,
  CreateLessonNoteDto,
  CreateModuleDto,
  ListCoursesQueryDto,
  UpdateCourseDto,
  UpdateLessonProgressDto,
} from './dto/courses.dto';

@ApiTags('Courses, Levels, Lessons & Progress')
@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Public()
  @Get('levels')
  @ApiOperation({ summary: 'List the 4 educational levels (01..04)' })
  listLevels() {
    return this.coursesService.listLevels();
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Public course catalog with search, level, platform, and tier filters' })
  listPublic(@Query() query: ListCoursesQueryDto) {
    return this.coursesService.listPublicCourses(query);
  }

  @Public()
  @Get(':slug')
  @ApiOperation({ summary: 'Public course detail (hides non-preview lesson content)' })
  getDetail(@Param('slug') slug: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.coursesService.getPublicCourseDetail(slug, user);
  }

  @Post()
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Create a course' })
  createCourse(@Body() dto: CreateCourseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.coursesService.createCourse(dto, user);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Update a course (instructors restricted to own courses)' })
  updateCourse(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateCourseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.updateCourse(id, dto, user);
  }

  @Post(':id/modules')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Add a module to a course' })
  addModule(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CreateModuleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.addModule(id, dto, user);
  }

  @Post('modules/:moduleId/lessons')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Add a lesson to a module (videoAssetId only, zero MP4 URLs)' })
  addLesson(
    @Param('moduleId', new ParseUUIDPipe({ version: '4' })) moduleId: string,
    @Body() dto: CreateLessonDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.addLesson(moduleId, dto, user);
  }

  @Post(':id/enroll')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'Enroll in a course after checking tier and prerequisite completion' })
  enroll(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.enroll(id, user);
  }

  @Post('lessons/:lessonId/progress')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'Update lesson watch progress and recalculate course completion' })
  updateProgress(
    @Param('lessonId', new ParseUUIDPipe({ version: '4' })) lessonId: string,
    @Body() dto: UpdateLessonProgressDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.updateLessonProgress(lessonId, dto, user);
  }

  @Get('lessons/:lessonId/notes')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'List own private lesson notes' })
  listNotes(
    @Param('lessonId', new ParseUUIDPipe({ version: '4' })) lessonId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.listLessonNotes(lessonId, user);
  }

  @Post('lessons/:lessonId/notes')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'Create a private lesson note' })
  createNote(
    @Param('lessonId', new ParseUUIDPipe({ version: '4' })) lessonId: string,
    @Body() dto: CreateLessonNoteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.createLessonNote(lessonId, dto, user);
  }

  @Delete('notes/:noteId')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'Delete own private lesson note (Anti-IDOR enforced)' })
  deleteNote(
    @Param('noteId', new ParseUUIDPipe({ version: '4' })) noteId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.deleteLessonNote(noteId, user);
  }
}
