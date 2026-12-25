import { InternalServerErrorException } from '@nestjs/common';
import {
  AccountTierCode,
  LessonType,
  PortalType,
  ThemeMode,
  UserStatus,
  VideoAssetStatus,
  VideoEncryptionMode,
  VideoProvider,
} from '@prisma/client';
import { of, lastValueFrom } from 'rxjs';
import { CryptoService } from '../src/common/crypto/crypto.service';
import type { AuthenticatedUser } from '../src/modules/auth/interfaces/auth-user.interface';
import {
  CloudflareStreamProviderAdapter,
  MockStreamProviderAdapter,
  MuxStreamProviderAdapter,
} from '../src/modules/video-protection/adapters/stream-provider.adapter';
import {
  assertResponseFreeOfRawVideo,
  NoRawVideoResponseInterceptor,
} from '../src/modules/video-protection/interceptors/no-raw-video.interceptor';
import {
  maskEmailForWatermark,
  VideoProtectionService,
} from '../src/modules/video-protection/video-protection.service';

describe('VideoProtectionModule — Zero-MP4, Device Limits & Context Binding', () => {
  const signingSecret = 'unit_test_secret_with_more_than_32_characters_long';

  const makeCryptoStub = () =>
    new CryptoService({
      get: (key: string) => {
        if (key === 'HASH_PEPPER_SECRET') return signingSecret;
        if (key === 'MFA_ENCRYPTION_KEY_HEX') return 'a'.repeat(64);
        return undefined;
      },
    } as any);

  const studentActor: AuthenticatedUser = {
    userId: 'user-1',
    academyId: 'INF-2026-0001',
    sessionId: 'auth-sess-1',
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
  };

  describe('NoRawVideoResponseInterceptor & assertResponseFreeOfRawVideo', () => {
    it('allows encrypted HLS (.m3u8) manifest responses', async () => {
      const interceptor = new NoRawVideoResponseInterceptor();
      const payload = {
        playback: {
          manifestType: 'HLS',
          manifestUrl: 'https://stream.infinox.internal/hls/asset-1/master.m3u8?exp=999&sig=abc',
          licenseToken: 'tok_xyz',
        },
      };

      const result = await lastValueFrom(
        interceptor.intercept({} as any, { handle: () => of(payload) }),
      );
      expect(result).toEqual(payload);
    });

    it('blocks responses containing .mp4 downloadable URLs even when deeply nested', () => {
      const leaked = {
        course: {
          lessons: [
            {
              title: 'Risk Management',
              stream: 'https://cdn.example.com/videos/lesson1.mp4?token=123',
            },
          ],
        },
      };

      expect(() => assertResponseFreeOfRawVideo(leaked)).toThrow(InternalServerErrorException);
    });

    it('blocks forbidden secret/raw keys such as mp4Url, downloadUrl, and decryptionKey', () => {
      expect(() =>
        assertResponseFreeOfRawVideo({ mp4Url: 'https://example.com/file' }),
      ).toThrow(InternalServerErrorException);
      expect(() =>
        assertResponseFreeOfRawVideo({ meta: { decryptionKey: 'deadbeef' } }),
      ).toThrow(InternalServerErrorException);
      expect(() =>
        assertResponseFreeOfRawVideo({ nested: { downloadUrl: 'https://example.com/dl' } }),
      ).toThrow(InternalServerErrorException);
    });
  });

  describe('maskEmailForWatermark', () => {
    it('masks local part leaving first character and full domain', () => {
      expect(maskEmailForWatermark('youssef@infinox.com')).toBe('y***@infinox.com');
      expect(maskEmailForWatermark('a@domain.org')).toBe('a***@domain.org');
      expect(maskEmailForWatermark('invalid-email')).toBe('***');
    });
  });

  describe('StreamProviderAdapters', () => {
    it('issues signed short-TTL HLS manifests without MP4 extensions across adapters', async () => {
      const adapters = [
        new MockStreamProviderAdapter(signingSecret),
        new CloudflareStreamProviderAdapter('cust123', signingSecret),
        new MuxStreamProviderAdapter('kid123', signingSecret),
      ];

      for (const adapter of adapters) {
        const res = await adapter.createSignedPlayback({
          providerVideoId: 'vid-asset-001',
          encryptionMode: VideoEncryptionMode.HLS_AES_128,
          sessionId: 'sess-123',
          contextHash: 'f'.repeat(64),
          ttlSeconds: 180,
          qualities: ['480p', '720p', '1080p'],
        });

        expect(res.manifestType).toBe('HLS');
        expect(res.manifestUrl).toContain('.m3u8');
        expect(res.manifestUrl.toLowerCase()).not.toContain('.mp4');
        expect(res.licenseToken.length).toBeGreaterThan(10);
        expect(res.expiresAt.getTime()).toBeGreaterThan(Date.now());
      }
    });
  });

  describe('Concurrent Device Limits & Heartbeat Context Binding', () => {
    const buildLesson = () => ({
      id: 'lesson-1',
      lessonType: LessonType.ENCRYPTED_VIDEO,
      isPreview: false,
      module: {
        courseId: 'course-1',
        course: { id: 'course-1', isExclusive: false, level: { sortOrder: 1 } },
      },
      videoAsset: {
        id: 'asset-1',
        provider: VideoProvider.INTERNAL_SANDBOX,
        providerVideoId: 'vid-001',
        encryptionMode: VideoEncryptionMode.HLS_AES_128,
        status: VideoAssetStatus.ENCRYPTED,
        durationSeconds: 600,
        availableQualities: ['360p', '720p'],
      },
    });

    const buildUser = (maxConcurrentVideoDevices: number) => ({
      id: 'user-1',
      academyId: 'INFX-9876543210',
      fullName: 'Youssef Al-Mansoor',
      email: 'youssef@example.com',
      accountTier: { entitlement: { maxCourseLevelOrder: 4, allowExclusiveCourses: true, maxConcurrentVideoDevices } },
    });

    afterEach(() => {
      delete process.env.VIDEO_DEVICE_LIMIT_POLICY;
      delete process.env.VIDEO_SESSION_TTL_SECONDS;
    });

    it('rejects a new device when maxConcurrentVideoDevices is reached under REJECT_NEW policy', async () => {
      process.env.VIDEO_DEVICE_LIMIT_POLICY = 'REJECT_NEW';
      const crypto = makeCryptoStub();
      const existingDeviceHash = crypto.hashContext('device-a');
      const incidents: any[] = [];

      const prisma = {
        lesson: { findUnique: jest.fn().mockResolvedValue(buildLesson()) },
        user: { findUniqueOrThrow: jest.fn().mockResolvedValue(buildUser(1)) },
        enrollment: { findUnique: jest.fn().mockResolvedValue({ id: 'enr-1' }) },
        watermarkProfile: { findMany: jest.fn().mockResolvedValue([]) },
        $transaction: jest.fn(async (fn: any) =>
          fn({
            videoAccessSession: {
              findMany: jest.fn().mockResolvedValue([
                { id: 'sess-existing', deviceFingerprintHash: existingDeviceHash, lastHeartbeatAt: new Date() },
              ]),
              updateMany: jest.fn(),
              create: jest.fn(),
            },
            videoSecurityIncident: {
              create: jest.fn(async (args: any) => {
                incidents.push(args.data);
                return args.data;
              }),
            },
          }),
        ),
      };

      const service = new VideoProtectionService(
        prisma as any,
        crypto,
        { record: jest.fn() } as any,
        new MockStreamProviderAdapter(signingSecret),
      );

      await expect(
        service.createPlaybackSession(
          'lesson-1',
          { deviceFingerprint: 'device-b-new-laptop', platform: 'WEB' },
          studentActor,
          { ip: '192.0.2.10', userAgent: 'Chrome/130' },
        ),
      ).rejects.toMatchObject({ status: 409 });

      expect(incidents).toHaveLength(1);
      expect(incidents[0].incidentType).toBe('DEVICE_LIMIT_EXCEEDED');
    });

    it('evicts the oldest device session under REVOKE_OLDEST policy and returns masked watermark', async () => {
      process.env.VIDEO_DEVICE_LIMIT_POLICY = 'REVOKE_OLDEST';
      const crypto = makeCryptoStub();
      const oldDeviceHash = crypto.hashContext('device-old');
      const evictedIds: string[] = [];

      const prisma = {
        lesson: { findUnique: jest.fn().mockResolvedValue(buildLesson()) },
        user: { findUniqueOrThrow: jest.fn().mockResolvedValue(buildUser(1)) },
        enrollment: { findUnique: jest.fn().mockResolvedValue({ id: 'enr-1' }) },
        watermarkProfile: { findMany: jest.fn().mockResolvedValue([]) },
        $transaction: jest.fn(async (fn: any) =>
          fn({
            videoAccessSession: {
              findMany: jest.fn().mockResolvedValue([
                { id: 'sess-oldest', deviceFingerprintHash: oldDeviceHash, lastHeartbeatAt: new Date(Date.now() - 60_000) },
              ]),
              updateMany: jest.fn(async (args: any) => {
                if (args.where?.id?.in) evictedIds.push(...args.where.id.in);
                return { count: 1 };
              }),
              create: jest.fn(async (args: any) => ({ id: 'sess-new', ...args.data })),
            },
            videoSecurityIncident: { create: jest.fn() },
          }),
        ),
      };

      const service = new VideoProtectionService(
        prisma as any,
        crypto,
        { record: jest.fn() } as any,
        new MockStreamProviderAdapter(signingSecret),
      );

      const res = await service.createPlaybackSession(
        'lesson-1',
        { deviceFingerprint: 'device-new', platform: 'IOS' },
        studentActor,
        { ip: '192.0.2.10', userAgent: 'InfinoxMobile/1.0' },
      );

      expect(evictedIds).toEqual(['sess-oldest']);
      expect(res.sessionId).toBe('sess-new');
      expect(res.playback.manifestUrl).toContain('.m3u8');
      expect(res.watermark.maskedEmail).toBe('y***@example.com');
      expect(res.watermark.academyId8).toBe('INFX-987');
      expect(res.watermark.displayText).toContain('Youssef Al-Mansoor');
    });

    it('rejects and revokes heartbeat when IP, User-Agent, or device fingerprint changes', async () => {
      const crypto = makeCryptoStub();
      const rawToken = crypto.generateOpaqueToken(36);
      const tokenHash = crypto.hashToken(rawToken);
      const incidentCreate = jest.fn().mockResolvedValue({});
      const sessionUpdate = jest.fn().mockResolvedValue({});

      const prisma = {
        videoAccessSession: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'sess-1',
            userId: studentActor.userId,
            videoAssetId: 'asset-1',
            tokenHash,
            ipHash: crypto.hashContext('192.0.2.10'),
            userAgentHash: crypto.hashContext('Chrome/130'),
            deviceFingerprintHash: crypto.hashContext('device-a'),
            revokedAt: null,
            expiresAt: new Date(Date.now() + 120_000),
            videoAsset: {
              providerVideoId: 'vid-001',
              encryptionMode: VideoEncryptionMode.HLS_AES_128,
              availableQualities: ['720p'],
            },
          }),
          update: sessionUpdate,
        },
        videoSecurityIncident: { create: incidentCreate },
        $transaction: jest.fn(async (ops: any[]) => Promise.all(ops)),
      };

      const service = new VideoProtectionService(
        prisma as any,
        crypto,
        { record: jest.fn() } as any,
        new MockStreamProviderAdapter(signingSecret),
      );

      await expect(
        service.heartbeat(
          'sess-1',
          { sessionToken: rawToken, deviceFingerprint: 'device-a' },
          studentActor,
          { ip: '198.51.100.99', userAgent: 'Chrome/130' },
        ),
      ).rejects.toMatchObject({ status: 403 });

      expect(sessionUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'sess-1' },
          data: expect.objectContaining({ revokeReason: 'CONTEXT_MISMATCH' }),
        }),
      );
      expect(incidentCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ incidentType: 'SIGNED_URL_CONTEXT_MISMATCH' }),
        }),
      );
    });

    it('rejects expired playback session on heartbeat', async () => {
      const crypto = makeCryptoStub();
      const rawToken = crypto.generateOpaqueToken(36);
      const tokenHash = crypto.hashToken(rawToken);

      const prisma = {
        videoAccessSession: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'sess-expired',
            userId: studentActor.userId,
            videoAssetId: 'asset-1',
            tokenHash,
            ipHash: crypto.hashContext('192.0.2.10'),
            userAgentHash: crypto.hashContext('Chrome/130'),
            deviceFingerprintHash: crypto.hashContext('device-a'),
            revokedAt: null,
            expiresAt: new Date(Date.now() - 5_000),
            videoAsset: {
              providerVideoId: 'vid-001',
              encryptionMode: VideoEncryptionMode.HLS_AES_128,
              availableQualities: ['720p'],
            },
          }),
        },
      };

      const service = new VideoProtectionService(
        prisma as any,
        crypto,
        { record: jest.fn() } as any,
        new MockStreamProviderAdapter(signingSecret),
      );

      await expect(
        service.heartbeat(
          'sess-expired',
          { sessionToken: rawToken, deviceFingerprint: 'device-a' },
          studentActor,
          { ip: '192.0.2.10', userAgent: 'Chrome/130' },
        ),
      ).rejects.toMatchObject({ status: 401 });
    });
  });
});
