import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import {
  AccountTierCode,
  LessonType,
  PublishStatus,
  SecurityIncidentType,
  SecuritySeverity,
  VideoAssetStatus,
  VideoEncryptionMode,
  VideoProvider,
  WatermarkScope,
} from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { open } from 'node:fs/promises';
import type { Request } from 'express';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { CryptoService } from '../../common/crypto/crypto.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PinoLoggerService } from '../../common/logger/pino-logger.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  STREAM_PROVIDER_ADAPTER,
  type StreamProviderAdapter,
} from './adapters/stream-provider.adapter';
import type {
  CreatePlaybackSessionDto,
  RegisterVideoAssetDto,
  ReportVideoIncidentDto,
  UpsertWatermarkProfileDto,
  VideoHeartbeatDto,
} from './dto/video-protection.dto';
import { FfmpegHlsService } from './ffmpeg-hls.service';
import { LocalHlsStorageService } from './local-hls-storage.service';
import { STREAM_MASK_KEY_BYTES } from './stream-envelope';

const TIER_RANK_MAP: Record<AccountTierCode, number> = {
  [AccountTierCode.GUEST]: 0,
  [AccountTierCode.ACADEMY_FREE]: 1,
  [AccountTierCode.DEMO_TRADER]: 2,
  [AccountTierCode.LIVE_CLIENT]: 3,
  [AccountTierCode.VIP_CLIENT]: 4,
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const STREAM_MASK_REDIS_PREFIX = 'stream:mask:';

export interface StoredStreamMaskRecord {
  maskKeyBase64: string;
  userId: string;
  videoAssetId: string;
}

export interface RequestContextMeta {
  ip?: string;
  userAgent?: string;
  requestId?: string;
}

export function maskEmailForWatermark(email: string): string {
  const [localPart, domainPart] = email.split('@');
  if (!localPart || !domainPart) return '***';
  const visible = localPart.slice(0, 1);
  return `${visible}***@${domainPart}`;
}

@Injectable()
export class VideoProtectionService {
  private readonly sessionTtlSeconds: number;
  private readonly devicePolicy: 'REJECT_NEW' | 'REVOKE_OLDEST';
  private readonly transcodeQueue: Array<{
    assetId: string;
    providerVideoId: string;
    tempMp4Path: string;
    lessonId?: string;
  }> = [];
  private transcodeRunning = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly auditLog: AuditLogService,
    private readonly storage: LocalHlsStorageService,
    private readonly ffmpeg: FfmpegHlsService,
    @Inject(STREAM_PROVIDER_ADAPTER) private readonly streamProvider: StreamProviderAdapter,
    @Optional() private readonly logger?: PinoLoggerService,
    @Optional() private readonly redis?: RedisService,
  ) {
    const rawTtl = Number(process.env.VIDEO_SESSION_TTL_SECONDS ?? 180);
    this.sessionTtlSeconds = Number.isFinite(rawTtl) && rawTtl >= 60 && rawTtl <= 900 ? rawTtl : 180;
    this.devicePolicy =
      process.env.VIDEO_DEVICE_LIMIT_POLICY === 'REVOKE_OLDEST'
        ? 'REVOKE_OLDEST'
        : 'REJECT_NEW';
  }

  private async resolveWatermarkProfile(courseId: string, lessonId: string) {
    const profiles = await this.prisma.watermarkProfile.findMany({
      where: {
        enabled: true,
        OR: [
          { scope: WatermarkScope.LESSON, lessonId },
          { scope: WatermarkScope.COURSE, courseId },
          { scope: WatermarkScope.GLOBAL_DEFAULT, isDefault: true },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });

    const lessonProfile = profiles.find((p) => p.scope === WatermarkScope.LESSON);
    const courseProfile = profiles.find((p) => p.scope === WatermarkScope.COURSE);
    const globalProfile = profiles.find((p) => p.scope === WatermarkScope.GLOBAL_DEFAULT);

    return (
      lessonProfile ??
      courseProfile ??
      globalProfile ?? {
        name: 'Default',
        templateText: '{{fullName}} | {{academyId8}} | {{maskedEmail}} | {{serverTimestamp}}',
        opacity: 0.28,
        fontSize: 14,
        moveIntervalSeconds: 10,
        rotationDegrees: -18,
        enabled: true,
      }
    );
  }

  async createPlaybackSession(
    lessonId: string,
    dto: CreatePlaybackSessionDto,
    actor: AuthenticatedUser,
    meta: RequestContextMeta,
  ) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: {
        videoAsset: true,
        module: {
          include: {
            course: {
              include: { level: true, instructor: { select: { userId: true } } },
            },
          },
        },
      },
    });

    if (!lesson) {
      throw new AppException({
        code: 'LESSON_NOT_FOUND',
        title: 'Lesson Not Found',
        detail: 'The requested lesson does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (
      (lesson.lessonType !== LessonType.ENCRYPTED_VIDEO &&
        lesson.lessonType !== LessonType.LIVE_REPLAY) ||
      !lesson.videoAsset
    ) {
      throw new AppException({
        code: 'VIDEO_ASSET_NOT_ATTACHED',
        title: 'No Protected Video',
        detail: 'This lesson does not have an encrypted video asset.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    if (lesson.videoAsset.status !== VideoAssetStatus.ENCRYPTED) {
      throw new AppException({
        code: 'VIDEO_NOT_READY',
        title: 'Video Processing',
        detail: 'This video is not ready for encrypted playback yet.',
        status: HttpStatus.CONFLICT,
      });
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      include: {
        accountTier: { include: { entitlement: true } },
      },
    });

    const isCourseOwnerInstructor =
      actor.roleCode === 'INSTRUCTOR' &&
      lesson.module.course.instructor.userId === actor.userId;

    const isStaffBypass =
      actor.roleCode === 'SUPER_ADMIN' ||
      actor.roleCode === 'ACADEMY_MANAGER' ||
      actor.roleCode === 'CONTENT_EDITOR' ||
      isCourseOwnerInstructor;

    if (!isStaffBypass) {
      if (
        lesson.publishStatus !== PublishStatus.PUBLISHED ||
        lesson.module.course.publishStatus !== PublishStatus.PUBLISHED
      ) {
        throw new AppException({
          code: 'LESSON_NOT_FOUND',
          title: 'Lesson Not Found',
          detail: 'This lesson is not published for playback.',
          status: HttpStatus.NOT_FOUND,
        });
      }
    }

    if (!isStaffBypass && !lesson.isPreview) {
      const course = lesson.module.course;
      const entitlement = user.accountTier.entitlement;
      if (!entitlement) {
        throw new AppException({
          code: 'TIER_ACCESS_DENIED',
          title: 'Account Tier Misconfigured',
          detail: 'Your account tier does not have playback entitlements configured.',
          status: HttpStatus.FORBIDDEN,
        });
      }

      const requiredTierRank = TIER_RANK_MAP[course.requiredTier] ?? 0;
      if (user.accountTier.rank < requiredTierRank) {
        throw new AppException({
          code: 'TIER_ACCESS_DENIED',
          title: 'Tier Upgrade Required',
          detail: `This lesson requires at least the ${course.requiredTier} account tier.`,
          status: HttpStatus.FORBIDDEN,
        });
      }

      if (course.level.sortOrder > entitlement.maxCourseLevelOrder) {
        throw new AppException({
          code: 'TIER_ACCESS_DENIED',
          title: 'Tier Upgrade Required',
          detail: 'Your current account tier does not include this course level.',
          status: HttpStatus.FORBIDDEN,
        });
      }

      if (course.isExclusive && !entitlement.allowExclusiveCourses) {
        throw new AppException({
          code: 'TIER_ACCESS_DENIED',
          title: 'Exclusive Content',
          detail: 'This exclusive lesson requires a VIP account tier.',
          status: HttpStatus.FORBIDDEN,
        });
      }

      const enrollment = await this.prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: actor.userId, courseId: course.id } },
        select: { id: true },
      });

      if (!enrollment) {
        throw new AppException({
          code: 'ENROLLMENT_REQUIRED',
          title: 'Enrollment Required',
          detail: 'Please enroll in this course before starting playback.',
          status: HttpStatus.FORBIDDEN,
        });
      }
    }

    const maxConcurrentDevices = Math.max(
      1,
      user.accountTier.entitlement?.maxConcurrentVideoDevices ?? 1,
    );

    const ipHash = this.crypto.hashContext(meta.ip);
    const userAgentHash = this.crypto.hashContext(meta.userAgent);
    const deviceFingerprintHash = this.crypto.hashContext(dto.deviceFingerprint);
    const contextHash = this.crypto.hashToken(`${ipHash}:${userAgentHash}:${deviceFingerprintHash}`);
    const rawSessionToken = this.crypto.generateOpaqueToken(36);
    const tokenHash = this.crypto.hashToken(rawSessionToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.sessionTtlSeconds * 1000);

    const session = await this.prisma.$transaction(async (tx) => {
      const activeSessions = await tx.videoAccessSession.findMany({
        where: {
          userId: actor.userId,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        orderBy: { lastHeartbeatAt: 'asc' },
      });

      const otherDeviceSessions = activeSessions.filter(
        (s) => s.deviceFingerprintHash !== deviceFingerprintHash,
      );

      if (otherDeviceSessions.length >= maxConcurrentDevices) {
        if (this.devicePolicy === 'REVOKE_OLDEST') {
          const toRevoke = otherDeviceSessions.slice(
            0,
            otherDeviceSessions.length - maxConcurrentDevices + 1,
          );
          await tx.videoAccessSession.updateMany({
            where: { id: { in: toRevoke.map((s) => s.id) } },
            data: { revokedAt: now, revokeReason: 'CONCURRENT_DEVICE_EVICTED' },
          });
        } else {
          await tx.videoSecurityIncident.create({
            data: {
              userId: actor.userId,
              videoAssetId: lesson.videoAsset!.id,
              incidentType: SecurityIncidentType.DEVICE_LIMIT_EXCEEDED,
              severity: SecuritySeverity.LOW,
              ipHash,
              deviceFingerprintHash,
              sanitizedDetails: {
                activeOtherDevices: otherDeviceSessions.length,
                maxConcurrentDevices,
              },
            },
          });
          throw new AppException({
            code: 'VIDEO_DEVICE_LIMIT_EXCEEDED',
            title: 'Device Limit Reached',
            detail: `Your account tier permits up to ${maxConcurrentDevices} concurrent video device(s).`,
            status: HttpStatus.CONFLICT,
          });
        }
      }

      // Refresh existing session on the same device cleanly or create a new bound session.
      await tx.videoAccessSession.updateMany({
        where: {
          userId: actor.userId,
          deviceFingerprintHash,
          revokedAt: null,
        },
        data: { revokedAt: now, revokeReason: 'SUPERSEDED_SAME_DEVICE' },
      });

      return tx.videoAccessSession.create({
        data: {
          userId: actor.userId,
          videoAssetId: lesson.videoAsset!.id,
          tokenHash,
          ipHash,
          userAgentHash,
          deviceFingerprintHash,
          platform: dto.platform ?? 'WEB',
          maxConcurrentDevices,
          lastHeartbeatAt: now,
          expiresAt,
        },
      });
    });

    const maskKeyBase64 = randomBytes(STREAM_MASK_KEY_BYTES).toString('base64');
    const encryptedMaskKey = this.crypto.encryptSecret(maskKeyBase64);
    await this.redis?.setJson(
      `${STREAM_MASK_REDIS_PREFIX}${session.id}`,
      {
        maskKeyBase64,
        userId: actor.userId,
        videoAssetId: lesson.videoAsset.id,
      } satisfies StoredStreamMaskRecord,
      this.sessionTtlSeconds + 120,
    );

    const manifest = await this.streamProvider.createSignedPlayback({
      providerVideoId: lesson.videoAsset.providerVideoId,
      encryptionMode: lesson.videoAsset.encryptionMode,
      sessionId: session.id,
      contextHash,
      ttlSeconds: this.sessionTtlSeconds,
      qualities: lesson.videoAsset.availableQualities,
      userId: actor.userId,
      lessonId: lesson.id,
      encryptedMaskKey,
    });

    const watermarkProfile = await this.resolveWatermarkProfile(
      lesson.module.courseId,
      lesson.id,
    );

    const serverTimestamp = now.toISOString();
    const academyId8 = user.academyId.slice(0, 8);
    const maskedEmail = maskEmailForWatermark(user.email);

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'VIDEO_PLAYBACK_SESSION_CREATED',
      entityType: 'video_access_session',
      entityId: session.id,
      severity: SecuritySeverity.LOW,
      metadata: {
        lessonId: lesson.id,
        videoAssetId: lesson.videoAsset.id,
        platform: dto.platform ?? 'WEB',
        encryptionMode: lesson.videoAsset.encryptionMode,
        maxConcurrentDevices,
        devicePolicy: this.devicePolicy,
      },
      ipHash,
      userAgentHash,
      requestId: meta.requestId,
    });

    return {
      sessionId: session.id,
      sessionToken: rawSessionToken,
      expiresAt: manifest.expiresAt.toISOString(),
      playback: {
        provider: manifest.provider,
        encryptionMode: manifest.encryptionMode,
        manifestType: manifest.manifestType,
        manifestUrl: manifest.manifestUrl,
        licenseToken: manifest.licenseToken,
        maskKey: maskKeyBase64,
        allowedQualities: manifest.allowedQualities,
        durationSeconds: lesson.videoAsset.durationSeconds,
      },
      watermark: {
        enabled: watermarkProfile.enabled,
        fullName: user.fullName,
        academyId8,
        maskedEmail,
        serverTimestamp,
        displayText: `${user.fullName} | ${academyId8} | ${maskedEmail} | ${serverTimestamp}`,
        opacity: watermarkProfile.opacity,
        fontSize: watermarkProfile.fontSize,
        moveIntervalSeconds: watermarkProfile.moveIntervalSeconds,
        rotationDegrees: watermarkProfile.rotationDegrees,
      },
    };
  }

  async heartbeat(
    sessionId: string,
    dto: VideoHeartbeatDto,
    actor: AuthenticatedUser,
    meta: RequestContextMeta,
  ) {
    const session = await this.prisma.videoAccessSession.findUnique({
      where: { id: sessionId },
      include: { videoAsset: true },
    });

    if (!session || session.userId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Session Not Found',
        detail: 'Video playback session was not found.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const tokenHash = this.crypto.hashToken(dto.sessionToken);
    if (!this.crypto.constantTimeEqual(session.tokenHash, tokenHash)) {
      throw new AppException({
        code: 'VIDEO_TOKEN_INVALID',
        title: 'Invalid Playback Token',
        detail: 'The playback session token is invalid.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    if (session.revokedAt) {
      throw new AppException({
        code: 'VIDEO_SESSION_REVOKED',
        title: 'Session Revoked',
        detail: 'This video playback session has been revoked.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const now = new Date();
    if (session.expiresAt <= now) {
      throw new AppException({
        code: 'VIDEO_SESSION_EXPIRED',
        title: 'Session Expired',
        detail: 'Playback session expired. Request a new session.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const ipHash = this.crypto.hashContext(meta.ip);
    const userAgentHash = this.crypto.hashContext(meta.userAgent);
    const deviceFingerprintHash = this.crypto.hashContext(dto.deviceFingerprint);

    // Context binding check rejects stolen/shared tokens from another IP, UA, or device!
    if (
      !this.crypto.constantTimeEqual(session.ipHash, ipHash) ||
      !this.crypto.constantTimeEqual(session.userAgentHash, userAgentHash) ||
      !this.crypto.constantTimeEqual(session.deviceFingerprintHash, deviceFingerprintHash)
    ) {
      await this.prisma.$transaction([
        this.prisma.videoAccessSession.update({
          where: { id: session.id },
          data: { revokedAt: now, revokeReason: 'CONTEXT_MISMATCH' },
        }),
        this.prisma.videoSecurityIncident.create({
          data: {
            userId: actor.userId,
            videoAssetId: session.videoAssetId,
            accessSessionId: session.id,
            incidentType: SecurityIncidentType.SIGNED_URL_CONTEXT_MISMATCH,
            severity: SecuritySeverity.HIGH,
            ipHash,
            deviceFingerprintHash,
            sanitizedDetails: { reason: 'IP/User-Agent/Device fingerprint mismatch on heartbeat' },
          },
        }),
      ]);

      throw new AppException({
        code: 'VIDEO_CONTEXT_MISMATCH',
        title: 'Playback Context Changed',
        detail: 'Playback token cannot be used from a different network, browser, or device.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const renewedExpiresAt = new Date(now.getTime() + this.sessionTtlSeconds * 1000);
    await this.prisma.videoAccessSession.update({
      where: { id: session.id },
      data: { lastHeartbeatAt: now, expiresAt: renewedExpiresAt },
    });

    const redisKey = `${STREAM_MASK_REDIS_PREFIX}${session.id}`;
    const existingMask = await this.redis?.getJson<StoredStreamMaskRecord>(redisKey);
    const maskKeyBase64 =
      existingMask &&
      existingMask.userId === actor.userId &&
      existingMask.videoAssetId === session.videoAssetId &&
      typeof existingMask.maskKeyBase64 === 'string' &&
      existingMask.maskKeyBase64.length > 0
        ? existingMask.maskKeyBase64
        : randomBytes(STREAM_MASK_KEY_BYTES).toString('base64');

    await this.redis?.setJson(
      redisKey,
      {
        maskKeyBase64,
        userId: actor.userId,
        videoAssetId: session.videoAssetId,
      } satisfies StoredStreamMaskRecord,
      this.sessionTtlSeconds + 120,
    );

    const contextHash = this.crypto.hashToken(`${ipHash}:${userAgentHash}:${deviceFingerprintHash}`);
    const encryptedMaskKey = this.crypto.encryptSecret(maskKeyBase64);
    const renewedManifest = await this.streamProvider.createSignedPlayback({
      providerVideoId: session.videoAsset.providerVideoId,
      encryptionMode: session.videoAsset.encryptionMode,
      sessionId: session.id,
      contextHash,
      ttlSeconds: this.sessionTtlSeconds,
      qualities: session.videoAsset.availableQualities,
      userId: actor.userId,
      encryptedMaskKey,
    });

    return {
      sessionId: session.id,
      status: 'ACTIVE',
      expiresAt: renewedManifest.expiresAt.toISOString(),
      serverTimestamp: now.toISOString(),
      licenseToken: renewedManifest.licenseToken,
      maskKey: maskKeyBase64,
    };
  }

  async revokeSession(sessionId: string, actor: AuthenticatedUser) {
    const session = await this.prisma.videoAccessSession.findUnique({
      where: { id: sessionId },
      include: { videoAsset: true },
    });
    if (!session) {
      throw new AppException({
        code: 'VIDEO_SESSION_NOT_FOUND',
        title: 'Session Not Found',
        detail: 'Playback session does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const isAdmin = actor.roleCode === 'SUPER_ADMIN' || actor.roleCode === 'ACADEMY_MANAGER';
    if (!isAdmin && session.userId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Access Denied',
        detail: 'You can only revoke your own device playback sessions.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    await this.prisma.videoAccessSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date(), revokeReason: isAdmin ? 'ADMIN_REVOKED' : 'USER_REMOVED_DEVICE' },
    });
    await this.redis?.delKey(`${STREAM_MASK_REDIS_PREFIX}${session.id}`);
    await this.streamProvider.revokePlayback(session.videoAsset.providerVideoId, session.id);

    return { revoked: true, sessionId: session.id };
  }

  async listActiveSessions(actor: AuthenticatedUser) {
    return this.prisma.videoAccessSession.findMany({
      where: {
        userId: actor.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        platform: true,
        lastHeartbeatAt: true,
        expiresAt: true,
        createdAt: true,
        videoAsset: { select: { id: true, title: true } },
      },
      orderBy: { lastHeartbeatAt: 'desc' },
    });
  }

  async registerVideoAsset(dto: RegisterVideoAssetDto, actor: AuthenticatedUser) {
    const asset = await this.prisma.videoAsset.create({
      data: {
        provider: dto.provider,
        providerVideoId: dto.providerVideoId,
        title: dto.title,
        encryptionMode: dto.encryptionMode,
        drmKeyReference: dto.drmKeyReference ?? null,
        status: dto.status ?? VideoAssetStatus.ENCRYPTED,
        durationSeconds: dto.durationSeconds ?? 0,
        availableQualities: dto.availableQualities ?? ['360p', '480p', '720p', '1080p'],
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'VIDEO_ASSET_REGISTERED',
      entityType: 'video_asset',
      entityId: asset.id,
      severity: SecuritySeverity.MEDIUM,
      metadata: { provider: asset.provider, encryptionMode: asset.encryptionMode },
    });

    return asset;
  }

  async listVideoAssets() {
    return this.prisma.videoAsset.findMany({
      include: {
        lessons: {
          select: {
            id: true,
            titleAr: true,
            titleEn: true,
            module: {
              select: {
                courseId: true,
                course: { select: { id: true, titleAr: true, titleEn: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getVideoAssetById(assetId: string) {
    const asset = await this.prisma.videoAsset.findUnique({
      where: { id: assetId },
      include: {
        lessons: {
          select: { id: true, titleAr: true, titleEn: true },
        },
      },
    });
    if (!asset) {
      throw new AppException({
        code: 'VIDEO_ASSET_NOT_FOUND',
        title: 'Video Not Found',
        detail: 'The requested video asset does not exist.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    return asset;
  }

  async getSystemVideoStatus() {
    const [ffmpeg, storage] = await Promise.all([
      this.ffmpeg.checkAvailability(),
      this.storage.checkStorageWritable(),
    ]);
    return { ffmpeg, storage };
  }

  static isValidIsoBmffHeader(header: Buffer, bytesRead: number): boolean {
    if (bytesRead < 8) return false;
    const validTopLevelBoxes = new Set(['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot']);
    // Primary check: standard ISO BMFF box type at bytes 4..8.
    const primaryBox = header.subarray(4, 8).toString('ascii');
    if (validTopLevelBoxes.has(primaryBox)) {
      return true;
    }
    // Secondary scan within first 64 bytes in case of leading container padding.
    const limit = Math.min(bytesRead - 4, 60);
    for (let offset = 0; offset <= limit; offset += 1) {
      const marker = header.subarray(offset, offset + 4).toString('ascii');
      if (marker === 'ftyp' || marker === 'moov') {
        return true;
      }
    }
    return false;
  }

  private async assertValidMp4MagicBytes(filePath: string, fileName?: string): Promise<void> {
    const handle = await open(filePath, 'r');
    try {
      const header = Buffer.alloc(64);
      const { bytesRead } = await handle.read(header, 0, 64, 0);
      if (bytesRead < 8) {
        throw new AppException({
          code: 'INVALID_VIDEO_FILE',
          title: 'ملف فيديو غير صالح',
          detail: 'الملف المرفوع فارغ أو تالف.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
      if (!VideoProtectionService.isValidIsoBmffHeader(header, bytesRead)) {
        this.logger?.warn(
          {
            event: 'video_upload_invalid_signature',
            fileName: fileName ?? null,
            bytesRead,
            firstBoxAscii: header.subarray(4, 8).toString('ascii').replace(/[^\x20-\x7e]/g, '?'),
          },
          'VideoProtectionService',
        );
        throw new AppException({
          code: 'INVALID_MP4_SIGNATURE',
          title: 'صيغة فيديو غير مدعومة',
          detail: 'يرجى رفع ملف فيديو صالح بصيغة MP4 أو MOV أو M4V فقط.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
    } finally {
      await handle.close();
    }
  }

  private streamRequestToTempMp4(
    req: Request,
    tempPath: string,
    maxBytes: number,
  ): Promise<number> {
    return new Promise((resolve, reject) => {
      let totalBytes = 0;
      let settled = false;
      const writeStream = createWriteStream(tempPath, { mode: 0o600 });

      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        writeStream.destroy();
        reject(err);
      };

      writeStream.on('error', (err) => fail(err));

      req.on('data', (chunk: Buffer) => {
        if (settled) return;
        totalBytes += chunk.length;
        if (totalBytes > maxBytes) {
          req.pause();
          fail(
            new AppException({
              code: 'VIDEO_FILE_TOO_LARGE',
              title: 'حجم الفيديو أكبر من المسموح',
              detail: `الحد الأقصى لحجم الفيديو هو ${Math.round(maxBytes / (1024 * 1024))} ميجابايت.`,
              status: HttpStatus.PAYLOAD_TOO_LARGE,
            }),
          );
          return;
        }
        if (!writeStream.write(chunk)) {
          req.pause();
          writeStream.once('drain', () => req.resume());
        }
      });

      req.on('end', () => {
        if (settled) return;
        writeStream.end(() => {
          if (settled) return;
          if (totalBytes === 0) {
            settled = true;
            reject(
              new AppException({
                code: 'EMPTY_VIDEO_UPLOAD',
                title: 'لم يتم استلام ملف الفيديو',
                detail: 'يرجى اختيار ملف فيديو صالح (MP4 / MOV / M4V) قبل الرفع.',
                status: HttpStatus.BAD_REQUEST,
              }),
            );
            return;
          }
          settled = true;
          resolve(totalBytes);
        });
      });

      req.on('aborted', () => {
        fail(
          new AppException({
            code: 'UPLOAD_ABORTED',
            title: 'توقف رفع الفيديو',
            detail: 'انقطع الاتصال أثناء رفع الفيديو. يرجى المحاولة مرة أخرى.',
            status: HttpStatus.BAD_REQUEST,
          }),
        );
      });

      req.on('error', (err) => fail(err));
    });
  }

  async uploadAndEncryptMp4(params: {
    req: Request;
    actor: AuthenticatedUser;
    title: string;
    fileName?: string;
    lessonId?: string;
  }) {
    const contentType = String(params.req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    const contentLengthHeader = Number(params.req.headers['content-length'] ?? 0);
    const safeFileName = params.fileName?.trim().slice(0, 200) || undefined;
    const allowedContentTypes = new Set([
      'application/octet-stream',
      'video/mp4',
      'video/quicktime',
      'video/x-m4v',
    ]);

    this.logger?.log(
      {
        event: 'video_upload_received',
        contentType: contentType || 'unknown',
        contentLength: Number.isFinite(contentLengthHeader) ? contentLengthHeader : 0,
        hasLessonId: Boolean(params.lessonId?.trim()),
        hasFileName: Boolean(safeFileName),
      },
      'VideoProtectionService',
    );

    if (!contentType || !allowedContentTypes.has(contentType)) {
      this.logger?.warn(
        { event: 'video_upload_rejected_content_type', contentType: contentType || 'missing' },
        'VideoProtectionService',
      );
      throw new AppException({
        code: 'INVALID_VIDEO_EXTENSION',
        title: 'صيغة فيديو غير مدعومة',
        detail: 'يرجى رفع ملف فيديو بصيغة MP4 أو MOV أو M4V فقط.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    // Check FFmpeg availability up front (admin-only error message if missing).
    await this.ffmpeg.assertAvailableForAdmin();

    // Require filename header with an allowed extension (fail closed).
    if (!safeFileName || !/\.(mp4|mov|m4v)$/i.test(safeFileName)) {
      this.logger?.warn(
        { event: 'video_upload_rejected_extension', fileName: safeFileName || 'missing' },
        'VideoProtectionService',
      );
      throw new AppException({
        code: 'INVALID_VIDEO_EXTENSION',
        title: 'صيغة فيديو غير مدعومة',
        detail: 'يرجى رفع ملف فيديو بصيغة MP4 أو MOV أو M4V فقط.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    const fallbackTitle = safeFileName.replace(/\.(mp4|mov|m4v)$/i, '').trim() || 'Lesson Video';
    const safeTitle = (params.title.trim() || fallbackTitle).slice(0, 200);
    if (safeTitle.length < 2) {
      throw new AppException({
        code: 'INVALID_VIDEO_TITLE',
        title: 'عنوان الفيديو مطلوب',
        detail: 'يرجى إدخال عنوان واضح للفيديو (حرفان على الأقل).',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    let targetLessonId: string | undefined;
    const trimmedLessonId = params.lessonId?.trim();
    if (trimmedLessonId) {
      if (!UUID_REGEX.test(trimmedLessonId)) {
        throw new AppException({
          code: 'INVALID_LESSON_ID',
          title: 'معرّف الدرس غير صالح',
          detail: 'يجب أن يكون معرّف الدرس بصيغة UUID صحيحة.',
          status: HttpStatus.BAD_REQUEST,
        });
      }
      const lesson = await this.prisma.lesson.findUnique({
        where: { id: trimmedLessonId },
        include: {
          module: {
            include: { course: { include: { instructor: { select: { userId: true } } } } },
          },
        },
      });
      if (!lesson) {
        throw new AppException({
          code: 'LESSON_NOT_FOUND',
          title: 'الدرس غير موجود',
          detail: 'لم يتم العثور على الدرس المطلوب لربط الفيديو.',
          status: HttpStatus.NOT_FOUND,
        });
      }
      const isAdminOrEditor =
        params.actor.roleCode === 'SUPER_ADMIN' ||
        params.actor.roleCode === 'ACADEMY_MANAGER' ||
        params.actor.roleCode === 'CONTENT_EDITOR';
      if (!isAdminOrEditor && lesson.module.course.instructor.userId !== params.actor.userId) {
        throw new AppException({
          code: 'IDOR_ACCESS_DENIED',
          title: 'غير مصرح',
          detail: 'لا تملك صلاحية تعديل هذا الدرس.',
          status: HttpStatus.FORBIDDEN,
        });
      }
      targetLessonId = lesson.id;
    }

    const maxBytesRaw = Number(process.env.VIDEO_MAX_UPLOAD_BYTES ?? 500 * 1024 * 1024);
    const maxBytes =
      Number.isFinite(maxBytesRaw) && maxBytesRaw >= 1024 * 1024
        ? maxBytesRaw
        : 500 * 1024 * 1024;

    const providerVideoId = `vid_${randomUUID().replace(/-/g, '').slice(0, 20)}`;
    try {
      await this.storage.ensureTempUploadDir();
    } catch (err) {
      this.logger?.error(
        {
          event: 'video_storage_dir_error',
          errMessage: err instanceof Error ? err.message : String(err),
        },
        err instanceof Error ? err.stack : undefined,
        'VideoProtectionService',
      );
      throw new AppException({
        code: 'VIDEO_STORAGE_UNAVAILABLE',
        title: 'تعذّر حفظ ملف الفيديو',
        detail: 'مجلد تخزين الفيديو على الخادم غير قابل للكتابة حاليًا.',
        status: HttpStatus.INTERNAL_SERVER_ERROR,
      });
    }
    const tempMp4Path = this.storage.getTempUploadPath(providerVideoId);

    let uploadedBytes = 0;
    try {
      uploadedBytes = await this.streamRequestToTempMp4(params.req, tempMp4Path, maxBytes);
      await this.assertValidMp4MagicBytes(tempMp4Path, safeFileName);
    } catch (error) {
      await this.storage.safeUnlink(tempMp4Path);
      this.logger?.warn(
        {
          event: 'video_upload_failed_validation',
          uploadedBytes,
          fileName: safeFileName ?? null,
          code: error instanceof AppException ? error.code : 'UPLOAD_STREAM_ERROR',
          errMessage: error instanceof Error ? error.message : String(error),
        },
        'VideoProtectionService',
      );
      throw error;
    }

    const asset = await this.prisma.videoAsset.create({
      data: {
        provider: VideoProvider.INTERNAL_SANDBOX,
        providerVideoId,
        title: safeTitle,
        encryptionMode: VideoEncryptionMode.HLS_AES_128,
        status: VideoAssetStatus.TRANSCODING,
        durationSeconds: 0,
        availableQualities: ['auto'],
      },
    });

    if (targetLessonId) {
      await this.prisma.lesson.update({
        where: { id: targetLessonId },
        data: {
          videoAssetId: asset.id,
          lessonType: LessonType.ENCRYPTED_VIDEO,
        },
      });
    }

    await this.auditLog.record({
      actorId: params.actor.userId,
      actorRoleCode: params.actor.roleCode,
      action: 'VIDEO_UPLOAD_STARTED',
      entityType: 'video_asset',
      entityId: asset.id,
      severity: SecuritySeverity.MEDIUM,
      metadata: {
        providerVideoId,
        uploadedBytes,
        fileName: safeFileName ?? null,
        lessonId: targetLessonId ?? null,
      },
    });

    this.logger?.log(
      {
        event: 'video_upload_queued_for_processing',
        assetId: asset.id,
        providerVideoId,
        uploadedBytes,
        lessonId: targetLessonId ?? null,
      },
      'VideoProtectionService',
    );

    // Run FFmpeg AES-128 encryption asynchronously through a concurrency-1 FIFO queue so simultaneous uploads do not OOM cPanel.
    this.enqueueBackgroundTranscode({
      assetId: asset.id,
      providerVideoId,
      tempMp4Path,
      lessonId: targetLessonId,
    });

    return {
      asset,
      linkedLessonId: targetLessonId ?? null,
      uploadedBytes,
      fileName: safeFileName ?? null,
    };
  }

  private enqueueBackgroundTranscode(params: {
    assetId: string;
    providerVideoId: string;
    tempMp4Path: string;
    lessonId?: string;
  }): void {
    this.transcodeQueue.push(params);
    if (!this.transcodeRunning) {
      setImmediate(() => {
        void this.drainTranscodeQueue();
      });
    }
  }

  private async drainTranscodeQueue(): Promise<void> {
    if (this.transcodeRunning) return;
    this.transcodeRunning = true;
    try {
      while (this.transcodeQueue.length > 0) {
        const next = this.transcodeQueue.shift();
        if (!next) continue;
        await this.runBackgroundTranscode(next);
      }
    } finally {
      this.transcodeRunning = false;
    }
  }

  private async runBackgroundTranscode(params: {
    assetId: string;
    providerVideoId: string;
    tempMp4Path: string;
    lessonId?: string;
  }): Promise<void> {
    try {
      const result = await this.ffmpeg.transcodeMp4ToHlsAes128({
        inputMp4Path: params.tempMp4Path,
        providerVideoId: params.providerVideoId,
      });

      await this.prisma.videoAsset.update({
        where: { id: params.assetId },
        data: {
          status: VideoAssetStatus.ENCRYPTED,
          durationSeconds: result.durationSeconds,
          availableQualities: result.availableQualities,
          sourceDeletedAt: new Date(),
          errorMessage: null,
        },
      });

      if (params.lessonId && result.durationSeconds > 0) {
        await this.prisma.lesson.update({
          where: { id: params.lessonId },
          data: { durationSeconds: result.durationSeconds },
        }).catch(() => undefined);
      }
    } catch (error) {
      this.logger?.error(
        {
          event: 'background_video_transcode_failed',
          assetId: params.assetId,
          providerVideoId: params.providerVideoId,
          errMessage: error instanceof Error ? error.message : String(error),
        },
        error instanceof Error ? error.stack : undefined,
        'VideoProtectionService',
      );

      await this.prisma.videoAsset.update({
        where: { id: params.assetId },
        data: {
          status: VideoAssetStatus.FAILED,
          errorMessage:
            error instanceof AppException
              ? error.detail
              : 'تعذرت معالجة ملف الفيديو. يرجى التحقق من الملف وإعادة المحاولة.',
          sourceDeletedAt: new Date(),
        },
      }).catch(() => undefined);
    }
  }

  async deleteVideoAsset(assetId: string, actor: AuthenticatedUser) {
    const asset = await this.prisma.videoAsset.findUnique({ where: { id: assetId } });
    if (!asset) {
      throw new AppException({
        code: 'VIDEO_ASSET_NOT_FOUND',
        title: 'الفيديو غير موجود',
        detail: 'لم يتم العثور على أصل الفيديو المطلوب.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    await this.prisma.$transaction([
      this.prisma.lesson.updateMany({
        where: { videoAssetId: assetId },
        data: { videoAssetId: null },
      }),
      this.prisma.liveSession.updateMany({
        where: { recordingVideoAssetId: assetId },
        data: { recordingVideoAssetId: null },
      }),
      this.prisma.videoAccessSession.updateMany({
        where: { videoAssetId: assetId, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'ASSET_DELETED' },
      }),
      this.prisma.videoAsset.delete({ where: { id: assetId } }),
    ]);

    await this.storage.removeVideoAssetDir(asset.providerVideoId);
    await this.storage.safeUnlink(this.storage.getTempUploadPath(asset.providerVideoId));

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'VIDEO_ASSET_DELETED',
      entityType: 'video_asset',
      entityId: assetId,
      severity: SecuritySeverity.MEDIUM,
      metadata: { providerVideoId: asset.providerVideoId },
    });

    return { deleted: true, id: assetId };
  }

  async listWatermarkProfiles() {
    return this.prisma.watermarkProfile.findMany({
      orderBy: [{ scope: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createWatermarkProfile(dto: UpsertWatermarkProfileDto, actor: AuthenticatedUser) {
    const profile = await this.prisma.watermarkProfile.create({
      data: {
        scope: dto.scope,
        courseId: dto.courseId ?? null,
        lessonId: dto.lessonId ?? null,
        name: dto.name,
        templateText: dto.templateText,
        opacity: dto.opacity,
        fontSize: dto.fontSize,
        moveIntervalSeconds: dto.moveIntervalSeconds,
        rotationDegrees: dto.rotationDegrees ?? -18,
        enabled: dto.enabled ?? true,
        isDefault: dto.isDefault ?? false,
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'WATERMARK_PROFILE_CREATED',
      entityType: 'watermark_profile',
      entityId: profile.id,
      severity: SecuritySeverity.MEDIUM,
    });

    return profile;
  }

  async updateWatermarkProfile(
    profileId: string,
    dto: Partial<UpsertWatermarkProfileDto>,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.prisma.watermarkProfile.findUnique({ where: { id: profileId } });
    if (!existing) {
      throw new AppException({
        code: 'WATERMARK_PROFILE_NOT_FOUND',
        title: 'الملف غير موجود',
        detail: 'لم يتم العثور على إعدادات العلامة المائية المطلوبة.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const updated = await this.prisma.watermarkProfile.update({
      where: { id: profileId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.templateText !== undefined ? { templateText: dto.templateText } : {}),
        ...(dto.opacity !== undefined ? { opacity: dto.opacity } : {}),
        ...(dto.fontSize !== undefined ? { fontSize: dto.fontSize } : {}),
        ...(dto.moveIntervalSeconds !== undefined
          ? { moveIntervalSeconds: dto.moveIntervalSeconds }
          : {}),
        ...(dto.rotationDegrees !== undefined ? { rotationDegrees: dto.rotationDegrees } : {}),
        ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
        ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
      },
    });

    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'WATERMARK_PROFILE_UPDATED',
      entityType: 'watermark_profile',
      entityId: profileId,
      severity: SecuritySeverity.MEDIUM,
    });

    return updated;
  }

  async deleteWatermarkProfile(profileId: string, actor: AuthenticatedUser) {
    const existing = await this.prisma.watermarkProfile.findUnique({ where: { id: profileId } });
    if (!existing) {
      throw new AppException({
        code: 'WATERMARK_PROFILE_NOT_FOUND',
        title: 'الملف غير موجود',
        detail: 'لم يتم العثور على إعدادات العلامة المائية المطلوبة.',
        status: HttpStatus.NOT_FOUND,
      });
    }
    await this.prisma.watermarkProfile.delete({ where: { id: profileId } });
    await this.auditLog.record({
      actorId: actor.userId,
      actorRoleCode: actor.roleCode,
      action: 'WATERMARK_PROFILE_DELETED',
      entityType: 'watermark_profile',
      entityId: profileId,
      severity: SecuritySeverity.MEDIUM,
    });
    return { deleted: true, id: profileId };
  }

  async reportIncident(dto: ReportVideoIncidentDto, actor: AuthenticatedUser, meta: RequestContextMeta) {
    if (dto.accessSessionId) {
      const ownedSession = await this.prisma.videoAccessSession.findUnique({
        where: { id: dto.accessSessionId },
        select: { id: true, userId: true },
      });
      if (!ownedSession || ownedSession.userId !== actor.userId) {
        throw new AppException({
          code: 'IDOR_ACCESS_DENIED',
          title: 'Access Denied',
          detail: 'You can only report incidents for your own playback session.',
          status: HttpStatus.FORBIDDEN,
        });
      }
    }

    const severity =
      dto.incidentType === SecurityIncidentType.WATERMARK_TAMPER_DETECTED ||
      dto.incidentType === SecurityIncidentType.KEY_SCRAPING_ANOMALY
        ? SecuritySeverity.HIGH
        : SecuritySeverity.MEDIUM;

    const incident = await this.prisma.videoSecurityIncident.create({
      data: {
        userId: actor.userId,
        accessSessionId: dto.accessSessionId ?? null,
        incidentType: dto.incidentType,
        severity,
        ipHash: this.crypto.hashContext(meta.ip),
        sanitizedDetails: { clientNote: dto.clientNote ?? null },
      },
    });

    return { recorded: true, incidentId: incident.id };
  }

  async listIncidents() {
    return this.prisma.videoSecurityIncident.findMany({
      include: {
        user: { select: { id: true, academyId: true, fullName: true } },
        videoAsset: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
