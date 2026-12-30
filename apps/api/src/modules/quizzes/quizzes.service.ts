import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import {
  PortalType,
  Prisma,
  PublishStatus,
  QuestionType,
  QuizAttemptStatus,
  SecuritySeverity,
} from '@prisma/client';
import { randomInt } from 'node:crypto';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { CertificatesService } from '../certificates/certificates.service';
import type {
  CreateQuestionDto,
  CreateQuizDto,
  GradeAttemptEssaysDto,
  ListPendingReviewQueryDto,
  SubmitQuizAttemptDto,
} from './dto/quizzes.dto';

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

@Injectable()
export class QuizzesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly certificatesService: CertificatesService,
    @Optional() private readonly auditLog?: AuditLogService,
  ) {}

  private async assertQuizWriteOwnership(courseId: string, actor: AuthenticatedUser) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: { instructor: true },
    });
    if (!course) {
      throw new AppException({
        code: 'COURSE_NOT_FOUND',
        title: 'Course Not Found',
        detail: 'Associated course does not exist.',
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
        detail: 'Instructors can only manage or grade quizzes for their own courses.',
        status: HttpStatus.FORBIDDEN,
      });
    }
    return course;
  }

  async createQuiz(dto: CreateQuizDto, actor: AuthenticatedUser) {
    await this.assertQuizWriteOwnership(dto.courseId, actor);
    return this.prisma.quiz.create({
      data: {
        courseId: dto.courseId,
        moduleId: dto.moduleId ?? null,
        titleAr: dto.titleAr,
        titleEn: dto.titleEn,
        descriptionAr: dto.descriptionAr ?? null,
        descriptionEn: dto.descriptionEn ?? null,
        durationMinutes: dto.durationMinutes,
        passScorePercent: dto.passScorePercent,
        maxAttempts: dto.maxAttempts ?? 3,
        shuffleQuestions: dto.shuffleQuestions ?? true,
        shuffleOptions: dto.shuffleOptions ?? true,
        showExplanationsAfter: dto.showExplanationsAfter ?? true,
        publishStatus: dto.publishStatus ?? PublishStatus.DRAFT,
      },
    });
  }

  async addQuestion(quizId: string, dto: CreateQuestionDto, actor: AuthenticatedUser) {
    const quiz = await this.prisma.quiz.findUnique({ where: { id: quizId } });
    if (!quiz) {
      throw new AppException({
        code: 'QUIZ_NOT_FOUND',
        title: 'Quiz Not Found',
        detail: 'The requested quiz does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    await this.assertQuizWriteOwnership(quiz.courseId, actor);

    const isEssay = dto.questionType === QuestionType.ESSAY;
    const options = dto.options ?? [];

    if (!isEssay) {
      if (options.length < 2) {
        throw new AppException({
          code: 'QUIZ_QUESTION_INVALID',
          title: 'Invalid Question',
          detail: 'Choice and True/False questions require at least 2 options.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
      const hasCorrect = options.some((opt) => opt.isCorrect);
      if (!hasCorrect) {
        throw new AppException({
          code: 'QUIZ_QUESTION_INVALID',
          title: 'Invalid Question',
          detail: 'At least one option must be marked as correct.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
    }

    return this.prisma.question.create({
      data: {
        quizId,
        sortOrder: dto.sortOrder,
        questionType: dto.questionType,
        promptAr: dto.promptAr,
        promptEn: dto.promptEn,
        explanationAr: dto.explanationAr ?? null,
        explanationEn: dto.explanationEn ?? null,
        points: dto.points,
        ...(isEssay || options.length === 0
          ? {}
          : {
              options: {
                create: options.map((opt) => ({
                  sortOrder: opt.sortOrder,
                  labelAr: opt.labelAr,
                  labelEn: opt.labelEn,
                  isCorrect: opt.isCorrect,
                })),
              },
            }),
      },
      include: { options: true },
    });
  }

  async startAttempt(quizId: string, actor: AuthenticatedUser) {
    const [quiz, user] = await Promise.all([
      this.prisma.quiz.findUnique({
        where: { id: quizId },
        include: {
          questions: {
            include: {
              options: {
                select: { id: true, sortOrder: true, labelAr: true, labelEn: true },
                orderBy: { sortOrder: 'asc' },
              },
            },
            orderBy: { sortOrder: 'asc' },
          },
        },
      }),
      this.prisma.user.findUniqueOrThrow({
        where: { id: actor.userId },
        include: { accountTier: { include: { entitlement: true } } },
      }),
    ]);

    if (!quiz || quiz.publishStatus !== PublishStatus.PUBLISHED) {
      throw new AppException({
        code: 'QUIZ_NOT_FOUND',
        title: 'Quiz Unavailable',
        detail: 'The requested quiz is not available.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: actor.userId, courseId: quiz.courseId } },
      select: { id: true },
    });
    if (!enrollment) {
      throw new AppException({
        code: 'ENROLLMENT_REQUIRED',
        title: 'Enrollment Required',
        detail: 'You must be enrolled in this course before starting this quiz.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const tierMaxAttempts = user.accountTier.entitlement?.quizMaxAttempts ?? null;
    const effectiveMaxAttempts =
      tierMaxAttempts !== null && quiz.maxAttempts !== null
        ? Math.min(tierMaxAttempts, quiz.maxAttempts)
        : (tierMaxAttempts ?? quiz.maxAttempts);

    const existingAttempts = await this.prisma.quizAttempt.findMany({
      where: { quizId, userId: actor.userId },
      orderBy: { attemptNumber: 'desc' },
    });

    if (effectiveMaxAttempts !== null && existingAttempts.length >= effectiveMaxAttempts) {
      throw new AppException({
        code: 'QUIZ_ATTEMPTS_EXHAUSTED',
        title: 'Attempt Limit Reached',
        detail: `You have reached the maximum allowed attempts (${effectiveMaxAttempts}) for this quiz.`,
        status: HttpStatus.CONFLICT,
      });
    }

    const cooldownHours = user.accountTier.entitlement?.quizCooldownHours ?? 0;
    const lastAttempt = existingAttempts[0];
    if (
      cooldownHours > 0 &&
      lastAttempt &&
      lastAttempt.status !== QuizAttemptStatus.IN_PROGRESS &&
      lastAttempt.passed === false
    ) {
      const referenceTime = lastAttempt.submittedAt ?? lastAttempt.startedAt;
      if (referenceTime && Date.now() < referenceTime.getTime() + cooldownHours * 60 * 60 * 1000) {
        throw new AppException({
          code: 'QUIZ_COOLDOWN_ACTIVE',
          title: 'Cooldown Active',
          detail: `Please wait ${cooldownHours} hours after your last failed attempt before retrying.`,
          status: HttpStatus.TOO_MANY_REQUESTS,
        });
      }
    }

    const nextAttemptNumber = (existingAttempts[0]?.attemptNumber ?? 0) + 1;
    const startedAt = new Date();
    const deadlineAt = new Date(startedAt.getTime() + quiz.durationMinutes * 60 * 1000);

    const attempt = await this.prisma.quizAttempt.create({
      data: {
        quizId,
        userId: actor.userId,
        attemptNumber: nextAttemptNumber,
        status: QuizAttemptStatus.IN_PROGRESS,
        startedAt,
        deadlineAt,
      },
    });

    const questions = quiz.shuffleQuestions ? shuffleArray(quiz.questions) : quiz.questions;

    return {
      attemptId: attempt.id,
      attemptNumber: attempt.attemptNumber,
      startedAt: startedAt.toISOString(),
      deadlineAt: deadlineAt.toISOString(),
      durationMinutes: quiz.durationMinutes,
      passScorePercent: quiz.passScorePercent,
      questions: questions.map((q) => ({
        id: q.id,
        questionType: q.questionType,
        promptAr: q.promptAr,
        promptEn: q.promptEn,
        points: q.points,
        options:
          q.questionType === QuestionType.ESSAY
            ? []
            : quiz.shuffleOptions
              ? shuffleArray(q.options)
              : q.options,
      })),
    };
  }

  async submitAttempt(attemptId: string, dto: SubmitQuizAttemptDto, actor: AuthenticatedUser) {
    const attempt = await this.prisma.quizAttempt.findUnique({
      where: { id: attemptId },
      include: {
        quiz: {
          include: {
            questions: {
              include: { options: true },
            },
          },
        },
      },
    });

    if (!attempt || attempt.userId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Attempt Not Found',
        detail: 'You can only submit your own quiz attempt.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    if (attempt.status !== QuizAttemptStatus.IN_PROGRESS) {
      throw new AppException({
        code: 'QUIZ_ALREADY_SUBMITTED',
        title: 'Attempt Closed',
        detail: 'This quiz attempt has already been submitted or closed.',
        status: HttpStatus.CONFLICT,
      });
    }

    const now = new Date();
    const isTimedOut = now.getTime() > attempt.deadlineAt.getTime();
    if (isTimedOut) {
      await this.prisma.quizAttempt.updateMany({
        where: { id: attempt.id, status: QuizAttemptStatus.IN_PROGRESS },
        data: { status: QuizAttemptStatus.TIMED_OUT, submittedAt: now, passed: false },
      });
      throw new AppException({
        code: 'QUIZ_TIME_EXPIRED',
        title: 'Quiz Time Expired',
        detail: 'The server-enforced deadline for this attempt has passed.',
        status: HttpStatus.CONFLICT,
      });
    }

    const answerMap = new Map(dto.answers.map((a) => [a.questionId, a]));

    let totalPoints = 0;
    let earnedPoints = 0;
    let containsEssayQuestions = false;
    const answerRows: Array<{
      attemptId: string;
      questionId: string;
      selectedOptionIds: string[];
      essayResponse: string | null;
      isCorrect: boolean | null;
      awardedPoints: number;
    }> = [];

    for (const q of attempt.quiz.questions) {
      totalPoints += q.points;
      const submitted = answerMap.get(q.id);

      if (q.questionType === QuestionType.ESSAY) {
        containsEssayQuestions = true;
        const essayText =
          typeof submitted?.essayResponse === 'string'
            ? submitted.essayResponse.trim().slice(0, 10000)
            : '';

        answerRows.push({
          attemptId: attempt.id,
          questionId: q.id,
          selectedOptionIds: [],
          essayResponse: essayText || null,
          isCorrect: null,
          awardedPoints: 0,
        });
        continue;
      }

      const correctIds = q.options.filter((o) => o.isCorrect).map((o) => o.id).sort();
      const selectedIds = [...new Set(submitted?.selectedOptionIds ?? [])].sort();
      const isCorrect =
        correctIds.length === selectedIds.length &&
        correctIds.every((id, idx) => id === selectedIds[idx]);
      const awardedPoints = isCorrect ? q.points : 0;
      earnedPoints += awardedPoints;

      answerRows.push({
        attemptId: attempt.id,
        questionId: q.id,
        selectedOptionIds: selectedIds,
        essayResponse: null,
        isCorrect,
        awardedPoints,
      });
    }

    const scorePercent = containsEssayQuestions
      ? null
      : totalPoints > 0
        ? Math.round((earnedPoints / totalPoints) * 10000) / 100
        : 0;
    const passed = containsEssayQuestions
      ? null
      : (scorePercent ?? 0) >= attempt.quiz.passScorePercent;
    const nextStatus = containsEssayQuestions
      ? QuizAttemptStatus.PENDING_MANUAL_REVIEW
      : QuizAttemptStatus.SUBMITTED;

    const updatedAttempt = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.quizAttempt.updateMany({
        where: { id: attempt.id, status: QuizAttemptStatus.IN_PROGRESS },
        data: {
          status: nextStatus,
          submittedAt: now,
          earnedPoints,
          totalPoints,
          scorePercent,
          passed,
        },
      });
      if (claimed.count === 0) {
        throw new AppException({
          code: 'QUIZ_ALREADY_SUBMITTED',
          title: 'Attempt Closed',
          detail: 'This quiz attempt has already been submitted or closed.',
          status: HttpStatus.CONFLICT,
        });
      }

      await tx.quizAnswer.deleteMany({ where: { attemptId: attempt.id } });
      if (answerRows.length > 0) {
        await tx.quizAnswer.createMany({ data: answerRows });
      }
      return tx.quizAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    });

    // Certificates must NEVER auto-issue when essays are still awaiting manual instructor grading.
    let issuedCertificate = null;
    if (!containsEssayQuestions && passed) {
      issuedCertificate = await this.certificatesService.issueIfEligible(
        actor.userId,
        attempt.quiz.courseId,
      );
    }

    return {
      attemptId: updatedAttempt.id,
      status: updatedAttempt.status,
      awaitingManualReview: containsEssayQuestions,
      earnedPoints,
      totalPoints,
      scorePercent,
      passed,
      submittedAt: now.toISOString(),
      certificate: issuedCertificate
        ? { id: issuedCertificate.id, serialCode: issuedCertificate.serialCode }
        : null,
      explanations:
        !containsEssayQuestions && attempt.quiz.showExplanationsAfter
          ? attempt.quiz.questions.map((q) => ({
              questionId: q.id,
              explanationAr: q.explanationAr,
              explanationEn: q.explanationEn,
            }))
          : [],
    };
  }

  // ---------- Instructor Essay Grading Workflow ----------

  async listPendingReviewAttempts(actor: AuthenticatedUser, query: ListPendingReviewQueryDto) {
    const isAdminOrEditor =
      actor.portalType === PortalType.ADMINISTRATION &&
      (actor.roleCode === 'SUPER_ADMIN' ||
        actor.roleCode === 'ACADEMY_MANAGER' ||
        actor.roleCode === 'CONTENT_EDITOR');

    const where: Prisma.QuizAttemptWhereInput = {
      status: QuizAttemptStatus.PENDING_MANUAL_REVIEW,
      quiz: {
        ...(query.courseId ? { courseId: query.courseId } : {}),
        ...(query.quizId ? { id: query.quizId } : {}),
        ...(!isAdminOrEditor ? { course: { instructor: { userId: actor.userId } } } : {}),
      },
    };

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.quizAttempt.findMany({
        where,
        select: {
          id: true,
          attemptNumber: true,
          status: true,
          submittedAt: true,
          totalPoints: true,
          user: { select: { id: true, academyId: true, shortName: true } },
          quiz: {
            select: {
              id: true,
              titleAr: true,
              titleEn: true,
              passScorePercent: true,
              course: { select: { id: true, slug: true, titleAr: true, titleEn: true } },
            },
          },
        },
        orderBy: { submittedAt: 'asc' },
        skip,
        take: query.limit,
      }),
      this.prisma.quizAttempt.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async getAttemptForReview(attemptId: string, actor: AuthenticatedUser) {
    const attempt = await this.prisma.quizAttempt.findUnique({
      where: { id: attemptId },
      include: {
        user: { select: { id: true, academyId: true, fullName: true, shortName: true } },
        quiz: {
          include: {
            course: { select: { id: true, titleAr: true, titleEn: true } },
            questions: { orderBy: { sortOrder: 'asc' } },
          },
        },
        answers: true,
      },
    });

    if (!attempt) {
      throw new AppException({
        code: 'QUIZ_ATTEMPT_NOT_FOUND',
        title: 'Attempt Not Found',
        detail: 'The specified quiz attempt does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    await this.assertQuizWriteOwnership(attempt.quiz.courseId, actor);

    const answerByQuestionId = new Map(attempt.answers.map((a) => [a.questionId, a]));

    return {
      attemptId: attempt.id,
      status: attempt.status,
      submittedAt: attempt.submittedAt?.toISOString() ?? null,
      student: attempt.user,
      quiz: {
        id: attempt.quiz.id,
        titleAr: attempt.quiz.titleAr,
        titleEn: attempt.quiz.titleEn,
        passScorePercent: attempt.quiz.passScorePercent,
        course: attempt.quiz.course,
      },
      items: attempt.quiz.questions.map((q) => {
        const ans = answerByQuestionId.get(q.id);
        return {
          questionId: q.id,
          questionType: q.questionType,
          promptAr: q.promptAr,
          promptEn: q.promptEn,
          maxPoints: q.points,
          essayResponse: ans?.essayResponse ?? null,
          awardedPoints: ans?.awardedPoints ?? 0,
          instructorFeedback: ans?.instructorFeedback ?? null,
          gradedAt: ans?.gradedAt?.toISOString() ?? null,
        };
      }),
    };
  }

  async gradeAttemptEssays(
    attemptId: string,
    dto: GradeAttemptEssaysDto,
    actor: AuthenticatedUser,
  ) {
    const attempt = await this.prisma.quizAttempt.findUnique({
      where: { id: attemptId },
      include: {
        quiz: { include: { questions: true } },
        answers: true,
      },
    });

    if (!attempt) {
      throw new AppException({
        code: 'QUIZ_ATTEMPT_NOT_FOUND',
        title: 'Attempt Not Found',
        detail: 'Quiz attempt not found.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    await this.assertQuizWriteOwnership(attempt.quiz.courseId, actor);

    if (attempt.status !== QuizAttemptStatus.PENDING_MANUAL_REVIEW) {
      throw new AppException({
        code: 'QUIZ_ATTEMPT_NOT_PENDING_REVIEW',
        title: 'Not Pending Review',
        detail: 'Only attempts in PENDING_MANUAL_REVIEW can be graded manually.',
        status: HttpStatus.CONFLICT,
      });
    }

    const essayQuestions = attempt.quiz.questions.filter(
      (q) => q.questionType === QuestionType.ESSAY,
    );
    const gradeMap = new Map(dto.grades.map((g) => [g.questionId, g]));

    for (const eq of essayQuestions) {
      const grade = gradeMap.get(eq.id);
      if (!grade) {
        throw new AppException({
          code: 'MISSING_ESSAY_GRADE',
          title: 'Incomplete Essay Grading',
          detail: `Every essay question must be graded (missing questionId: ${eq.id}).`,
          status: HttpStatus.BAD_REQUEST,
        });
      }
      if (grade.awardedPoints < 0 || grade.awardedPoints > eq.points) {
        throw new AppException({
          code: 'INVALID_AWARDED_POINTS',
          title: 'Points Out Of Range',
          detail: `Awarded points for question ${eq.id} must be between 0 and ${eq.points}.`,
          status: HttpStatus.BAD_REQUEST,
        });
      }
    }

    const now = new Date();
    const answerByQuestionId = new Map(attempt.answers.map((a) => [a.questionId, a]));

    let totalPoints = 0;
    let earnedPoints = 0;

    for (const q of attempt.quiz.questions) {
      totalPoints += q.points;
      if (q.questionType === QuestionType.ESSAY) {
        earnedPoints += gradeMap.get(q.id)!.awardedPoints;
      } else {
        earnedPoints += answerByQuestionId.get(q.id)?.awardedPoints ?? 0;
      }
    }

    const scorePercent =
      totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 10000) / 100 : 0;
    const passed = scorePercent >= attempt.quiz.passScorePercent;

    const updated = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.quizAttempt.updateMany({
        where: { id: attempt.id, status: QuizAttemptStatus.PENDING_MANUAL_REVIEW },
        data: {
          status: QuizAttemptStatus.SUBMITTED,
          earnedPoints,
          totalPoints,
          scorePercent,
          passed,
        },
      });
      if (claimed.count === 0) {
        throw new AppException({
          code: 'QUIZ_ATTEMPT_NOT_PENDING_REVIEW',
          title: 'Not Pending Review',
          detail: 'Only attempts in PENDING_MANUAL_REVIEW can be graded manually.',
          status: HttpStatus.CONFLICT,
        });
      }

      for (const eq of essayQuestions) {
        const g = gradeMap.get(eq.id)!;
        const isPassPart = g.awardedPoints >= Math.ceil(eq.points * 0.5);
        await tx.quizAnswer.upsert({
          where: {
            attemptId_questionId: { attemptId: attempt.id, questionId: eq.id },
          },
          create: {
            attemptId: attempt.id,
            questionId: eq.id,
            selectedOptionIds: [],
            essayResponse: null,
            isCorrect: isPassPart,
            awardedPoints: g.awardedPoints,
            instructorFeedback: g.instructorFeedback?.trim() ?? null,
            gradedById: actor.userId,
            gradedAt: now,
          },
          update: {
            isCorrect: isPassPart,
            awardedPoints: g.awardedPoints,
            instructorFeedback: g.instructorFeedback?.trim() ?? null,
            gradedById: actor.userId,
            gradedAt: now,
          },
        });
      }

      return tx.quizAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    });

    if (this.auditLog) {
      await this.auditLog.record({
        actorId: actor.userId,
        actorRoleCode: actor.roleCode,
        action: 'QUIZ_ESSAY_GRADED',
        entityType: 'quiz_attempt',
        entityId: attempt.id,
        severity: SecuritySeverity.MEDIUM,
        metadata: {
          quizId: attempt.quizId,
          studentUserId: attempt.userId,
          earnedPoints,
          totalPoints,
          scorePercent,
          passed,
        },
      });
    }

    let issuedCertificate = null;
    if (passed) {
      issuedCertificate = await this.certificatesService.issueIfEligible(
        attempt.userId,
        attempt.quiz.courseId,
      );
    }

    return {
      attemptId: updated.id,
      status: updated.status,
      earnedPoints,
      totalPoints,
      scorePercent,
      passed,
      gradedAt: now.toISOString(),
      certificate: issuedCertificate
        ? { id: issuedCertificate.id, serialCode: issuedCertificate.serialCode }
        : null,
    };
  }
}
