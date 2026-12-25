import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, PublishStatus } from '@prisma/client';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import type {
  CreateCourseDto,
  CreateLessonDto,
  CreateLessonNoteDto,
  CreateModuleDto,
  ListCoursesQueryDto,
  UpdateCourseDto,
  UpdateLessonProgressDto,
} from './dto/courses.dto';

const SORT_ALLOWLIST: Record<string, keyof Prisma.CourseOrderByWithRelationInput> = {
  sortOrder: 'sortOrder',
  createdAt: 'createdAt',
  estimatedMinutes: 'estimatedMinutes',
};

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  async listLevels() {
    return this.prisma.courseLevel.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async listPublicCourses(query: ListCoursesQueryDto) {
    const where: Prisma.CourseWhereInput = {
      publishStatus: PublishStatus.PUBLISHED,
    };
    if (query.levelCode) where.level = { code: query.levelCode };
    if (query.requiredTier) where.requiredTier = query.requiredTier;
    if (query.platform) where.targetPlatforms = { has: query.platform };
    if (query.search) {
      where.OR = [
        { titleAr: { contains: query.search, mode: 'insensitive' } },
        { titleEn: { contains: query.search, mode: 'insensitive' } },
        { summaryAr: { contains: query.search, mode: 'insensitive' } },
        { summaryEn: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const sortField = SORT_ALLOWLIST[query.sortBy ?? 'sortOrder'] ?? 'sortOrder';
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.course.findMany({
        where,
        select: {
          id: true,
          slug: true,
          titleAr: true,
          titleEn: true,
          summaryAr: true,
          summaryEn: true,
          requiredTier: true,
          isExclusive: true,
          targetPlatforms: true,
          thumbnailKey: true,
          estimatedMinutes: true,
          level: { select: { code: true, titleAr: true, titleEn: true, sortOrder: true } },
          instructor: {
            select: {
              id: true,
              specialtyAr: true,
              specialtyEn: true,
              user: { select: { fullName: true, shortName: true } },
            },
          },
          _count: { select: { modules: true, enrollments: true } },
        },
        orderBy: { [sortField]: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.course.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async getPublicCourseDetail(slug: string, viewer?: AuthenticatedUser) {
    const course = await this.prisma.course.findUnique({
      where: { slug },
      include: {
        level: true,
        prerequisiteCourse: { select: { id: true, slug: true, titleAr: true, titleEn: true } },
        instructor: {
          select: {
            id: true,
            bioAr: true,
            bioEn: true,
            specialtyAr: true,
            specialtyEn: true,
            user: { select: { fullName: true, shortName: true } },
          },
        },
        modules: {
          orderBy: { sortOrder: 'asc' },
          include: {
            lessons: {
              where: { publishStatus: PublishStatus.PUBLISHED },
              orderBy: { sortOrder: 'asc' },
              select: {
                id: true,
                sortOrder: true,
                titleAr: true,
                titleEn: true,
                lessonType: true,
                durationSeconds: true,
                isPreview: true,
                // Article body is hidden for non-preview lessons on public endpoint.
                contentAr: true,
                contentEn: true,
                videoAssetId: true,
              },
            },
          },
        },
      },
    });

    if (!course || course.publishStatus !== PublishStatus.PUBLISHED) {
      throw new AppException({
        code: 'COURSE_NOT_FOUND',
        title: 'Course Not Found',
        detail: 'The requested course was not found.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    let isEnrolled = false;
    if (viewer) {
      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: viewer.userId, courseId: course.id } },
        select: { id: true },
      });
      isEnrolled = Boolean(enrollment);
    }

    return {
      ...course,
      isEnrolled,
      modules: course.modules.map((mod) => ({
        ...mod,
        lessons: mod.lessons.map((lesson) => ({
          id: lesson.id,
          sortOrder: lesson.sortOrder,
          titleAr: lesson.titleAr,
          titleEn: lesson.titleEn,
          lessonType: lesson.lessonType,
          durationSeconds: lesson.durationSeconds,
          isPreview: lesson.isPreview,
          hasProtectedVideo: Boolean(lesson.videoAssetId),
          // Hide non-preview content unless enrolled.
          contentAr: lesson.isPreview || isEnrolled ? lesson.contentAr : null,
          contentEn: lesson.isPreview || isEnrolled ? lesson.contentEn : null,
        })),
      })),
    };
  }

  private async assertCourseWriteOwnership(courseId: string, actor: AuthenticatedUser) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: { instructor: true },
    });
    if (!course) {
      throw new AppException({
        code: 'COURSE_NOT_FOUND',
        title: 'Course Not Found',
        detail: 'The requested course does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const isAdminOrEditor =
      actor.roleCode === 'SUPER_ADMIN' ||
      actor.roleCode === 'ACADEMY_MANAGER' ||
      actor.roleCode === 'CONTENT_EDITOR';

    if (!isAdminOrEditor && course.instructor.userId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'Instructors can only modify their own assigned courses.',
        status: HttpStatus.FORBIDDEN,
      });
    }
    return course;
  }

  async createCourse(dto: CreateCourseDto, actor: AuthenticatedUser) {
    let instructorId = dto.instructorId;
    if (actor.roleCode === 'INSTRUCTOR') {
      const ownProfile = await this.prisma.instructor.findUnique({
        where: { userId: actor.userId },
      });
      if (!ownProfile) {
        throw new AppException({
          code: 'INSTRUCTOR_PROFILE_REQUIRED',
          title: 'Instructor Profile Missing',
          detail: 'You need an approved instructor profile to create courses.',
          status: HttpStatus.FORBIDDEN,
        });
      }
      instructorId = ownProfile.id;
    }

    if (!instructorId) {
      throw new AppException({
        code: 'INSTRUCTOR_REQUIRED',
        title: 'Instructor Required',
        detail: 'An instructorId must be specified.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    return this.prisma.course.create({
      data: {
        slug: dto.slug,
        titleAr: dto.titleAr,
        titleEn: dto.titleEn,
        summaryAr: dto.summaryAr,
        summaryEn: dto.summaryEn,
        descriptionAr: dto.descriptionAr,
        descriptionEn: dto.descriptionEn,
        levelId: dto.levelId,
        instructorId,
        prerequisiteCourseId: dto.prerequisiteCourseId ?? null,
        requiredTier: dto.requiredTier,
        isExclusive: dto.isExclusive ?? false,
        ...(dto.targetPlatforms ? { targetPlatforms: dto.targetPlatforms } : {}),
        publishStatus: dto.publishStatus ?? PublishStatus.DRAFT,
        thumbnailKey: dto.thumbnailKey ?? null,
        estimatedMinutes: dto.estimatedMinutes ?? 0,
        publishedAt: dto.publishStatus === PublishStatus.PUBLISHED ? new Date() : null,
      },
    });
  }

  async updateCourse(courseId: string, dto: UpdateCourseDto, actor: AuthenticatedUser) {
    await this.assertCourseWriteOwnership(courseId, actor);

    const canPublish =
      actor.roleCode === 'SUPER_ADMIN' ||
      actor.roleCode === 'ACADEMY_MANAGER' ||
      actor.roleCode === 'CONTENT_EDITOR' ||
      actor.permissions.includes('courses:publish');

    if (dto.publishStatus === PublishStatus.PUBLISHED && !canPublish) {
      throw new AppException({
        code: 'PUBLISH_PERMISSION_REQUIRED',
        title: 'Publish Approval Required',
        detail: 'Publishing a course requires Content Editor or Academy Manager approval.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const data: Prisma.CourseUpdateInput = {};
    if (dto.titleAr !== undefined) data.titleAr = dto.titleAr;
    if (dto.titleEn !== undefined) data.titleEn = dto.titleEn;
    if (dto.summaryAr !== undefined) data.summaryAr = dto.summaryAr;
    if (dto.summaryEn !== undefined) data.summaryEn = dto.summaryEn;
    if (dto.descriptionAr !== undefined) data.descriptionAr = dto.descriptionAr;
    if (dto.descriptionEn !== undefined) data.descriptionEn = dto.descriptionEn;
    if (dto.requiredTier !== undefined) data.requiredTier = dto.requiredTier;
    if (dto.isExclusive !== undefined) data.isExclusive = dto.isExclusive;
    if (dto.targetPlatforms !== undefined) data.targetPlatforms = dto.targetPlatforms;
    if (dto.prerequisiteCourseId !== undefined) {
      data.prerequisiteCourse =
        dto.prerequisiteCourseId === null
          ? { disconnect: true }
          : { connect: { id: dto.prerequisiteCourseId } };
    }
    if (dto.publishStatus !== undefined) {
      data.publishStatus = dto.publishStatus;
      if (dto.publishStatus === PublishStatus.PUBLISHED) {
        data.publishedAt = new Date();
      }
    }

    return this.prisma.course.update({
      where: { id: courseId },
      data,
    });
  }

  async addModule(courseId: string, dto: CreateModuleDto, actor: AuthenticatedUser) {
    await this.assertCourseWriteOwnership(courseId, actor);
    return this.prisma.module.create({
      data: {
        courseId,
        sortOrder: dto.sortOrder,
        titleAr: dto.titleAr,
        titleEn: dto.titleEn,
        descriptionAr: dto.descriptionAr ?? null,
        descriptionEn: dto.descriptionEn ?? null,
      },
    });
  }

  async addLesson(moduleId: string, dto: CreateLessonDto, actor: AuthenticatedUser) {
    const mod = await this.prisma.module.findUnique({ where: { id: moduleId } });
    if (!mod) {
      throw new AppException({
        code: 'MODULE_NOT_FOUND',
        title: 'Module Not Found',
        detail: 'The requested module does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    await this.assertCourseWriteOwnership(mod.courseId, actor);

    return this.prisma.lesson.create({
      data: {
        moduleId,
        sortOrder: dto.sortOrder,
        titleAr: dto.titleAr,
        titleEn: dto.titleEn,
        lessonType: dto.lessonType,
        durationSeconds: dto.durationSeconds ?? 0,
        videoAssetId: dto.videoAssetId ?? null,
        isPreview: dto.isPreview ?? false,
        contentAr: dto.contentAr ?? null,
        contentEn: dto.contentEn ?? null,
        publishStatus: dto.publishStatus ?? PublishStatus.DRAFT,
      },
    });
  }

  async enroll(courseId: string, actor: AuthenticatedUser) {
    const [course, user] = await Promise.all([
      this.prisma.course.findUnique({
        where: { id: courseId },
        include: { level: true },
      }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: actor.userId },
        include: { accountTier: { include: { entitlement: true } } },
      }),
    ]);

    if (!course || course.publishStatus !== PublishStatus.PUBLISHED) {
      throw new AppException({
        code: 'COURSE_NOT_FOUND',
        title: 'Course Not Found',
        detail: 'Course is unavailable for enrollment.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const entitlement = user.accountTier.entitlement;
    if (!entitlement || course.level.sortOrder > entitlement.maxCourseLevelOrder) {
      throw new AppException({
        code: 'TIER_ACCESS_DENIED',
        title: 'Upgrade Required',
        detail: 'Your account tier does not include this course level.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    if (course.isExclusive && !entitlement.allowExclusiveCourses) {
      throw new AppException({
        code: 'TIER_ACCESS_DENIED',
        title: 'Exclusive Course',
        detail: 'VIP account tier is required for this course.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    // Enforce prerequisite course completion before enrolling.
    if (course.prerequisiteCourseId) {
      const prereq = await this.prisma.enrollment.findUnique({
        where: {
          userId_courseId: { userId: actor.userId, courseId: course.prerequisiteCourseId },
        },
      });
      if (!prereq || !prereq.completedAt) {
        throw new AppException({
          code: 'PREREQUISITE_NOT_COMPLETED',
          title: 'Prerequisite Required',
          detail: 'You must complete the prerequisite course before enrolling.',
          status: HttpStatus.CONFLICT,
        });
      }
    }

    return this.prisma.enrollment.upsert({
      where: { userId_courseId: { userId: actor.userId, courseId } },
      update: { lastAccessedAt: new Date() },
      create: {
        userId: actor.userId,
        courseId,
        progressPercent: 0,
        lastAccessedAt: new Date(),
      },
    });
  }

  async updateLessonProgress(
    lessonId: string,
    dto: UpdateLessonProgressDto,
    actor: AuthenticatedUser,
  ) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { module: { select: { courseId: true } } },
    });
    if (!lesson) {
      throw new AppException({
        code: 'LESSON_NOT_FOUND',
        title: 'Lesson Not Found',
        detail: 'The requested lesson does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const courseId = lesson.module.courseId;
    const isCompleted = dto.completionPercent >= 90;

    return this.prisma.$transaction(async (tx) => {
      const progress = await tx.lessonProgress.upsert({
        where: { userId_lessonId: { userId: actor.userId, lessonId } },
        update: {
          watchedSeconds: dto.watchedSeconds,
          lastPositionSeconds: dto.lastPositionSeconds,
          completionPercent: dto.completionPercent,
          isCompleted,
          completedAt: isCompleted ? new Date() : null,
        },
        create: {
          userId: actor.userId,
          lessonId,
          watchedSeconds: dto.watchedSeconds,
          lastPositionSeconds: dto.lastPositionSeconds,
          completionPercent: dto.completionPercent,
          isCompleted,
          completedAt: isCompleted ? new Date() : null,
        },
      });

      const totalLessons = await tx.lesson.count({
        where: {
          publishStatus: PublishStatus.PUBLISHED,
          module: { courseId },
        },
      });
      const completedLessons = await tx.lessonProgress.count({
        where: {
          userId: actor.userId,
          isCompleted: true,
          lesson: { module: { courseId }, publishStatus: PublishStatus.PUBLISHED },
        },
      });

      const coursePct = totalLessons > 0 ? Math.min(100, (completedLessons / totalLessons) * 100) : 0;
      await tx.enrollment.updateMany({
        where: { userId: actor.userId, courseId },
        data: {
          progressPercent: coursePct,
          lastAccessedAt: new Date(),
          ...(coursePct >= 100 ? { completedAt: new Date() } : {}),
        },
      });

      return { progress, courseProgressPercent: coursePct };
    });
  }

  async listLessonNotes(lessonId: string, actor: AuthenticatedUser) {
    return this.prisma.lessonNote.findMany({
      where: { lessonId, userId: actor.userId },
      orderBy: [{ timestampSeconds: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createLessonNote(lessonId: string, dto: CreateLessonNoteDto, actor: AuthenticatedUser) {
    return this.prisma.lessonNote.create({
      data: {
        lessonId,
        userId: actor.userId,
        timestampSeconds: dto.timestampSeconds ?? 0,
        body: dto.body,
      },
    });
  }

  async deleteLessonNote(noteId: string, actor: AuthenticatedUser) {
    const note = await this.prisma.lessonNote.findUnique({ where: { id: noteId } });
    if (!note || note.userId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Note Not Found',
        detail: 'You can only delete your own lesson notes.',
        status: HttpStatus.FORBIDDEN,
      });
    }
    await this.prisma.lessonNote.delete({ where: { id: noteId } });
    return { deleted: true };
  }
}
