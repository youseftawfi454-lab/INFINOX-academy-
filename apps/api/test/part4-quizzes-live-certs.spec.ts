import {
  AccountTierCode,
  BookingStatus,
  CertificateDisplayMode,
  LiveSessionStatus,
  PortalType,
  PublishStatus,
  QuizAttemptStatus,
  ThemeMode,
  UserStatus,
} from '@prisma/client';
import type { AuthenticatedUser } from '../src/modules/auth/interfaces/auth-user.interface';
import { MockStorageAdapter } from '../src/modules/books/adapters/storage.adapter';
import { BooksService } from '../src/modules/books/books.service';
import { CertificatesService } from '../src/modules/certificates/certificates.service';
import { MockMeetingProviderAdapter } from '../src/modules/live-sessions/adapters/meeting-provider.adapter';
import { LiveSessionsService } from '../src/modules/live-sessions/live-sessions.service';
import { QuizzesService } from '../src/modules/quizzes/quizzes.service';

describe('Part 4 — Books PDF Magic Bytes, Quizzes, Atomic Live Booking & Certificates', () => {
  const secret = 'part4_unit_test_secret_with_at_least_32_characters';

  const makeStudent = (userId: string, tierRank = 3): AuthenticatedUser => ({
    userId,
    academyId: `INF-ST-${userId}`,
    sessionId: `sess-${userId}`,
    portalType: PortalType.CLIENTS,
    roleCode: 'STUDENT',
    permissions: [],
    accountTierCode: AccountTierCode.LIVE_CLIENT,
    tierRank,
    status: UserStatus.ACTIVE,
    preferredTheme: ThemeMode.DARK,
    mfaEnabled: false,
    mfaVerified: false,
    requireMfa: false,
    recommendMfa: false,
  });

  describe('BooksService.validatePdfBuffer', () => {
    const booksService = new BooksService(
      {} as any,
      { record: jest.fn() } as any,
      new MockStorageAdapter(secret),
    );

    it('accepts a valid PDF with .pdf extension, application/pdf MIME, and %PDF- magic bytes', () => {
      const validBase64 = Buffer.from('%PDF-1.7\n1 0 obj<<>>endobj\n%%EOF').toString('base64');
      const buf = booksService.validatePdfBuffer('risk-guide.pdf', 'application/pdf', validBase64);
      expect(buf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    });

    it('rejects non-PDF extensions, spoofed MIME types, and renamed non-PDF binaries', () => {
      const fakeBinary = Buffer.from('MZ\x90\x00not-a-pdf').toString('base64');
      const validPdf = Buffer.from('%PDF-1.4\n%%EOF').toString('base64');

      expect(() =>
        booksService.validatePdfBuffer('malware.exe', 'application/pdf', validPdf),
      ).toThrow();
      expect(() =>
        booksService.validatePdfBuffer('fake.pdf', 'application/octet-stream', validPdf),
      ).toThrow();
      expect(() =>
        booksService.validatePdfBuffer('renamed-exe.pdf', 'application/pdf', fakeBinary),
      ).toThrow();
    });
  });

  describe('QuizzesService — Attempt Limits, Answer Protection & Server Deadline', () => {
    it('omits isCorrect in startAttempt response and locks server deadline', async () => {
      const prisma = {
        quiz: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'quiz-1',
            publishStatus: PublishStatus.PUBLISHED,
            durationMinutes: 20,
            passScorePercent: 70,
            maxAttempts: 3,
            shuffleQuestions: false,
            shuffleOptions: false,
            questions: [
              {
                id: 'q1',
                questionType: 'SINGLE_CHOICE',
                promptAr: 'سؤال تجريبي',
                promptEn: 'Sample question',
                points: 10,
                options: [
                  { id: 'o1', sortOrder: 1, labelAr: 'خيار 1', labelEn: 'Option 1' },
                  { id: 'o2', sortOrder: 2, labelAr: 'خيار 2', labelEn: 'Option 2' },
                ],
              },
            ],
          }),
        },
        user: {
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            accountTier: { entitlement: { quizMaxAttempts: 2 } },
          }),
        },
        quizAttempt: {
          findMany: jest.fn().mockResolvedValue([]),
          create: jest.fn(async (args: any) => ({ id: 'att-1', ...args.data })),
        },
      };

      const service = new QuizzesService(prisma as any, { issueIfEligible: jest.fn() } as any);
      const started = await service.startAttempt('quiz-1', makeStudent('u1'));

      expect(started.attemptId).toBe('att-1');
      expect(new Date(started.deadlineAt).getTime() - new Date(started.startedAt).getTime()).toBe(
        20 * 60 * 1000,
      );
      expect(JSON.stringify(started)).not.toContain('isCorrect');
    });

    it('blocks starting an attempt when tier maxAttempts is exhausted', async () => {
      const prisma = {
        quiz: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'quiz-1',
            publishStatus: PublishStatus.PUBLISHED,
            durationMinutes: 15,
            passScorePercent: 70,
            maxAttempts: 5,
            shuffleQuestions: false,
            shuffleOptions: false,
            questions: [],
          }),
        },
        user: {
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            accountTier: { entitlement: { quizMaxAttempts: 2 } },
          }),
        },
        quizAttempt: {
          findMany: jest.fn().mockResolvedValue([{ attemptNumber: 2 }, { attemptNumber: 1 }]),
        },
      };

      const service = new QuizzesService(prisma as any, { issueIfEligible: jest.fn() } as any);
      await expect(service.startAttempt('quiz-1', makeStudent('u1'))).rejects.toMatchObject({
        status: 409,
      });
    });

    it('rejects submitAttempt and marks TIMED_OUT when server deadline has passed', async () => {
      const updateAttempt = jest.fn().mockResolvedValue({});
      const prisma = {
        quizAttempt: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'att-late',
            userId: 'u1',
            status: QuizAttemptStatus.IN_PROGRESS,
            deadlineAt: new Date(Date.now() - 10_000),
            quiz: { questions: [] },
          }),
          update: updateAttempt,
        },
      };

      const service = new QuizzesService(prisma as any, { issueIfEligible: jest.fn() } as any);
      await expect(
        service.submitAttempt('att-late', { answers: [] }, makeStudent('u1')),
      ).rejects.toMatchObject({ status: 409 });

      expect(updateAttempt).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'att-late' },
          data: expect.objectContaining({ status: QuizAttemptStatus.TIMED_OUT, passed: false }),
        }),
      );
    });
  });

  describe('LiveSessionsService — Atomic Race-Condition Booking & Waitlist Promotion', () => {
    it('prevents overbooking under concurrent requests and auto-promotes earliest waitlisted user on cancel', async () => {
      // Simulated PostgreSQL row state guarded by a promise mutex matching SELECT ... FOR UPDATE.
      let mutex = Promise.resolve();
      const state = {
        session: {
          id: '11111111-1111-1111-1111-111111111111',
          capacity: 2,
          booked_count: 0,
          status: LiveSessionStatus.SCHEDULED,
          required_tier: 'ACADEMY_PRO',
        },
        bookings: new Map<
          string,
          { id: string; liveSessionId: string; userId: string; status: BookingStatus; bookedAt: Date; cancelledAt: Date | null }
        >(),
      };

      let seq = 0;
      const runWithLock = async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
        let release!: () => void;
        const previous = mutex;
        mutex = new Promise<void>((resolve) => {
          release = resolve;
        });
        await previous;
        try {
          const tx = {
            $queryRaw: async () => [{ ...state.session }],
            $executeRaw: async (strings: TemplateStringsArray) => {
              const sql = strings.join('?');
              if (sql.includes('booked_count + 1')) {
                if (state.session.booked_count < state.session.capacity) {
                  state.session.booked_count += 1;
                }
              } else if (sql.includes('booked_count - 1')) {
                state.session.booked_count = Math.max(0, state.session.booked_count - 1);
              }
              return 1;
            },
            accountTier: {
              findUniqueOrThrow: async () => ({ code: 'ACADEMY_PRO', rank: 3 }),
            },
            sessionBooking: {
              findUnique: async ({ where }: any) => {
                const key = `${where.liveSessionId_userId.liveSessionId}:${where.liveSessionId_userId.userId}`;
                return state.bookings.get(key) ?? null;
              },
              findFirst: async ({ where }: any) => {
                const list = [...state.bookings.values()]
                  .filter(
                    (b) => b.liveSessionId === where.liveSessionId && b.status === where.status,
                  )
                  .sort((a, b) => a.bookedAt.getTime() - b.bookedAt.getTime());
                return list[0] ?? null;
              },
              create: async ({ data }: any) => {
                seq += 1;
                const row = {
                  id: `bk-${seq}`,
                  liveSessionId: data.liveSessionId,
                  userId: data.userId,
                  status: data.status,
                  bookedAt: new Date(Date.now() + seq),
                  cancelledAt: null,
                };
                state.bookings.set(`${data.liveSessionId}:${data.userId}`, row);
                return row;
              },
              update: async ({ where, data }: any) => {
                for (const [k, row] of state.bookings.entries()) {
                  if (row.id === where.id) {
                    const updated = { ...row, ...data };
                    state.bookings.set(k, updated);
                    return updated;
                  }
                }
                throw new Error('Booking not found');
              },
            },
          };
          return await fn(tx);
        } finally {
          release();
        }
      };

      const service = new LiveSessionsService(
        { $transaction: runWithLock } as any,
        { record: jest.fn() } as any,
        new MockMeetingProviderAdapter(secret),
      );

      // Fire 5 simultaneous booking requests for a session with capacity = 2.
      const users = ['u1', 'u2', 'u3', 'u4', 'u5'].map((id) => makeStudent(id, 3));
      const results = await Promise.all(users.map((u) => service.bookSeat(state.session.id, u)));

      const confirmed = results.filter((r) => r.status === BookingStatus.CONFIRMED);
      const waitlisted = results.filter((r) => r.status === BookingStatus.WAITLISTED);

      expect(confirmed).toHaveLength(2);
      expect(waitlisted).toHaveLength(3);
      expect(state.session.booked_count).toBe(2);

      // First confirmed user cancels -> earliest waitlisted user MUST be auto-promoted.
      const firstConfirmedUser = users.find((u) => u.userId === confirmed[0].userId)!;
      const earliestWaitlisted = [...waitlisted].sort(
        (a, b) => a.bookedAt.getTime() - b.bookedAt.getTime(),
      )[0];

      const cancelResult = await service.cancelBooking(state.session.id, firstConfirmedUser);
      expect(cancelResult.cancelled).toBe(true);
      expect(cancelResult.promotedUserId).toBe(earliestWaitlisted.userId);
      expect(state.session.booked_count).toBe(2);
      expect(
        state.bookings.get(`${state.session.id}:${earliestWaitlisted.userId}`)?.status,
      ).toBe(BookingStatus.CONFIRMED);
    });
  });

  describe('CertificatesService.verifyPublic — Privacy Modes & Revocation', () => {
    const baseCert = {
      serialCode: 'INFX-2026-AABBCCDDEEFF',
      holderFullName: 'Youssef Al-Mansoor',
      holderShortName: 'Youssef A.',
      issuedAt: new Date('2026-12-01T10:00:00.000Z'),
      revokedAt: null,
      revokeReason: null,
      course: { titleAr: 'أساسيات التداول', titleEn: 'Trading Foundations', slug: 'foundations' },
    };

    it('returns full name under FULL_NAME mode and short name under FIRST_NAME_INITIAL mode', async () => {
      const fullPrisma = {
        certificate: {
          findUnique: jest.fn().mockResolvedValue({
            ...baseCert,
            publicDisplayMode: CertificateDisplayMode.FULL_NAME,
          }),
        },
      };
      const fullService = new CertificatesService(
        fullPrisma as any,
        { record: jest.fn() } as any,
        new MockStorageAdapter(secret),
      );
      const fullRes = await fullService.verifyPublic('infx-2026-aabbccddeeff');
      expect(fullRes.status).toBe('VALID');
      expect(fullRes.holderName).toBe('Youssef Al-Mansoor');
      expect(fullRes.qrCodeDataUrl.startsWith('data:image/png;base64,')).toBe(true);

      const shortPrisma = {
        certificate: {
          findUnique: jest.fn().mockResolvedValue({
            ...baseCert,
            publicDisplayMode: CertificateDisplayMode.FIRST_NAME_INITIAL,
          }),
        },
      };
      const shortService = new CertificatesService(
        shortPrisma as any,
        { record: jest.fn() } as any,
        new MockStorageAdapter(secret),
      );
      const shortRes = await shortService.verifyPublic('INFX-2026-AABBCCDDEEFF');
      expect(shortRes.holderName).toBe('Youssef A.');
      expect(shortRes.displayMode).toBe(CertificateDisplayMode.FIRST_NAME_INITIAL);
    });

    it('reports REVOKED status and reason when certificate has been revoked', async () => {
      const revokedPrisma = {
        certificate: {
          findUnique: jest.fn().mockResolvedValue({
            ...baseCert,
            publicDisplayMode: CertificateDisplayMode.FULL_NAME,
            revokedAt: new Date('2026-12-10T12:00:00.000Z'),
            revokeReason: 'Issued in error during audit',
          }),
        },
      };
      const service = new CertificatesService(
        revokedPrisma as any,
        { record: jest.fn() } as any,
        new MockStorageAdapter(secret),
      );

      const res = await service.verifyPublic('INFX-2026-AABBCCDDEEFF');
      expect(res.status).toBe('REVOKED');
      expect(res.revokeReason).toBe('Issued in error during audit');
    });
  });
});
