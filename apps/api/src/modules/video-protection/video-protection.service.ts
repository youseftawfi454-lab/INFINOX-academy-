import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  LessonType,
  SecurityIncidentType,
  SecuritySeverity,
  VideoAssetStatus,
  WatermarkScope,
} from '@prisma/client';
import { AuditLogService } from '../../common/audit/audit-log.service';
import { CryptoService } from '../../common/crypto/crypto.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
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

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly auditLog: AuditLogService,
    @Inject(STREAM_PROVIDER_ADAPTER) private readonly streamProvider: StreamProviderAdapter,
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

    const manifest = await this.streamProvider.createSignedPlayback({
      providerVideoId: lesson.videoAsset.providerVideoId,
      encryptionMode: lesson.videoAsset.encryptionMode,
      sessionId: session.id,
      contextHash,
      ttlSeconds: this.sessionTtlSeconds,
      qualities: lesson.videoAsset.availableQualities,
      userId: actor.userId,
      lessonId: lesson.id,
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

    const contextHash = this.crypto.hashToken(`${ipHash}:${userAgentHash}:${deviceFingerprintHash}`);
    const renewedManifest = await this.streamProvider.createSignedPlayback({
      providerVideoId: session.videoAsset.providerVideoId,
      encryptionMode: session.videoAsset.encryptionMode,
      sessionId: session.id,
      contextHash,
      ttlSeconds: this.sessionTtlSeconds,
      qualities: session.videoAsset.availableQualities,
      userId: actor.userId,
    });

    return {
      sessionId: session.id,
      status: 'ACTIVE',
      expiresAt: renewedManifest.expiresAt.toISOString(),
      serverTimestamp: now.toISOString(),
      licenseToken: renewedManifest.licenseToken,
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
      orderBy: { createdAt: 'desc' },
    });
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

  async reportIncident(dto: ReportVideoIncidentDto, actor: AuthenticatedUser, meta: RequestContextMeta) {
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
