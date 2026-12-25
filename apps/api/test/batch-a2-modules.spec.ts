import {
  AccountTierCode,
  BookingStatus,
  FxboAccountStatus,
  FxboAccountType,
  KycStatus,
  LoyaltyEventType,
  PortalType,
  PublishStatus,
  QuestionType,
  QuizAttemptStatus,
  ReviewStatus,
  SecuritySeverity,
  ThemeMode,
  TierSource,
  TradingAccountSubtype,
  TradingToolType,
  UserStatus,
} from '@prisma/client';
import { CryptoService } from '../src/common/crypto/crypto.service';
import type { AuthenticatedUser } from '../src/modules/auth/interfaces/auth-user.interface';
import { BackupsService } from '../src/modules/backups/backups.service';
import { EngagementService } from '../src/modules/engagement/engagement.service';
import { MockFxBackOfficeAdapter } from '../src/modules/fxbo-integration/adapters/mock-fxbo.adapter';
import { MockFxboClientApiAdapter } from '../src/modules/fxbo-integration/adapters/mock-fxbo-client-api.adapter';
import { MockFxboRestAdapter } from '../src/modules/fxbo-integration/adapters/mock-fxbo-rest.adapter';
import { FxboIntegrationService } from '../src/modules/fxbo-integration/fxbo-integration.service';
import { FxboCircuitBreaker } from '../src/modules/fxbo-integration/resilience/circuit-breaker';
import { IsolatedKycStorageAdapter } from '../src/modules/kyc/adapters/kyc-storage.adapter';
import { KycService } from '../src/modules/kyc/kyc.service';
import { QuizzesService } from '../src/modules/quizzes/quizzes.service';
import { ReviewsService } from '../src/modules/reviews/reviews.service';
import { validateSupportAttachmentBuffer } from '../src/modules/support/support.service';
import { SandboxCuratedMarketInsightsAdapter } from '../src/modules/trading-tools/adapters/market-insights.adapter';
import { TradingToolsService } from '../src/modules/trading-tools/trading-tools.service';

describe('Batch A2 — Quizzes Essay Grading, Reviews, Tools, Backups, Dual FXBO, KYC, Support & Engagement', () => {
  const secret = 'batch_a2_unit_test_secret_at_least_32_characters';

  const makeActor = (overrides?: Partial<AuthenticatedUser>): AuthenticatedUser => ({
    userId: 'user-1',
    academyId: 'INF-2026-0001',
    sessionId: 'sess-1',
    portalType: PortalType.CLIENTS,
    roleCode: 'STUDENT',
    permissions: [],
    accountTierCode: AccountTierCode.LIVE_CLIENT,
    tierRank: 3,
    status: UserStatus.ACTIVE,
    preferredTheme: ThemeMode.DARK,
    mfaEnabled: false,
    mfaVerified: false,
    requireMfa: false,
    recommendMfa: false,
    ...overrides,
  });

  describe('QuizzesService — Essay Manual Grading & Deferred Certificate Issuance', () => {
    it('places attempt with ESSAY question in PENDING_MANUAL_REVIEW without issuing certificate until graded', async () => {
      const issueIfEligible = jest.fn().mockResolvedValue({
        id: 'cert-1',
        serialCode: 'INFX-2026-CERT01',
      });

      const attemptStore: Record<string, any> = {
        id: 'att-essay-1',
        quizId: 'quiz-1',
        userId: 'student-1',
        status: QuizAttemptStatus.IN_PROGRESS,
        deadlineAt: new Date(Date.now() + 60_000),
        answers: [] as any[],
        quiz: {
          id: 'quiz-1',
          courseId: 'course-1',
          passScorePercent: 70,
          questions: [
            {
              id: 'q-mcq',
              questionType: QuestionType.MCQ,
              points: 10,
              options: [
                { id: 'opt-ok', isCorrect: true },
                { id: 'opt-bad', isCorrect: false },
              ],
            },
            {
              id: 'q-essay',
              questionType: QuestionType.ESSAY,
              points: 10,
              options: [],
            },
          ],
        },
      };

      const prisma: Record<string, any> = {
        course: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'course-1',
            instructor: { userId: 'inst-user-1' },
          }),
        },
        quizAttempt: {
          findUnique: jest.fn(async () => ({
            ...attemptStore,
            quiz: { ...attemptStore.quiz },
            answers: [...attemptStore.answers],
          })),
          update: jest.fn(async ({ data }: any) => {
            Object.assign(attemptStore, data);
            return attemptStore;
          }),
        },
        quizAnswer: {
          deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
          createMany: jest.fn(async ({ data }: any) => {
            attemptStore.answers = data;
            return { count: data.length };
          }),
          upsert: jest.fn().mockResolvedValue({}),
        },
        $transaction: jest.fn(async (cb: (tx: any) => Promise<any>) => cb(prisma)),
      };

      const auditLog = { record: jest.fn().mockResolvedValue(undefined) };
      const service = new QuizzesService(prisma as any, { issueIfEligible } as any, auditLog as any);

      const submitResult = await service.submitAttempt(
        'att-essay-1',
        {
          answers: [
            { questionId: 'q-mcq', selectedOptionIds: ['opt-ok'] },
            {
              questionId: 'q-essay',
              essayResponse: 'Risk-reward ratio preserves drawdown bounds across volatile sessions.',
            },
          ],
        },
        makeActor({ userId: 'student-1' }),
      );

      expect(submitResult.status).toBe(QuizAttemptStatus.PENDING_MANUAL_REVIEW);
      expect(submitResult.awaitingManualReview).toBe(true);
      expect(submitResult.scorePercent).toBeNull();
      expect(submitResult.passed).toBeNull();
      expect(issueIfEligible).not.toHaveBeenCalled();

      // Now instructor grades essay on Instructors portal.
      const gradeResult = await service.gradeAttemptEssays(
        'att-essay-1',
        {
          grades: [
            {
              questionId: 'q-essay',
              awardedPoints: 8,
              instructorFeedback: 'Strong structured risk management explanation.',
            },
          ],
        },
        makeActor({
          userId: 'inst-user-1',
          portalType: PortalType.INSTRUCTORS,
          roleCode: 'INSTRUCTOR',
        }),
      );

      expect(gradeResult.status).toBe(QuizAttemptStatus.SUBMITTED);
      expect(gradeResult.earnedPoints).toBe(18);
      expect(gradeResult.totalPoints).toBe(20);
      expect(gradeResult.scorePercent).toBe(90);
      expect(gradeResult.passed).toBe(true);
      expect(issueIfEligible).toHaveBeenCalledWith('student-1', 'course-1');
      expect(gradeResult.certificate?.serialCode).toBe('INFX-2026-CERT01');
    });
  });

  describe('ReviewsService — Enrollment/Booking Guard, Duplicate Prevention & Moderation Visibility', () => {
    it('enforces enrollment & prevents duplicate course review and duplicate instructor rating', async () => {
      const courseReviews: Array<{ courseId: string; studentUserId: string }> = [];
      const instructorRatings: Array<{ instructorId: string; studentUserId: string; liveSessionId?: string }> = [];

      const prisma = {
        enrollment: {
          findUnique: jest.fn().mockResolvedValue({ id: 'enr-1' }),
        },
        courseReview: {
          findUnique: jest.fn(async ({ where }: any) => {
            const found = courseReviews.find(
              (r) =>
                r.courseId === where.courseId_studentUserId.courseId &&
                r.studentUserId === where.courseId_studentUserId.studentUserId,
            );
            return found ?? null;
          }),
          create: jest.fn(async ({ data }: any) => {
            courseReviews.push({ courseId: data.courseId, studentUserId: data.studentUserId });
            return { id: 'cr-1', ...data };
          }),
        },
        liveSession: {
          findUnique: jest.fn().mockResolvedValue({ id: 'ls-1', instructorId: 'inst-1' }),
        },
        sessionBooking: {
          findUnique: jest.fn().mockResolvedValue({ id: 'bk-1', status: BookingStatus.ATTENDED }),
        },
        instructorRating: {
          findFirst: jest.fn(async ({ where }: any) => {
            const found = instructorRatings.find(
              (r) =>
                r.instructorId === where.instructorId &&
                r.studentUserId === where.studentUserId &&
                r.liveSessionId === where.liveSessionId,
            );
            return found ?? null;
          }),
          create: jest.fn(async ({ data }: any) => {
            instructorRatings.push({
              instructorId: data.instructorId,
              studentUserId: data.studentUserId,
              liveSessionId: data.liveSessionId,
            });
            return { id: 'ir-1', ...data };
          }),
          findMany: jest.fn().mockResolvedValue([]),
          count: jest.fn().mockResolvedValue(0),
          aggregate: jest.fn().mockResolvedValue({ _avg: { rating: 4.8 } }),
        },
        instructor: {
          findUnique: jest.fn().mockResolvedValue({ id: 'inst-1' }),
        },
      };

      const service = new ReviewsService(prisma as any, { record: jest.fn() } as any);
      const student = makeActor({ userId: 'student-1' });

      const firstReview = await service.createCourseReview(
        'course-1',
        { rating: 5, comment: 'Clear practical execution steps.' },
        student,
      );
      expect(firstReview.status).toBe(ReviewStatus.PENDING);

      await expect(
        service.createCourseReview('course-1', { rating: 4 }, student),
      ).rejects.toMatchObject({ status: 409 });

      const firstRating = await service.createInstructorRating(
        'inst-1',
        { rating: 5, liveSessionId: 'ls-1', comment: 'Great live session Q&A.' },
        student,
      );
      expect(firstRating.status).toBe(ReviewStatus.PENDING);

      await expect(
        service.createInstructorRating('inst-1', { rating: 5, liveSessionId: 'ls-1' }, student),
      ).rejects.toMatchObject({ status: 409 });

      await service.listMyInstructorApprovedRatings(
        makeActor({ userId: 'inst-user-1', portalType: PortalType.INSTRUCTORS, roleCode: 'INSTRUCTOR' }),
        { page: 1, limit: 20, sortOrder: 'desc' },
      );

      expect(prisma.instructorRating.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { instructorId: 'inst-1', status: ReviewStatus.APPROVED },
        }),
      );
    });
  });

  describe('TradingToolsService — Opt-in Calculation Persistence', () => {
    it('calculates pip/margin without writing DB logs when save is false, and saves only when save=true', async () => {
      const createLog = jest.fn(async ({ data }: any) => ({ id: 'calc-log-1', ...data }));
      const prisma = {
        tradingToolCalculationLog: {
          create: createLog,
        },
      };
      const redis = {
        getJson: jest.fn().mockResolvedValue(null),
        setJson: jest.fn().mockResolvedValue(undefined),
      };

      const service = new TradingToolsService(
        prisma as any,
        redis as any,
        new SandboxCuratedMarketInsightsAdapter(),
      );
      const client = makeActor({ userId: 'client-1' });

      const unsaved = await service.calculatePipValue(
        { symbol: 'EURUSD', lotSize: 1, accountCurrency: 'USD' },
        client,
      );
      expect(unsaved.saved).toBe(false);
      expect(unsaved.savedLogId).toBeNull();
      expect(unsaved.outputs.pipValueAccountCurrency).toBe(10);
      expect(createLog).not.toHaveBeenCalled();

      const savedMargin = await service.calculateMargin(
        {
          symbol: 'EURUSD',
          lotSize: 1,
          leverage: 100,
          entryPrice: 1.08,
          accountCurrency: 'USD',
          save: true,
          note: 'Standard lot benchmark',
        },
        client,
      );

      expect(savedMargin.saved).toBe(true);
      expect(savedMargin.savedLogId).toBe('calc-log-1');
      expect(savedMargin.outputs.requiredMargin).toBe(1080);
      expect(createLog).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'client-1',
            toolType: TradingToolType.MARGIN_CALCULATOR,
            symbol: 'EURUSD',
          }),
        }),
      );
    });
  });

  describe('BackupsService — Step-Up TOTP & SUPER_ADMIN Enforcement', () => {
    it('blocks restore without SUPER_ADMIN or valid 6-digit TOTP, and audits CRITICAL restore on valid step-up', async () => {
      const verifyStepUpTotp = jest
        .fn()
        .mockRejectedValueOnce(new Error('INVALID_TOTP'))
        .mockResolvedValueOnce(true);
      const enqueue = jest.fn().mockResolvedValue({ jobId: 'bk-job-1', queue: 'backups' });
      const auditRecord = jest.fn().mockResolvedValue(undefined);
      const backupCreate = jest.fn(async ({ data }: any) => ({ id: 'bk-restore-1', ...data }));

      const prisma = {
        backupJob: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'bk-source-1',
            status: 'SUCCEEDED',
            checksumSha256: 'abc123',
            encrypted: true,
          }),
          create: backupCreate,
        },
      };

      const service = new BackupsService(
        prisma as any,
        { enqueue, registerProcessor: jest.fn() } as any,
        { verifyStepUpTotp } as any,
        { encryptSecret: (v: string) => v } as any,
        { record: auditRecord } as any,
        { log: jest.fn(), warn: jest.fn(), error: jest.fn() } as any,
        { get: () => true } as any,
        { putPrivateObject: jest.fn() } as any,
      );

      const nonSuperAdmin = makeActor({
        userId: 'mgr-1',
        portalType: PortalType.ADMINISTRATION,
        roleCode: 'ACADEMY_MANAGER',
      });

      // Ensure source backup job fixture carries jobType BACKUP.
      prisma.backupJob.findUnique.mockResolvedValue({
        id: 'bk-source-1',
        jobType: 'BACKUP',
        status: 'SUCCEEDED',
        checksumSha256: 'abc123',
        encrypted: true,
      });

      await expect(
        service.requestRestore(
          {
            sourceBackupJobId: 'bk-source-1',
            totpCode: '123456',
            reason: 'Quarterly disaster recovery verification',
          },
          'RESTORE',
          nonSuperAdmin,
        ),
      ).rejects.toMatchObject({ status: 403 });

      const superAdmin = makeActor({
        userId: 'sa-1',
        portalType: PortalType.ADMINISTRATION,
        roleCode: 'SUPER_ADMIN',
        mfaEnabled: true,
        mfaVerified: true,
      });

      await expect(
        service.requestRestore(
          {
            sourceBackupJobId: 'bk-source-1',
            totpCode: '000000',
            reason: 'Quarterly disaster recovery verification',
          },
          'RESTORE',
          superAdmin,
        ),
      ).rejects.toThrow('INVALID_TOTP');
      expect(backupCreate).not.toHaveBeenCalled();

      const res = await service.requestRestore(
        {
          sourceBackupJobId: 'bk-source-1',
          totpCode: '654321',
          reason: 'Quarterly disaster recovery verification',
        },
        'RESTORE',
        superAdmin,
      );

      expect(res.job.id).toBe('bk-restore-1');
      expect(backupCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            stepUpMfaVerifiedAt: expect.any(Date),
            targetSourceJobId: 'bk-source-1',
          }),
        }),
      );
      expect(auditRecord).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'BACKUP_RESTORE_REQUESTED',
          severity: SecuritySeverity.CRITICAL,
        }),
      );
    });
  });

  describe('Dual FXBO Adapters & KycService — Account Subtype & Manual Lock Compliance', () => {
    it('syncs ECN/KYC from MockFxboRestAdapter and enforces manualEditLocked in KycService', async () => {
      const sharedStore = new MockFxBackOfficeAdapter(secret);
      const restAdapter = new MockFxboRestAdapter(sharedStore);
      const clientApiAdapter = new MockFxboClientApiAdapter(sharedStore);

      const userState = {
        id: 'client-1',
        academyId: 'INF-2026-0001',
        email: 'trader.ecn@infinox-local.test',
        fullName: 'ECN Trader',
        preferredLocale: 'ar',
        tierSource: TierSource.SYSTEM_DEFAULT,
        tierOverrideExpiresAt: null,
        emailVerifiedAt: new Date(),
        status: UserStatus.ACTIVE,
        accountTier: { code: AccountTierCode.ACADEMY_FREE as AccountTierCode },
      };

      const fxboLinks = new Map<string, any>();
      const kycRecords = new Map<string, any>();

      const prisma = {
        user: {
          findUniqueOrThrow: jest.fn(async () => userState),
          update: jest.fn(async ({ data }: any) => {
            if (data.accountTierId) {
              userState.accountTier.code = AccountTierCode.VIP_CLIENT;
            }
            return userState;
          }),
        },
        accountTier: {
          findUniqueOrThrow: jest.fn(async ({ where }: any) => ({
            id: `tier-${where.code}`,
            code: where.code,
          })),
        },
        fxboLink: {
          findUnique: jest.fn(async ({ where }: any) => fxboLinks.get(where.userId) ?? null),
          upsert: jest.fn(async ({ where, create, update }: any) => {
            const existing = fxboLinks.get(where.userId);
            const next = existing ? { ...existing, ...update } : { id: 'link-1', ...create };
            fxboLinks.set(where.userId, next);
            return next;
          }),
          update: jest.fn(async ({ data }: any) => {
            const existing = fxboLinks.get('client-1');
            const next = { ...existing, ...data };
            fxboLinks.set('client-1', next);
            return next;
          }),
        },
        kycRecord: {
          findUnique: jest.fn(async ({ where }: any) => kycRecords.get(where.userId) ?? null),
          create: jest.fn(async ({ data }: any) => {
            const rec = { id: 'kyc-1', manualEditLocked: true, ...data, updatedAt: new Date() };
            kycRecords.set(data.userId, rec);
            return rec;
          }),
          update: jest.fn(async ({ where, data }: any) => {
            const rec = kycRecords.get(where.userId ?? 'client-1');
            const next = { ...rec, ...data, updatedAt: new Date() };
            kycRecords.set(next.userId, next);
            return next;
          }),
        },
      };

      const crypto = new CryptoService({
        get: (key: string) =>
          key === 'HASH_PEPPER_SECRET'
            ? secret
            : key === 'MFA_ENCRYPTION_KEY_HEX'
              ? 'b'.repeat(64)
              : '',
      } as any);

      const fxboConfig = {
        get: (key: string) => {
          const map: Record<string, unknown> = {
            FXBO_WEBHOOK_SECRET: secret,
            HASH_PEPPER_SECRET: secret,
            FXBO_SSO_REDIRECT_URI: 'http://localhost:3000/api/fxbo/sso/callback',
          };
          return map[key];
        },
      };

      const fxboService = new FxboIntegrationService(
        sharedStore,
        new FxboCircuitBreaker(3, 1000, 1),
        { enqueue: jest.fn() } as any,
        prisma as any,
        { getClient: () => ({ get: jest.fn(), set: jest.fn(), del: jest.fn() }) } as any,
        crypto,
        { record: jest.fn().mockResolvedValue(undefined) } as any,
        { issueVerifiedSsoSession: jest.fn() } as any,
        { log: jest.fn(), warn: jest.fn(), error: jest.fn() } as any,
        fxboConfig as any,
        restAdapter,
        clientApiAdapter,
        new FxboCircuitBreaker(3, 1000, 1),
        new FxboCircuitBreaker(3, 1000, 1),
      );

      fxboLinks.set('client-1', {
        id: 'link-1',
        userId: 'client-1',
        fxboClientId: 'FXBO-MOCK-ECN-3001',
        accountType: FxboAccountType.NONE,
        tradingAccountType: TradingAccountSubtype.DEMO,
        accountStatus: FxboAccountStatus.UNLINKED,
      });

      await fxboService.syncClientByUserId('client-1');
      const statusResult = await fxboService.getMyStatus(makeActor({ userId: 'client-1' }));
      expect(statusResult.link?.tradingAccountType).toBe(TradingAccountSubtype.ECN);
      expect(statusResult.tier.code).toBe(AccountTierCode.VIP_CLIENT);
      expect(statusResult.link?.kycSyncStatus).toBe(KycStatus.VERIFIED);

      const kycStorage = new IsolatedKycStorageAdapter('sandbox_isolated', 'private/kyc');
      const kycService = new KycService(
        prisma as any,
        { record: jest.fn().mockResolvedValue(undefined) } as any,
        fxboService,
        kycStorage,
      );

      // Lock manualEditLocked=false to simulate compliance hold; FXBO overwrite must be rejected.
      kycRecords.set('client-1', {
        ...kycRecords.get('client-1'),
        manualEditLocked: false,
      });

      await expect(
        kycService.syncKycByUserId('client-1', makeActor({ userId: 'client-1' })),
      ).rejects.toMatchObject({ status: 409 });

      const adminStatus = await fxboService.getAdminStatus();
      expect(adminStatus.restApi).toBeDefined();
      expect(adminStatus.clientApi).toBeDefined();
      expect(JSON.stringify(adminStatus)).not.toContain(secret);
    });
  });

  describe('Support Attachment Magic Bytes & Engagement Idempotent Loyalty Ledger', () => {
    it('accepts genuine PDF and PNG attachments while rejecting spoofed binary payloads', () => {
      const validPdf = Buffer.from('%PDF-1.7\n%INBOX\n%%EOF').toString('base64');
      const validPng = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
      ]).toString('base64');
      const exeSpoofedAsPdf = Buffer.from('MZ\x90\x00spoofed-binary').toString('base64');

      expect(
        validateSupportAttachmentBuffer('statement.pdf', 'application/pdf', validPdf).extension,
      ).toBe('.pdf');
      expect(
        validateSupportAttachmentBuffer('chart.png', 'image/png', validPng).sanitizedFilename,
      ).toBe('chart.png');
      expect(() =>
        validateSupportAttachmentBuffer('payload.pdf', 'application/pdf', exeSpoofedAsPdf),
      ).toThrow();
    });

    it('awards loyalty points idempotently without duplicating the same lesson/course event', async () => {
      const ledgerRows: Array<{
        id: string;
        userId: string;
        eventType: LoyaltyEventType;
        pointsDelta: number;
        balanceAfter: number;
        referenceType: string | null;
        referenceId: string | null;
      }> = [];

      const prisma: Record<string, any> = {
        loyaltySetting: {
          upsert: jest.fn().mockResolvedValue({
            id: 'ls-default',
            key: 'DEFAULT',
            isEnabled: true,
            contestsEnabled: false,
            pointsPerLesson: 10,
            pointsPerQuizPass: 25,
            pointsPerCourseComplete: 100,
          }),
        },
        loyaltyPointLedger: {
          findFirst: jest.fn(async ({ where }: any) => {
            return (
              ledgerRows.find(
                (r) =>
                  r.userId === where.userId &&
                  r.eventType === where.eventType &&
                  r.referenceType === where.referenceType &&
                  r.referenceId === where.referenceId,
              ) ?? null
            );
          }),
          aggregate: jest.fn(async ({ where }: any) => {
            const sum = ledgerRows
              .filter((r) => r.userId === where.userId)
              .reduce((acc, r) => acc + r.pointsDelta, 0);
            return { _sum: { pointsDelta: sum } };
          }),
          create: jest.fn(async ({ data }: any) => {
            const row = { id: `lpl-${ledgerRows.length + 1}`, ...data };
            ledgerRows.push(row);
            return row;
          }),
        },
        $transaction: jest.fn(async (cb: (tx: any) => Promise<any>) => cb(prisma)),
      };

      const engagement = new EngagementService(
        prisma as any,
        { record: jest.fn().mockResolvedValue(undefined) } as any,
      );

      const first = await engagement.awardLoyaltyPoints({
        userId: 'client-1',
        eventType: LoyaltyEventType.LESSON_COMPLETED,
        pointsDelta: 10,
        referenceType: 'lesson',
        referenceId: 'lesson-101',
      });
      const second = await engagement.awardLoyaltyPoints({
        userId: 'client-1',
        eventType: LoyaltyEventType.LESSON_COMPLETED,
        pointsDelta: 10,
        referenceType: 'lesson',
        referenceId: 'lesson-101',
      });

      expect(first.awarded).toBe(true);
      expect(second.awarded).toBe(false);
      expect(second.reason).toBe('DUPLICATE_EVENT');
      expect(ledgerRows).toHaveLength(1);
    });
  });
});
