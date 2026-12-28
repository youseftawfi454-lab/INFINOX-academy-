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
  UpdateLessonDto,
  UpdateLessonProgressDto,
  UpdateModuleDto,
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

  @Get('admin')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Admin/Instructor list all courses including drafts and timestamps' })
  listAdmin(@Query() query: ListCoursesQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.coursesService.listAdminCourses(query, user);
  }

  @Get('admin/:id')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Admin/Instructor course detail with modules, lessons, and video assets' })
  getAdminDetail(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.getAdminCourseDetail(id, user);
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

  @Delete(':id')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Delete a course and its modules/lessons' })
  deleteCourse(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.deleteCourse(id, user);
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

  @Patch('modules/:moduleId')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Update a module' })
  updateModule(
    @Param('moduleId', new ParseUUIDPipe({ version: '4' })) moduleId: string,
    @Body() dto: UpdateModuleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.updateModule(moduleId, dto, user);
  }

  @Delete('modules/:moduleId')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Delete a module and its lessons' })
  deleteModule(
    @Param('moduleId', new ParseUUIDPipe({ version: '4' })) moduleId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.deleteModule(moduleId, user);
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

  @Patch('lessons/:lessonId')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Update a lesson or link/unlink encrypted video asset' })
  updateLesson(
    @Param('lessonId', new ParseUUIDPipe({ version: '4' })) lessonId: string,
    @Body() dto: UpdateLessonDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.updateLesson(lessonId, dto, user);
  }

  @Delete('lessons/:lessonId')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION, PortalType.INSTRUCTORS)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR', 'INSTRUCTOR')
  @ApiOperation({ summary: 'Delete a lesson' })
  deleteLesson(
    @Param('lessonId', new ParseUUIDPipe({ version: '4' })) lessonId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coursesService.deleteLesson(lessonId, user);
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
