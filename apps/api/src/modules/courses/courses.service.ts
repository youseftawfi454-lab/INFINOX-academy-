import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, PublishStatus, ReviewStatus } from '@prisma/client';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { getBatchedInstructorBadges } from '../instructors/instructor-analytics.helper';
import type {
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

    const courseIds = items.map((c) => c.id);
    const instructorIds = items.map((c) => c.instructor.id);
    const [badgeMap, reviewGroups] = await Promise.all([
      getBatchedInstructorBadges(this.prisma, instructorIds),
      courseIds.length > 0
        ? this.prisma.courseReview.groupBy({
            by: ['courseId'],
            where: { courseId: { in: courseIds }, status: ReviewStatus.APPROVED },
            _avg: { rating: true },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);
    const reviewMap = new Map(reviewGroups.map((r) => [r.courseId, r]));

    return {
      items: items.map((item) => {
        const badge = badgeMap.get(item.instructor.id);
        const rev = reviewMap.get(item.id);
        return {
          ...item,
          instructor: {
            ...item.instructor,
            certificatesIssuedCount: badge?.certificatesIssuedCount ?? 0,
            certifiedStudentsCount: badge?.certifiedStudentsCount ?? 0,
          },
          ratingSummary: {
            averageRating:
              rev && rev._avg.rating !== null ? Math.round(rev._avg.rating * 100) / 100 : null,
            reviewsCount: rev?._count._all ?? 0,
          },
        };
      }),
      meta: buildPaginatedMeta(total, query.page, query.limit),
    };
  }

  async listAdminCourses(query: ListCoursesQueryDto, actor: AuthenticatedUser) {
    const where: Prisma.CourseWhereInput = {};
    if (query.levelCode) where.level = { code: query.levelCode };
    if (query.requiredTier) where.requiredTier = query.requiredTier;
    if (query.publishStatus) where.publishStatus = query.publishStatus;
    if (query.platform) where.targetPlatforms = { has: query.platform };
    if (query.search) {
      where.OR = [
        { titleAr: { contains: query.search, mode: 'insensitive' } },
        { titleEn: { contains: query.search, mode: 'insensitive' } },
        { slug: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    if (actor.roleCode === 'INSTRUCTOR') {
      where.instructor = { userId: actor.userId };
    }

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
          descriptionAr: true,
          descriptionEn: true,
          levelId: true,
          instructorId: true,
          requiredTier: true,
          isExclusive: true,
          targetPlatforms: true,
          publishStatus: true,
          estimatedMinutes: true,
          createdAt: true,
          updatedAt: true,
          publishedAt: true,
          level: { select: { id: true, code: true, titleAr: true, titleEn: true, sortOrder: true } },
          instructor: {
            select: {
              id: true,
              user: { select: { fullName: true, shortName: true } },
            },
          },
          _count: { select: { modules: true, enrollments: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.course.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async getAdminCourseDetail(courseId: string, actor: AuthenticatedUser) {
    await this.assertCourseWriteOwnership(courseId, actor);
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: {
        level: true,
        instructor: {
          select: {
            id: true,
            user: { select: { id: true, fullName: true, email: true } },
          },
        },
        modules: {
          orderBy: { sortOrder: 'asc' },
          include: {
            lessons: {
              orderBy: { sortOrder: 'asc' },
              include: {
                videoAsset: {
                  select: {
                    id: true,
                    providerVideoId: true,
                    title: true,
                    status: true,
                    durationSeconds: true,
                    errorMessage: true,
                    createdAt: true,
                  },
                },
              },
            },
          },
        },
        _count: { select: { enrollments: true } },
      },
    });
    if (!course) {
      throw new AppException({
        code: 'COURSE_NOT_FOUND',
        title: 'Course Not Found',
        detail: 'The requested course was not found.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    return course;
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

    const [badgeMap, reviewAgg] = await Promise.all([
      getBatchedInstructorBadges(this.prisma, [course.instructor.id]),
      this.prisma.courseReview.aggregate({
        where: { courseId: course.id, status: ReviewStatus.APPROVED },
        _avg: { rating: true },
        _count: { _all: true },
      }),
    ]);
    const badge = badgeMap.get(course.instructor.id);

    return {
      ...course,
      instructor: {
        ...course.instructor,
        certificatesIssuedCount: badge?.certificatesIssuedCount ?? 0,
        certifiedStudentsCount: badge?.certifiedStudentsCount ?? 0,
      },
      ratingSummary: {
        averageRating:
          reviewAgg._avg.rating !== null ? Math.round(reviewAgg._avg.rating * 100) / 100 : null,
        reviewsCount: reviewAgg._count._all,
      },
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

  private async assertVideoAssetOwnership(
    videoAssetId: string,
    courseId: string,
    actor: AuthenticatedUser,
  ) {
    const asset = await this.prisma.videoAsset.findUnique({
      where: { id: videoAssetId },
      include: {
        lessons: {
          select: {
            module: {
              select: {
                courseId: true,
                course: {
                  select: {
                    instructor: { select: { userId: true } },
                  },
                },
              },
            },
          },
        },
        recordedLiveSessions: {
          select: {
            instructor: { select: { userId: true } },
          },
        },
      },
    });

    if (!asset) {
      throw new AppException({
        code: 'VIDEO_ASSET_NOT_FOUND',
        title: 'Video Asset Not Found',
        detail: 'The specified video asset does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (actor.roleCode !== 'INSTRUCTOR') {
      return;
    }

    const attachedToOtherInstructor = asset.lessons.some(
      (entry) => entry.module.course.instructor.userId !== actor.userId,
    );
    if (attachedToOtherInstructor) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'Instructors can only attach video assets belonging to their own courses.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const belongsToTargetCourse = asset.lessons.some((entry) => entry.module.courseId === courseId);
    const belongsToInstructorRecording = asset.recordedLiveSessions.some(
      (session) => session.instructor.userId === actor.userId,
    );
    if (belongsToTargetCourse || belongsToInstructorRecording) {
      return;
    }

    const uploadAudit = await this.prisma.auditLog.findFirst({
      where: {
        actorId: actor.userId,
        entityType: 'video_asset',
        entityId: videoAssetId,
        action: { in: ['VIDEO_UPLOAD_STARTED', 'VIDEO_ASSET_REGISTERED'] },
      },
      select: { id: true },
    });

    if (!uploadAudit) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'Instructors can only attach video assets they own or uploaded for their courses.',
        status: HttpStatus.FORBIDDEN,
      });
    }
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
      const defaultInstructor = await this.prisma.instructor.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (defaultInstructor) {
        instructorId = defaultInstructor.id;
      } else {
        throw new AppException({
          code: 'INSTRUCTOR_REQUIRED',
          title: 'المحاضر مطلوب',
          detail: 'يرجى إضافة وتحديد محاضر نشط للكورس أولًا.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const titleAr = dto.titleAr.trim();
    const titleEn = dto.titleEn?.trim() || titleAr;
    const summaryAr = dto.summaryAr?.trim() || titleAr;
    const summaryEn = dto.summaryEn?.trim() || titleEn;
    const descriptionAr =
      dto.descriptionAr?.trim() || `${summaryAr} — دورة تعليمية ضمن أكاديمية إنفينوكس`;
    const descriptionEn =
      dto.descriptionEn?.trim() || `${summaryEn} — INFINOX Trading Academy educational course`;

    const baseSlugCandidate = (dto.slug?.trim() || dto.titleEn?.trim() || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 110);
    const baseSlug = baseSlugCandidate || `course-${Date.now().toString(36)}`;
    let uniqueSlug = baseSlug;
    let suffix = 2;
    while (
      await this.prisma.course.findUnique({ where: { slug: uniqueSlug }, select: { id: true } })
    ) {
      uniqueSlug = `${baseSlug.slice(0, 120)}-${suffix}`;
      suffix += 1;
      if (suffix > 50) {
        uniqueSlug = `course-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        break;
      }
    }

    const safeThumbnail =
      typeof dto.thumbnailKey === 'string' && dto.thumbnailKey.trim()
        ? /^(https:\/\/|\/(?!\/)|[a-zA-Z0-9][a-zA-Z0-9/_.-]*$)/.test(dto.thumbnailKey.trim())
          ? dto.thumbnailKey.trim()
          : null
        : null;

    const canPublish =
      actor.roleCode === 'SUPER_ADMIN' ||
      actor.roleCode === 'ACADEMY_MANAGER' ||
      actor.roleCode === 'CONTENT_EDITOR' ||
      actor.permissions.includes('courses:publish');
    const resolvedPublishStatus = canPublish
      ? (dto.publishStatus ?? PublishStatus.DRAFT)
      : PublishStatus.DRAFT;

    return this.prisma.course.create({
      data: {
        slug: uniqueSlug,
        titleAr,
        titleEn,
        summaryAr,
        summaryEn,
        descriptionAr,
        descriptionEn,
        levelId: dto.levelId,
        instructorId,
        prerequisiteCourseId: dto.prerequisiteCourseId ?? null,
        requiredTier: dto.requiredTier,
        isExclusive: dto.isExclusive ?? false,
        ...(dto.targetPlatforms ? { targetPlatforms: dto.targetPlatforms } : {}),
        publishStatus: resolvedPublishStatus,
        thumbnailKey: safeThumbnail,
        estimatedMinutes: dto.estimatedMinutes ?? 0,
        publishedAt: resolvedPublishStatus === PublishStatus.PUBLISHED ? new Date() : null,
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
    if (dto.titleAr !== undefined) data.titleAr = dto.titleAr.trim();
    if (dto.titleEn !== undefined) {
      data.titleEn = dto.titleEn.trim() || dto.titleAr?.trim() || undefined;
    }
    if (dto.summaryAr !== undefined) data.summaryAr = dto.summaryAr.trim();
    if (dto.summaryEn !== undefined) data.summaryEn = dto.summaryEn.trim();
    if (dto.descriptionAr !== undefined) data.descriptionAr = dto.descriptionAr.trim();
    if (dto.descriptionEn !== undefined) data.descriptionEn = dto.descriptionEn.trim();
    if (dto.thumbnailKey !== undefined) {
      const trimmedThumb = dto.thumbnailKey?.trim() ?? '';
      if (!trimmedThumb) {
        data.thumbnailKey = null;
      } else if (/^(https:\/\/|\/(?!\/)|[a-zA-Z0-9][a-zA-Z0-9/_.-]*$)/.test(trimmedThumb)) {
        data.thumbnailKey = trimmedThumb;
      } else {
        throw new AppException({
          code: 'INVALID_THUMBNAIL_URL',
          title: 'رابط صورة غير صالح',
          detail: 'يرجى إدخال رابط صورة آمن يبدأ بـ https:// أو مسار محلي يبدأ بـ /.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
    }
    if (dto.levelId !== undefined) data.level = { connect: { id: dto.levelId } };
    if (dto.instructorId !== undefined) {
      if (actor.roleCode === 'INSTRUCTOR') {
        const ownProfile = await this.prisma.instructor.findUnique({
          where: { userId: actor.userId },
          select: { id: true },
        });
        if (!ownProfile || dto.instructorId !== ownProfile.id) {
          throw new AppException({
            code: 'INSTRUCTOR_REASSIGNMENT_FORBIDDEN',
            title: 'Access Denied',
            detail: 'Instructors cannot reassign course ownership.',
            status: HttpStatus.FORBIDDEN,
          });
        }
      } else {
        data.instructor = { connect: { id: dto.instructorId } };
      }
    }
    if (dto.estimatedMinutes !== undefined) data.estimatedMinutes = dto.estimatedMinutes;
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

  async deleteCourse(courseId: string, actor: AuthenticatedUser) {
    await this.assertCourseWriteOwnership(courseId, actor);
    await this.prisma.course.delete({ where: { id: courseId } });
    return { deleted: true, id: courseId };
  }

  async addModule(courseId: string, dto: CreateModuleDto, actor: AuthenticatedUser) {
    await this.assertCourseWriteOwnership(courseId, actor);
    const titleAr = dto.titleAr.trim();
    const titleEn = dto.titleEn?.trim() || titleAr;
    return this.prisma.module.create({
      data: {
        courseId,
        sortOrder: dto.sortOrder,
        titleAr,
        titleEn,
        descriptionAr: dto.descriptionAr ?? null,
        descriptionEn: dto.descriptionEn ?? null,
      },
    });
  }

  async updateModule(moduleId: string, dto: UpdateModuleDto, actor: AuthenticatedUser) {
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
    return this.prisma.module.update({
      where: { id: moduleId },
      data: {
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.titleAr !== undefined ? { titleAr: dto.titleAr.trim() } : {}),
        ...(dto.titleEn !== undefined ? { titleEn: dto.titleEn.trim() || mod.titleAr } : {}),
        ...(dto.descriptionAr !== undefined ? { descriptionAr: dto.descriptionAr } : {}),
        ...(dto.descriptionEn !== undefined ? { descriptionEn: dto.descriptionEn } : {}),
      },
    });
  }

  async deleteModule(moduleId: string, actor: AuthenticatedUser) {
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
    await this.prisma.module.delete({ where: { id: moduleId } });
    return { deleted: true, id: moduleId };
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

    if (dto.videoAssetId) {
      await this.assertVideoAssetOwnership(dto.videoAssetId, mod.courseId, actor);
    }

    const titleAr = dto.titleAr.trim();
    const titleEn = dto.titleEn?.trim() || titleAr;

    return this.prisma.lesson.create({
      data: {
        moduleId,
        sortOrder: dto.sortOrder,
        titleAr,
        titleEn,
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

  async updateLesson(lessonId: string, dto: UpdateLessonDto, actor: AuthenticatedUser) {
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
    await this.assertCourseWriteOwnership(lesson.module.courseId, actor);

    if (dto.videoAssetId) {
      await this.assertVideoAssetOwnership(dto.videoAssetId, lesson.module.courseId, actor);
    }

    const updateData = {
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      ...(dto.titleAr !== undefined ? { titleAr: dto.titleAr } : {}),
      ...(dto.titleEn !== undefined ? { titleEn: dto.titleEn } : {}),
      ...(dto.lessonType !== undefined ? { lessonType: dto.lessonType } : {}),
      ...(dto.durationSeconds !== undefined ? { durationSeconds: dto.durationSeconds } : {}),
      ...(dto.videoAssetId !== undefined ? { videoAssetId: dto.videoAssetId } : {}),
      ...(dto.isPreview !== undefined ? { isPreview: dto.isPreview } : {}),
      ...(dto.contentAr !== undefined ? { contentAr: dto.contentAr } : {}),
      ...(dto.contentEn !== undefined ? { contentEn: dto.contentEn } : {}),
      ...(dto.publishStatus !== undefined ? { publishStatus: dto.publishStatus } : {}),
    };

    if (dto.sortOrder === undefined) {
      return this.prisma.lesson.update({
        where: { id: lessonId },
        data: updateData,
      });
    }

    const targetSortOrder = dto.sortOrder;

    return this.prisma.$transaction(async (tx) => {
      // Serialize concurrent sort_order updates within the same module.
      await tx.$queryRaw`SELECT id FROM "modules" WHERE id = ${lesson.moduleId}::uuid FOR UPDATE`;

      const current = await tx.lesson.findUnique({
        where: { id: lessonId },
        select: { id: true, moduleId: true, sortOrder: true },
      });
      if (!current) {
        throw new AppException({
          code: 'LESSON_NOT_FOUND',
          title: 'Lesson Not Found',
          detail: 'The requested lesson does not exist.',
          status: HttpStatus.NOT_FOUND,
        });
      }

      if (current.sortOrder === targetSortOrder) {
        return tx.lesson.update({
          where: { id: current.id },
          data: updateData,
        });
      }

      const occupying = await tx.lesson.findFirst({
        where: {
          moduleId: current.moduleId,
          sortOrder: targetSortOrder,
          id: { not: current.id },
        },
        select: { id: true, sortOrder: true },
      });

      if (occupying) {
        const minAgg = await tx.lesson.aggregate({
          where: { moduleId: current.moduleId },
          _min: { sortOrder: true },
        });
        const tempSortOrder = Math.min(0, minAgg._min.sortOrder ?? 0) - 1;

        await tx.lesson.update({
          where: { id: current.id },
          data: { sortOrder: tempSortOrder },
        });
        await tx.lesson.update({
          where: { id: occupying.id },
          data: { sortOrder: current.sortOrder },
        });
      }

      return tx.lesson.update({
        where: { id: current.id },
        data: updateData,
      });
    });
  }

  async deleteLesson(lessonId: string, actor: AuthenticatedUser) {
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
    await this.assertCourseWriteOwnership(lesson.module.courseId, actor);
    await this.prisma.lesson.delete({ where: { id: lessonId } });
    return { deleted: true, id: lessonId };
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
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: actor.userId, courseId } },
      select: { id: true, completedAt: true },
    });
    if (!enrollment) {
      throw new AppException({
        code: 'ENROLLMENT_REQUIRED',
        title: 'Enrollment Required',
        detail: 'You must be enrolled in this course before recording lesson progress.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const now = new Date();
    const isCompletedNow = dto.completionPercent >= 90;

    return this.prisma.$transaction(async (tx) => {
      const existingProgress = await tx.lessonProgress.findUnique({
        where: { userId_lessonId: { userId: actor.userId, lessonId } },
        select: { isCompleted: true, completedAt: true, completionPercent: true },
      });
      const keepCompleted = Boolean(existingProgress?.isCompleted);
      const nextIsCompleted = keepCompleted || isCompletedNow;
      const nextCompletionPercent = keepCompleted
        ? Math.max(existingProgress?.completionPercent ?? 0, dto.completionPercent)
        : dto.completionPercent;
      const nextCompletedAt = keepCompleted
        ? (existingProgress?.completedAt ?? now)
        : isCompletedNow
          ? now
          : null;

      const progress = await tx.lessonProgress.upsert({
        where: { userId_lessonId: { userId: actor.userId, lessonId } },
        update: {
          watchedSeconds: dto.watchedSeconds,
          lastPositionSeconds: dto.lastPositionSeconds,
          completionPercent: nextCompletionPercent,
          isCompleted: nextIsCompleted,
          completedAt: nextCompletedAt,
        },
        create: {
          userId: actor.userId,
          lessonId,
          watchedSeconds: dto.watchedSeconds,
          lastPositionSeconds: dto.lastPositionSeconds,
          completionPercent: dto.completionPercent,
          isCompleted: isCompletedNow,
          completedAt: isCompletedNow ? now : null,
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
          lastAccessedAt: now,
          ...(coursePct >= 100
            ? { completedAt: enrollment.completedAt ?? now }
            : { completedAt: null }),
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
