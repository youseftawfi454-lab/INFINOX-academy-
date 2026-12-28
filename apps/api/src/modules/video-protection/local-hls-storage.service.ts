import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { constants, createReadStream, type ReadStream } from 'node:fs';
import { access, mkdir, readFile, realpath, rm, stat, unlink } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { AppException } from '../../common/exceptions/app.exception';
import { PinoLoggerService } from '../../common/logger/pino-logger.service';
import type { AppEnv } from '../../config/env.schema';

const SAFE_VIDEO_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/;
const SAFE_SEGMENT_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}\.(ts|m4s)$/;
const FORBIDDEN_RAW_EXT_REGEX = /\.(mp4|mov|mkv|avi|wmv|flv)(\?|$|#)/i;

export interface ResolvedSegmentStream {
  stream: ReadStream;
  sizeBytes: number;
  contentType: string;
}

export function resolveStorageRootPath(configured?: string | null, cwd = process.cwd()): string {
  const trimmed = (configured ?? '').trim();
  if (trimmed) {
    if (trimmed === '~') return os.homedir();
    if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
      return path.resolve(os.homedir(), trimmed.slice(2));
    }
    return path.resolve(trimmed);
  }
  // On cPanel, app.js chdirs into ~/infinox-api/app -> default resolves to ~/infinox-api/video-storage
  // (outside both public_html/ and app/ so rsync --delete with --exclude='video-storage/' never wipes videos).
  return path.basename(cwd) === 'app'
    ? path.resolve(cwd, '../video-storage')
    : path.resolve(cwd, 'video-storage');
}

@Injectable()
export class LocalHlsStorageService {
  private readonly storageRoot: string;

  constructor(
    config: ConfigService<AppEnv, true>,
    @Optional() logger?: PinoLoggerService,
  ) {
    const configured = config.get('VIDEO_STORAGE_DIR', { infer: true })?.trim();
    this.storageRoot = resolveStorageRootPath(configured);

    logger?.log(
      {
        event: 'video_storage_initialized',
        storageDir: this.storageRoot,
        configuredViaEnv: Boolean(configured),
      },
      'LocalHlsStorageService',
    );
  }

  getStorageRoot(): string {
    return this.storageRoot;
  }

  async checkStorageWritable(): Promise<{ writable: boolean }> {
    try {
      await mkdir(this.storageRoot, { recursive: true, mode: 0o700 });
      await access(this.storageRoot, constants.W_OK | constants.R_OK);
      return { writable: true };
    } catch {
      return { writable: false };
    }
  }

  assertValidVideoId(videoId: string): string {
    const trimmed = String(videoId ?? '').trim();
    if (!SAFE_VIDEO_ID_REGEX.test(trimmed) || trimmed.includes('..')) {
      throw new AppException({
        code: 'INVALID_VIDEO_ID',
        title: 'Invalid Video Identifier',
        detail: 'The requested video identifier is invalid.',
        status: HttpStatus.BAD_REQUEST,
      });
    }
    return trimmed;
  }

  assertValidSegmentName(segmentName: string): string {
    const trimmed = String(segmentName ?? '').trim();
    if (
      !SAFE_SEGMENT_REGEX.test(trimmed) ||
      trimmed.includes('..') ||
      trimmed.includes('/') ||
      trimmed.includes('\\') ||
      FORBIDDEN_RAW_EXT_REGEX.test(trimmed)
    ) {
      throw new AppException({
        code: 'INVALID_SEGMENT_NAME',
        title: 'Invalid Segment Name',
        detail: 'The requested media segment identifier is invalid.',
        status: HttpStatus.BAD_REQUEST,
      });
    }
    return trimmed;
  }

  private resolveContainedPath(...segments: string[]): string {
    const root = path.resolve(this.storageRoot);
    const target = path.resolve(root, ...segments);
    if (!target.startsWith(root + path.sep)) {
      throw new AppException({
        code: 'INVALID_VIDEO_PATH',
        title: 'Invalid Video Path',
        detail: 'Requested path escapes private video storage.',
        status: HttpStatus.BAD_REQUEST,
      });
    }
    return target;
  }

  getTempUploadDir(): string {
    return this.resolveContainedPath('tmp-uploads');
  }

  async ensureTempUploadDir(): Promise<string> {
    await mkdir(this.storageRoot, { recursive: true, mode: 0o700 });
    const dir = this.getTempUploadDir();
    await mkdir(dir, { recursive: true, mode: 0o700 });
    return dir;
  }

  getTempUploadPath(assetId: string): string {
    const safeId = this.assertValidVideoId(assetId);
    return this.resolveContainedPath('tmp-uploads', `${safeId}.mp4`);
  }

  getVideoAssetDir(videoId: string): string {
    const safeVideoId = this.assertValidVideoId(videoId);
    return this.resolveContainedPath(safeVideoId);
  }

  async removeVideoAssetDir(videoId: string): Promise<void> {
    const dir = this.getVideoAssetDir(videoId);
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }

  async safeUnlink(filePath: string): Promise<void> {
    const root = path.resolve(this.storageRoot);
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(root + path.sep)) {
      return;
    }
    await unlink(resolved).catch(() => undefined);
  }

  private async resolveExistingRealFile(...segments: string[]): Promise<string> {
    const candidate = this.resolveContainedPath(...segments);
    let realRoot: string;
    let realTarget: string;

    try {
      realRoot = await realpath(this.storageRoot);
      realTarget = await realpath(candidate);
    } catch {
      throw new AppException({
        code: 'VIDEO_ASSET_FILE_NOT_FOUND',
        title: 'Video Not Available',
        detail: 'Encrypted video files have not been uploaded for this lesson yet.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    if (!realTarget.startsWith(realRoot + path.sep)) {
      throw new AppException({
        code: 'INVALID_VIDEO_PATH',
        title: 'Invalid Video Path',
        detail: 'Requested path escapes private video storage.',
        status: HttpStatus.BAD_REQUEST,
      });
    }

    return realTarget;
  }

  async readRewrittenManifest(videoId: string, signedToken: string): Promise<string> {
    const safeVideoId = this.assertValidVideoId(videoId);
    const manifestPath = await this.resolveExistingRealFile(safeVideoId, 'playlist.m3u8');
    const rawManifest = await readFile(manifestPath, 'utf8');
    return this.rewriteManifest(rawManifest, safeVideoId, signedToken);
  }

  rewriteManifest(rawManifest: string, safeVideoId: string, signedToken: string): string {
    const encodedVideoId = encodeURIComponent(safeVideoId);
    const encodedToken = encodeURIComponent(signedToken);
    const keyUri = `/api/v1/video-stream/${encodedVideoId}/key?tok=${encodedToken}`;

    const lines = rawManifest.replace(/\r\n/g, '\n').split('\n');
    const output: string[] = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        output.push('');
        continue;
      }

      if (line.startsWith('#EXT-X-KEY:')) {
        if (/URI="[^"]*"/i.test(line)) {
          output.push(line.replace(/URI="[^"]*"/i, `URI="${keyUri}"`));
        } else {
          output.push(`${line},URI="${keyUri}"`);
        }
        continue;
      }

      if (line.startsWith('#EXT-X-MAP:')) {
        const uriMatch = line.match(/URI="([^"]+)"/i);
        if (uriMatch?.[1]) {
          const baseName = path.basename(uriMatch[1].split('?')[0]);
          const safeSegment = this.assertValidSegmentName(baseName);
          const segmentUri = `/api/v1/video-stream/${encodedVideoId}/segments/${encodeURIComponent(safeSegment)}?tok=${encodedToken}`;
          output.push(line.replace(/URI="[^"]*"/i, `URI="${segmentUri}"`));
          continue;
        }
      }

      if (line.startsWith('#')) {
        output.push(line);
        continue;
      }

      if (FORBIDDEN_RAW_EXT_REGEX.test(line)) {
        throw new AppException({
          code: 'RAW_VIDEO_BLOCKED',
          title: 'Protected Stream Required',
          detail: 'Raw downloadable video references are forbidden in playlists.',
          status: HttpStatus.FORBIDDEN,
        });
      }

      const segmentBaseName = path.basename(line.split('?')[0]);
      const safeSegment = this.assertValidSegmentName(segmentBaseName);
      output.push(
        `/api/v1/video-stream/${encodedVideoId}/segments/${encodeURIComponent(safeSegment)}?tok=${encodedToken}`,
      );
    }

    return output.join('\n');
  }

  async readAes128Key(videoId: string): Promise<Buffer> {
    const safeVideoId = this.assertValidVideoId(videoId);
    const keyPath = await this.resolveExistingRealFile(safeVideoId, 'keys', 'enc.key');
    const keyBuffer = await readFile(keyPath);

    if (keyBuffer.length !== 16) {
      throw new AppException({
        code: 'VIDEO_KEY_INVALID',
        title: 'Encryption Key Invalid',
        detail: 'Stored AES-128 decryption key must be exactly 16 bytes.',
        status: HttpStatus.INTERNAL_SERVER_ERROR,
      });
    }

    return keyBuffer;
  }

  async openSegmentStream(videoId: string, segmentName: string): Promise<ResolvedSegmentStream> {
    const safeVideoId = this.assertValidVideoId(videoId);
    const safeSegment = this.assertValidSegmentName(segmentName);
    const segmentPath = await this.resolveExistingRealFile(safeVideoId, 'segments', safeSegment);
    const fileStats = await stat(segmentPath);

    if (!fileStats.isFile()) {
      throw new AppException({
        code: 'VIDEO_ASSET_FILE_NOT_FOUND',
        title: 'Segment Not Found',
        detail: 'The requested video segment is not available.',
        status: HttpStatus.NOT_FOUND,
      });
    }

    const contentType = safeSegment.toLowerCase().endsWith('.m4s')
      ? 'video/iso.segment'
      : 'video/mp2t';

    return {
      stream: createReadStream(segmentPath),
      sizeBytes: fileStats.size,
      contentType,
    };
  }
}
