import {
  All,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublishStatus, UserStatus, VideoAssetStatus } from '@prisma/client';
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
import {
  createStreamEnvelopeTransform,
  decodeMaskKeyBase64,
  decodeSegmentHandle,
  STREAM_ENVELOPE_MAGIC_LENGTH,
  verifyStreamProof,
  wrapStreamBuffer,
} from './stream-envelope';
import {
  STREAM_MASK_REDIS_PREFIX,
  type StoredStreamMaskRecord,
} from './video-protection.service';

const BLOCKED_DOWNLOADER_UA_REGEX =
  /(?:^|[^a-z0-9])(1dm|adm|idm|internet\s+download\s+manager|wget|curl|aria2|yt-dlp|youtube-dl|ffmpeg|lavf|httpie|python-requests|go-http-client|libwww-perl|jdownloader|fdm)(?:$|[^a-z0-9])/i;

const BLOCKED_SEC_FETCH_DEST = new Set([
  'document',
  'iframe',
  'frame',
  'video',
  'audio',
  'object',
  'embed',
]);

const FORBIDDEN_MEDIA_EXTENSION_REGEX = /\.(m3u8|mpd|ts|m4s|mp4|mov|mkv|avi|key)(\b|$|&|#)/i;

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

  if (!candidateOrigin) {
    return false;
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
    const normalizeOrigin = (origin: string) => origin.trim().replace(/\/+$/, '').toLowerCase();
    const parsedVideoOrigins = rawVideoOrigins
      ? rawVideoOrigins.split(',').map(normalizeOrigin).filter(Boolean)
      : [];
    const corsOrigins = (config.get('CORS_ALLOWED_ORIGINS', { infer: true }) ?? [])
      .map(normalizeOrigin)
      .filter(Boolean);
    this.videoAllowedOrigins = parsedVideoOrigins;
    this.trustedOrigins = Array.from(new Set([...parsedVideoOrigins, ...corsOrigins]));
  }

  private rejectBlockedAccess(detail: string): never {
    throw new AppException({
      code: 'STREAM_ACCESS_DENIED',
      title: 'Playback Restricted',
      detail,
      status: HttpStatus.FORBIDDEN,
    });
  }

  private enforceClientPolicy(req: Request): { streamSession: string; streamProof: string } {
    const rawUrl = typeof req.originalUrl === 'string' ? req.originalUrl : req.url || '';
    if (FORBIDDEN_MEDIA_EXTENSION_REGEX.test(rawUrl)) {
      this.rejectBlockedAccess('Media file extensions are prohibited in protected stream URLs.');
    }

    const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].trim() : '';
    if (!userAgent || isBlockedDownloaderUserAgent(userAgent)) {
      this.rejectBlockedAccess('This content can only be played inside the authorized academy player.');
    }

    const secFetchMode =
      typeof req.headers['sec-fetch-mode'] === 'string'
        ? req.headers['sec-fetch-mode'].trim().toLowerCase()
        : '';
    const secFetchDest =
      typeof req.headers['sec-fetch-dest'] === 'string'
        ? req.headers['sec-fetch-dest'].trim().toLowerCase()
        : '';

    if (secFetchMode === 'navigate' || BLOCKED_SEC_FETCH_DEST.has(secFetchDest)) {
      this.rejectBlockedAccess('Direct browser navigation or media tag streaming is prohibited.');
    }

    const streamSessionRaw = req.headers['x-stream-session'];
    const streamProofRaw = req.headers['x-stream-proof'];
    const streamSession = typeof streamSessionRaw === 'string' ? streamSessionRaw.trim() : '';
    const streamProof = typeof streamProofRaw === 'string' ? streamProofRaw.trim() : '';

    if (!streamSession || !streamProof) {
      this.rejectBlockedAccess('Required stream authorization headers are missing.');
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
      this.rejectBlockedAccess('Playback is only permitted from authorized academy domains.');
    }

    return { streamSession, streamProof };
  }

  private applyDefensiveHeaders(req: Request, res: Response): void {
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const originHeader = typeof req.headers.origin === 'string'
      ? req.headers.origin.trim().replace(/\/+$/, '').toLowerCase()
      : '';
    const allowCrossOrigin =
      originHeader.length > 0 && this.trustedOrigins.includes(originHeader);
    res.setHeader('Cross-Origin-Resource-Policy', allowCrossOrigin ? 'cross-origin' : 'same-site');
  }

  private verifyTokenHeader(videoId: string, streamSessionHeader: string): HlsPlaybackTokenPayload {
    const payload = verifyHlsPlaybackToken(streamSessionHeader, this.signingSecret, { videoId });
    if (!payload) {
      throw new AppException({
        code: 'VIDEO_TOKEN_INVALID',
        title: 'Invalid or Expired Playback Token',
        detail: 'A valid, non-expired playback token is required to stream this video.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }
    return payload;
  }

  private async verifyActiveSession(
    payload: HlsPlaybackTokenPayload,
    videoId: string,
    verifyAccessEntitlements: boolean,
  ): Promise<{ userId: string; videoAssetId: string }> {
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
      return { userId: session.userId, videoAssetId: session.videoAsset.id };
    }

    const roleCode = session.user.role.code;
    const isAdminBypass =
      roleCode === 'SUPER_ADMIN' ||
      roleCode === 'ACADEMY_MANAGER' ||
      roleCode === 'CONTENT_EDITOR';
    if (isAdminBypass) {
      return { userId: session.userId, videoAssetId: session.videoAsset.id };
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

    if (!lesson) {
      throw new AppException({
        code: 'LESSON_NOT_FOUND',
        title: 'Lesson Not Found',
        detail: 'The lesson associated with this playback session no longer exists.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (
      roleCode === 'INSTRUCTOR' &&
      lesson.module.course.instructor.userId === session.userId
    ) {
      return { userId: session.userId, videoAssetId: session.videoAsset.id };
    }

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

    if (lesson.isPreview) {
      return { userId: session.userId, videoAssetId: session.videoAsset.id };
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

    return { userId: session.userId, videoAssetId: session.videoAsset.id };
  }

  private async resolveAndVerifySessionMask(params: {
    payload: HlsPlaybackTokenPayload;
    sessionMeta: { userId: string; videoAssetId: string };
    videoId: string;
    resource: string;
    streamProof: string;
  }): Promise<Buffer> {
    let maskKeyBase64: string | null = null;

    const stored = await this.redis.getJson<StoredStreamMaskRecord>(
      `${STREAM_MASK_REDIS_PREFIX}${params.payload.sid}`,
    );

    if (stored) {
      if (
        stored.userId !== params.sessionMeta.userId ||
        stored.videoAssetId !== params.sessionMeta.videoAssetId
      ) {
        this.rejectBlockedAccess('Playback mask key does not match this session.');
      }
      maskKeyBase64 = stored.maskKeyBase64;
    } else if (params.payload.mk) {
      try {
        maskKeyBase64 = this.crypto.decryptSecret(params.payload.mk);
      } catch {
        maskKeyBase64 = null;
      }
    }

    const maskKey = maskKeyBase64 ? decodeMaskKeyBase64(maskKeyBase64) : null;
    if (!maskKey) {
      throw new AppException({
        code: 'VIDEO_SESSION_EXPIRED',
        title: 'Playback Session Expired',
        detail: 'Stream mask key expired or unavailable. Refresh the lesson to continue.',
        status: HttpStatus.UNAUTHORIZED,
      });
    }

    const proofValid = verifyStreamProof({
      receivedProof: params.streamProof,
      maskKey,
      sessionId: params.payload.sid,
      videoId: params.videoId,
      resource: params.resource,
    });

    if (!proofValid) {
      this.rejectBlockedAccess('Invalid stream authorization proof.');
    }

    return maskKey;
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

  // Strictly block legacy plain .m3u8 / .key / .ts bypass routes and direct GET access.
  @All(':videoId/playlist.m3u8')
  @ApiOperation({ summary: 'Blocked legacy playlist route' })
  blockLegacyPlaylist(@Req() req: Request, @Res() res: Response): never {
    this.applyDefensiveHeaders(req, res);
    this.rejectBlockedAccess('Legacy unmasked playlist endpoints are permanently disabled.');
  }

  @All(':videoId/key')
  @ApiOperation({ summary: 'Blocked legacy key route' })
  blockLegacyKey(@Req() req: Request, @Res() res: Response): never {
    this.applyDefensiveHeaders(req, res);
    this.rejectBlockedAccess('Legacy unmasked key endpoints are permanently disabled.');
  }

  @All(':videoId/segments/:segment')
  @ApiOperation({ summary: 'Blocked legacy segment route' })
  blockLegacySegment(@Req() req: Request, @Res() res: Response): never {
    this.applyDefensiveHeaders(req, res);
    this.rejectBlockedAccess('Legacy unmasked segment endpoints are permanently disabled.');
  }

  @Get(':videoId/m')
  @ApiOperation({ summary: 'Block direct GET requests to protected manifest endpoint' })
  blockGetManifest(@Req() req: Request, @Res() res: Response): never {
    this.applyDefensiveHeaders(req, res);
    this.rejectBlockedAccess('Direct GET requests to stream resources are prohibited.');
  }

  @Get(':videoId/k')
  @ApiOperation({ summary: 'Block direct GET requests to protected key endpoint' })
  blockGetKey(@Req() req: Request, @Res() res: Response): never {
    this.applyDefensiveHeaders(req, res);
    this.rejectBlockedAccess('Direct GET requests to stream resources are prohibited.');
  }

  @Get(':videoId/c/:chunkId')
  @ApiOperation({ summary: 'Block direct GET requests to protected segment endpoint' })
  blockGetChunk(@Req() req: Request, @Res() res: Response): never {
    this.applyDefensiveHeaders(req, res);
    this.rejectBlockedAccess('Direct GET requests to stream resources are prohibited.');
  }

  @Put(':videoId/m')
  @Patch(':videoId/m')
  @Delete(':videoId/m')
  @ApiOperation({ summary: 'Block unsupported HTTP methods on protected manifest endpoint' })
  blockUnsupportedManifestMethod(@Req() req: Request, @Res() res: Response): never {
    this.applyDefensiveHeaders(req, res);
    this.rejectBlockedAccess('Unsupported HTTP method for protected stream resource.');
  }

  @Put(':videoId/k')
  @Patch(':videoId/k')
  @Delete(':videoId/k')
  @ApiOperation({ summary: 'Block unsupported HTTP methods on protected key endpoint' })
  blockUnsupportedKeyMethod(@Req() req: Request, @Res() res: Response): never {
    this.applyDefensiveHeaders(req, res);
    this.rejectBlockedAccess('Unsupported HTTP method for protected stream resource.');
  }

  @Put(':videoId/c/:chunkId')
  @Patch(':videoId/c/:chunkId')
  @Delete(':videoId/c/:chunkId')
  @ApiOperation({ summary: 'Block unsupported HTTP methods on protected segment endpoint' })
  blockUnsupportedChunkMethod(@Req() req: Request, @Res() res: Response): never {
    this.applyDefensiveHeaders(req, res);
    this.rejectBlockedAccess('Unsupported HTTP method for protected stream resource.');
  }

  @Post(':videoId/m')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 60, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Deliver binary-masked HLS AES-128 manifest via hardened POST endpoint' })
  async getMaskedManifest(
    @Param('videoId') videoId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    this.applyDefensiveHeaders(req, res);
    const { streamSession, streamProof } = this.enforceClientPolicy(req);
    const safeVideoId = this.storage.assertValidVideoId(videoId);
    const payload = this.verifyTokenHeader(safeVideoId, streamSession);
    await this.enforceStreamRateLimit('manifest', payload.sid, req, 30, 60);
    const sessionMeta = await this.verifyActiveSession(payload, safeVideoId, true);
    const maskKey = await this.resolveAndVerifySessionMask({
      payload,
      sessionMeta,
      videoId: safeVideoId,
      resource: 'm',
      streamProof,
    });

    const rewritten = await this.storage.readRewrittenManifest(safeVideoId);
    const enveloped = wrapStreamBuffer(Buffer.from(rewritten, 'utf8'), maskKey);

    this.applyDefensiveHeaders(req, res);
    res
      .status(HttpStatus.OK)
      .setHeader('Content-Length', String(enveloped.length))
      .send(enveloped);
  }

  @Post(':videoId/k')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 40, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Deliver binary-masked AES-128 decryption key via hardened POST endpoint' })
  async getMaskedDecryptionKey(
    @Param('videoId') videoId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    this.applyDefensiveHeaders(req, res);
    const { streamSession, streamProof } = this.enforceClientPolicy(req);
    const safeVideoId = this.storage.assertValidVideoId(videoId);
    const payload = this.verifyTokenHeader(safeVideoId, streamSession);
    await this.enforceStreamRateLimit('key', payload.sid, req, 20, 60);
    const sessionMeta = await this.verifyActiveSession(payload, safeVideoId, false);
    const maskKey = await this.resolveAndVerifySessionMask({
      payload,
      sessionMeta,
      videoId: safeVideoId,
      resource: 'k',
      streamProof,
    });

    const keyBuffer = await this.storage.readAes128Key(safeVideoId);
    const enveloped = wrapStreamBuffer(keyBuffer, maskKey);

    this.applyDefensiveHeaders(req, res);
    res
      .status(HttpStatus.OK)
      .setHeader('Content-Length', String(enveloped.length))
      .send(enveloped);
  }

  @Post(':videoId/c/:chunkId')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 360, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Stream binary-masked AES-128 encrypted HLS segment via hardened POST endpoint' })
  async getMaskedSegment(
    @Param('videoId') videoId: string,
    @Param('chunkId') chunkId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    this.applyDefensiveHeaders(req, res);
    const { streamSession, streamProof } = this.enforceClientPolicy(req);
    const safeVideoId = this.storage.assertValidVideoId(videoId);
    const decodedSegment = decodeSegmentHandle(chunkId);
    if (!decodedSegment) {
      throw new AppException({
        code: 'INVALID_SEGMENT_NAME',
        title: 'Invalid Segment Name',
        detail: 'The requested media segment identifier is invalid.',
        status: HttpStatus.BAD_REQUEST,
      });
    }
    const safeSegment = this.storage.assertValidSegmentName(decodedSegment);
    const payload = this.verifyTokenHeader(safeVideoId, streamSession);
    await this.enforceStreamRateLimit('segment', payload.sid, req, 300, 60);
    const sessionMeta = await this.verifyActiveSession(payload, safeVideoId, false);
    const maskKey = await this.resolveAndVerifySessionMask({
      payload,
      sessionMeta,
      videoId: safeVideoId,
      resource: `c/${chunkId.trim()}`,
      streamProof,
    });

    const { stream, sizeBytes } = await this.storage.openSegmentStream(
      safeVideoId,
      safeSegment,
    );
    const envelopeTransform = createStreamEnvelopeTransform(maskKey);

    this.applyDefensiveHeaders(req, res);
    res
      .status(HttpStatus.OK)
      .setHeader('Content-Length', String(STREAM_ENVELOPE_MAGIC_LENGTH + sizeBytes));

    const cleanupStreams = () => {
      if (!stream.destroyed) {
        stream.destroy();
      }
      if (!envelopeTransform.destroyed) {
        envelopeTransform.destroy();
      }
    };

    res.on('close', cleanupStreams);

    const onStreamError = () => {
      cleanupStreams();
      if (!res.headersSent) {
        res.status(HttpStatus.NOT_FOUND).json({
          status: HttpStatus.NOT_FOUND,
          code: 'VIDEO_ASSET_FILE_NOT_FOUND',
          title: 'Segment Not Available',
          detail: 'The requested encrypted video segment could not be read.',
        });
      } else if (!res.writableEnded) {
        res.end();
      }
    };

    stream.on('error', onStreamError);
    envelopeTransform.on('error', onStreamError);

    stream.pipe(envelopeTransform).pipe(res);
  }
}
