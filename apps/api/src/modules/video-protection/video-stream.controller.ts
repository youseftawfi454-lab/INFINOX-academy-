import {
  Controller,
  Get,
  HttpStatus,
  Param,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserStatus, VideoAssetStatus } from '@prisma/client';
import type { Request, Response } from 'express';
import { CryptoService } from '../../common/crypto/crypto.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { RateLimit } from '../../common/throttler/redis-throttler.guard';
import type { AppEnv } from '../../config/env.schema';
import { Public } from '../auth/decorators/auth.decorators';
import {
  resolveVideoSigningSecret,
  verifyHlsPlaybackToken,
  type HlsPlaybackTokenPayload,
} from './adapters/stream-provider.adapter';
import { LocalHlsStorageService } from './local-hls-storage.service';

const BLOCKED_DOWNLOADER_UA_REGEX =
  /\b(1dm|adm|idm|internet download manager|wget|curl|aria2|yt-dlp|youtube-dl|ffmpeg|httpie|python-requests|go-http-client|libwww-perl)\b/i;

export function extractOriginFromUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function isBlockedDownloaderUserAgent(userAgent: string | undefined): boolean {
  if (!userAgent || typeof userAgent !== 'string') return false;
  return BLOCKED_DOWNLOADER_UA_REGEX.test(userAgent);
}

export function isAllowedStreamOrigin(params: {
  originHeader?: string;
  refererHeader?: string;
  requestHost?: string;
  allowedOrigins: string[];
}): boolean {
  const candidateOrigin =
    extractOriginFromUrl(params.originHeader) || extractOriginFromUrl(params.refererHeader);

  // Native iOS/Android players or same-site HLS requests may omit Origin/Referer.
  if (!candidateOrigin) {
    return true;
  }

  const normalizedAllowed = new Set(
    params.allowedOrigins.map((origin) => origin.trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean),
  );

  if (normalizedAllowed.has(candidateOrigin)) {
    return true;
  }

  if (params.requestHost) {
    const cleanHost = params.requestHost.split(',')[0].trim().toLowerCase();
    try {
      const candidateHost = new URL(candidateOrigin).host.toLowerCase();
      if (candidateHost === cleanHost) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

@ApiTags('Protected HLS Video Delivery')
@Public()
@Controller('video-stream')
export class VideoStreamController {
  private readonly signingSecret: string;
  private readonly videoAllowedOrigins: string[];
  private readonly trustedOrigins: string[];

  constructor(
    private readonly storage: LocalHlsStorageService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly crypto: CryptoService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {
    this.signingSecret = resolveVideoSigningSecret(config);
    const rawVideoOrigins = config.get('VIDEO_ALLOWED_ORIGINS', { infer: true })?.trim();
    const parsedVideoOrigins = rawVideoOrigins
      ? rawVideoOrigins.split(',').map((item) => item.trim()).filter(Boolean)
      : [];
    const corsOrigins = config.get('CORS_ALLOWED_ORIGINS', { infer: true }) ?? [];
    this.videoAllowedOrigins = parsedVideoOrigins;
    this.trustedOrigins = Array.from(new Set([...parsedVideoOrigins, ...corsOrigins]));
  }

  private enforceClientPolicy(req: Request): void {
    const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    if (isBlockedDownloaderUserAgent(userAgent)) {
      throw new AppException({
        code: 'STREAM_ACCESS_DENIED',
        title: 'Playback Restricted',
        detail: 'This content can only be played inside the authorized academy player.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    const requestHost =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host']
        : req.headers.host) || '';

    const originOk = isAllowedStreamOrigin({
      originHeader: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      refererHeader: typeof req.headers.referer === 'string' ? req.headers.referer : undefined,
      requestHost,
      allowedOrigins: this.trustedOrigins,
    });

    if (!originOk) {
      throw new AppException({
        code: 'STREAM_ACCESS_DENIED',
        title: 'Playback Restricted',
        detail: 'Playback is only permitted from authorized academy domains.',
        status: HttpStatus.FORBIDDEN,
      });
    }
  }

  private applyDefensiveHeaders(req: Request, res: Response): void {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const allowCrossOrigin =
      originHeader.length > 0 && this.videoAllowedOrigins.includes(originHeader);
    res.setHeader('Cross-Origin-Resource-Policy', allowCrossOrigin ? 'cross-origin' : 'same-site');
  }

  private extractAndVerifyToken(
    videoId: string,
    queryToken: string | undefined,
    req: Request,
  ): { token: string; payload: HlsPlaybackTokenPayload } {
    const headerLicenseRaw = req.headers['x-playback-license'];
    const headerToken =
      typeof headerLicenseRaw === 'string' && headerLicenseRaw.trim().length > 0
        ? headerLicenseRaw.trim()
        : undefined;

    // Prefer refreshed X-Playback-License header (sent by hls.js after heartbeat renewal),
    // falling back to query token for Safari/iOS native HLS.
    const candidates = [headerToken, queryToken].filter(
      (value): value is string => typeof value === 'string' && value.trim().length > 0,
    );

    for (const candidate of candidates) {
      const payload = verifyHlsPlaybackToken(candidate, this.signingSecret, { videoId });
      if (payload) {
        return { token: candidate, payload };
      }
    }

    throw new AppException({
      code: 'VIDEO_TOKEN_INVALID',
      title: 'Invalid or Expired Playback Token',
      detail: 'A valid, non-expired playback token is required to stream this video.',
      status: HttpStatus.UNAUTHORIZED,
    });
  }

  private async verifyActiveSession(
    payload: HlsPlaybackTokenPayload,
    videoId: string,
    verifyAccessEntitlements: boolean,
  ): Promise<void> {
    const now = new Date();
    const session = await this.prisma.videoAccessSession.findUnique({
      where: { id: payload.sid },
      include: {
        videoAsset: {
          select: { id: true, providerVideoId: true, status: true },
        },
        user: {
          select: {
            id: true,
            status: true,
            role: { select: { code: true } },
            accountTier: { include: { entitlement: true } },
          },
        },
      },
    });

    if (
      !session ||
      session.userId !== payload.uid ||
      session.videoAsset.providerVideoId !== videoId
    ) {
      throw new AppException({
        code: 'VIDEO_SESSION_INVALID',
        title: 'Playback Session Invalid',
        detail: 'Playback session does not match this video or account.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    if (session.revokedAt) {
      throw new AppException({
        code: 'VIDEO_SESSION_REVOKED',
        title: 'Playback Session Revoked',
        detail: 'This playback session was revoked due to device limit or sign-out.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    if (session.expiresAt <= now) {
      throw new AppException({
        code: 'VIDEO_SESSION_EXPIRED',
        title: 'Playback Session Expired',
        detail: 'Playback session expired. Refresh the lesson to continue.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    if (
      session.user.status === UserStatus.SUSPENDED ||
      session.user.status === UserStatus.LOCKED
    ) {
      throw new AppException({
        code: 'AUTH_ACCOUNT_RESTRICTED',
        title: 'Account Restricted',
        detail: 'This account is not permitted to stream protected videos.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    if (session.videoAsset.status !== VideoAssetStatus.ENCRYPTED) {
      throw new AppException({
        code: 'VIDEO_NOT_READY',
        title: 'Video Not Ready',
        detail: 'This video asset is not ready for encrypted playback.',
        status: HttpStatus.CONFLICT,
      });
    }

    if (!verifyAccessEntitlements || !payload.lid) {
      return;
    }

    const roleCode = session.user.role.code;
    const isAdminBypass =
      roleCode === 'SUPER_ADMIN' ||
      roleCode === 'ACADEMY_MANAGER' ||
      roleCode === 'CONTENT_EDITOR';
    if (isAdminBypass) {
      return;
    }

    const lesson = await this.prisma.lesson.findUnique({
      where: { id: payload.lid },
      include: {
        module: {
          include: {
            course: {
              include: { level: true, instructor: { select: { userId: true } } },
            },
          },
        },
      },
    });

    if (!lesson || lesson.isPreview) {
      return;
    }

    if (
      roleCode === 'INSTRUCTOR' &&
      lesson.module.course.instructor.userId === session.userId
    ) {
      return;
    }

    const enrollment = await this.prisma.enrollment.findUnique({
      where: {
        userId_courseId: {
          userId: session.userId,
          courseId: lesson.module.courseId,
        },
      },
      select: { id: true },
    });

    if (!enrollment) {
      throw new AppException({
        code: 'ENROLLMENT_REQUIRED',
        title: 'Enrollment Required',
        detail: 'Enrollment is required to access this protected lesson.',
        status: HttpStatus.FORBIDDEN,
      });
    }
  }

  private async enforceStreamRateLimit(
    kind: 'manifest' | 'key' | 'segment',
    sessionId: string,
    req: Request,
    limit: number,
    windowSeconds: number,
  ): Promise<void> {
    const ipHash = this.crypto.hashContext(req.ip);
    const key = `rl:hls:${kind}:${sessionId}:${ipHash}`;
    const { count, ttl } = await this.redis.incrementWithWindow(key, windowSeconds);
    if (count > limit) {
      throw new AppException({
        code: 'RATE_LIMITED',
        title: 'Too Many Video Requests',
        detail: `Too many stream ${kind} requests. Retry in ${ttl} second(s).`,
        status: HttpStatus.TOO_MANY_REQUESTS,
      });
    }
  }

  @Get(':videoId/playlist.m3u8')
  @RateLimit({ limit: 60, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Deliver signed HLS AES-128 playlist with dynamically rewritten URIs' })
  async getPlaylist(
    @Param('videoId') videoId: string,
    @Query('tok') queryToken: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    this.enforceClientPolicy(req);
    const safeVideoId = this.storage.assertValidVideoId(videoId);
    const { token, payload } = this.extractAndVerifyToken(safeVideoId, queryToken, req);
    await this.enforceStreamRateLimit('manifest', payload.sid, req, 30, 60);
    await this.verifyActiveSession(payload, safeVideoId, true);

    const rewritten = await this.storage.readRewrittenManifest(safeVideoId, token);
    this.applyDefensiveHeaders(req, res);
    res
      .status(HttpStatus.OK)
      .setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8')
      .send(rewritten);
  }

  @Get(':videoId/key')
  @RateLimit({ limit: 40, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Deliver AES-128 decryption key for an active signed playback session' })
  async getDecryptionKey(
    @Param('videoId') videoId: string,
    @Query('tok') queryToken: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    this.enforceClientPolicy(req);
    const safeVideoId = this.storage.assertValidVideoId(videoId);
    const { payload } = this.extractAndVerifyToken(safeVideoId, queryToken, req);
    await this.enforceStreamRateLimit('key', payload.sid, req, 20, 60);
    await this.verifyActiveSession(payload, safeVideoId, false);

    const keyBuffer = await this.storage.readAes128Key(safeVideoId);
    this.applyDefensiveHeaders(req, res);
    res
      .status(HttpStatus.OK)
      .setHeader('Content-Type', 'application/octet-stream')
      .setHeader('Content-Length', String(keyBuffer.length))
      .send(keyBuffer);
  }

  @Get(':videoId/segments/:segment')
  @RateLimit({ limit: 360, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Stream an AES-128 encrypted HLS segment for an active signed session' })
  async getSegment(
    @Param('videoId') videoId: string,
    @Param('segment') segment: string,
    @Query('tok') queryToken: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    this.enforceClientPolicy(req);
    const safeVideoId = this.storage.assertValidVideoId(videoId);
    const safeSegment = this.storage.assertValidSegmentName(segment);
    const { payload } = this.extractAndVerifyToken(safeVideoId, queryToken, req);
    await this.enforceStreamRateLimit('segment', payload.sid, req, 300, 60);
    await this.verifyActiveSession(payload, safeVideoId, false);

    const { stream, sizeBytes, contentType } = await this.storage.openSegmentStream(
      safeVideoId,
      safeSegment,
    );

    this.applyDefensiveHeaders(req, res);
    res
      .status(HttpStatus.OK)
      .setHeader('Content-Type', contentType)
      .setHeader('Content-Length', String(sizeBytes));

    res.on('close', () => {
      if (!stream.destroyed) {
        stream.destroy();
      }
    });
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(HttpStatus.NOT_FOUND).json({
          status: HttpStatus.NOT_FOUND,
          code: 'VIDEO_ASSET_FILE_NOT_FOUND',
          title: 'Segment Not Available',
          detail: 'The requested encrypted video segment could not be read.',
        });
      } else {
        res.end();
      }
    });

    stream.pipe(res);
  }
}
