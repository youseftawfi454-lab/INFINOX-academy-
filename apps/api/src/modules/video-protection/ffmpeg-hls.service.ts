import { HttpStatus, Injectable, Optional } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmod, mkdir, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { AppException } from '../../common/exceptions/app.exception';
import { PinoLoggerService } from '../../common/logger/pino-logger.service';
import { LocalHlsStorageService } from './local-hls-storage.service';

const execFileAsync = promisify(execFile);

export interface FfmpegSystemStatus {
  available: boolean;
  version: string | null;
  checkedAt: string;
  messageAr: string;
  messageEn: string;
}

export interface HlsTranscodeResult {
  durationSeconds: number;
  availableQualities: string[];
  segmentCount: number;
  playlistPath: string;
  keyPath: string;
}

/**
 * Pure helper to build FFmpeg HLS AES-128 arguments safely without shell interpolation.
 */
export function buildFfmpegHlsArgs(params: {
  inputMp4Path: string;
  keyInfoPath: string;
  segmentPattern: string;
  playlistPath: string;
}): string[] {
  return [
    '-y',
    '-hide_banner',
    '-loglevel',
    'warning',
    '-fflags',
    '+genpts',
    '-i',
    params.inputMp4Path,
    '-threads',
    '2',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-profile:v',
    'main',
    '-g',
    '60',
    '-keyint_min',
    '60',
    '-sc_threshold',
    '0',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-ac',
    '2',
    '-ar',
    '44100',
    '-f',
    'hls',
    '-hls_time',
    '6',
    '-hls_playlist_type',
    'vod',
    '-hls_flags',
    'independent_segments',
    '-hls_key_info_file',
    params.keyInfoPath,
    '-hls_segment_filename',
    params.segmentPattern,
    params.playlistPath,
  ];
}

export function parseDurationFromText(output: string): number {
  const match = output.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/i);
  if (!match) return 0;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) {
    return 0;
  }
  return Math.max(0, Math.round(hours * 3600 + minutes * 60 + seconds));
}

export function countSegmentsInManifest(manifest: string): number {
  return manifest
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#') && /\.(ts|m4s)(\?|$)/i.test(line))
    .length;
}

@Injectable()
export class FfmpegHlsService {
  private readonly ffmpegBin: string;
  private readonly ffprobeBin: string;
  private cachedStatus: { status: FfmpegSystemStatus; expiresAt: number } | null = null;

  constructor(
    private readonly storage: LocalHlsStorageService,
    @Optional() private readonly logger?: PinoLoggerService,
  ) {
    this.ffmpegBin = (process.env.FFMPEG_PATH || 'ffmpeg').trim() || 'ffmpeg';
    this.ffprobeBin = (process.env.FFPROBE_PATH || 'ffprobe').trim() || 'ffprobe';
  }

  async checkAvailability(forceRefresh = false): Promise<FfmpegSystemStatus> {
    const now = Date.now();
    if (!forceRefresh && this.cachedStatus && this.cachedStatus.expiresAt > now) {
      return this.cachedStatus.status;
    }

    let status: FfmpegSystemStatus;
    try {
      const { stdout, stderr } = await execFileAsync(this.ffmpegBin, ['-version'], {
        timeout: 8_000,
        windowsHide: true,
        maxBuffer: 1024 * 1024,
      });
      const firstLine = (stdout || stderr || '').split(/\r?\n/)[0]?.trim() || '';
      const versionMatch = firstLine.match(/ffmpeg version\s+([^\s]+)/i);
      status = {
        available: true,
        version: versionMatch?.[1] || firstLine.slice(0, 64) || 'installed',
        checkedAt: new Date().toISOString(),
        messageAr: 'خدمة معالجة وحماية الفيديو جاهزة على الخادم.',
        messageEn: 'Video processing service is installed and ready.',
      };
    } catch (error) {
      this.logger?.warn(
        {
          event: 'ffmpeg_unavailable',
          binary: this.ffmpegBin,
          errMessage: error instanceof Error ? error.message : String(error),
        },
        'FfmpegHlsService',
      );
      status = {
        available: false,
        version: null,
        checkedAt: new Date().toISOString(),
        messageAr:
          'أداة معالجة الفيديو (FFmpeg) غير مثبتة على الخادم حاليًا. يرجى مطالبة مسؤول السيرفر بتثبيتها أو ضبط FFMPEG_PATH في ملف البيئة.',
        messageEn:
          'FFmpeg is not installed on the server. Please install FFmpeg or set FFMPEG_PATH in the API environment.',
      };
    }

    this.cachedStatus = { status, expiresAt: now + 60_000 };
    return status;
  }

  async assertAvailableForAdmin(): Promise<FfmpegSystemStatus> {
    const status = await this.checkAvailability();
    if (!status.available) {
      throw new AppException({
        code: 'FFMPEG_NOT_INSTALLED',
        title: 'خدمة معالجة الفيديو غير متوفرة',
        detail: status.messageAr,
        status: HttpStatus.SERVICE_UNAVAILABLE,
      });
    }
    return status;
  }

  private async probeDurationSeconds(inputMp4Path: string): Promise<number> {
    try {
      const { stdout } = await execFileAsync(
        this.ffprobeBin,
        [
          '-v',
          'error',
          '-show_entries',
          'format=duration',
          '-of',
          'default=noprint_wrappers=1:nokey=1',
          inputMp4Path,
        ],
        {
          timeout: 15_000,
          windowsHide: true,
          maxBuffer: 256 * 1024,
        },
      );
      const parsed = Number(stdout.trim());
      if (Number.isFinite(parsed) && parsed > 0) {
        return Math.round(parsed);
      }
    } catch {
      // Fallback to ffmpeg stderr parsing below.
    }

    try {
      await execFileAsync(this.ffmpegBin, ['-i', inputMp4Path, '-f', 'null', '-'], {
        timeout: 15_000,
        windowsHide: true,
        maxBuffer: 1024 * 1024,
      });
    } catch (error) {
      const errStderr =
        error && typeof error === 'object' && 'stderr' in error ? String(error.stderr ?? '') : '';
      const duration = parseDurationFromText(errStderr);
      if (duration > 0) return duration;
    }

    return 0;
  }

  async transcodeMp4ToHlsAes128(params: {
    inputMp4Path: string;
    providerVideoId: string;
  }): Promise<HlsTranscodeResult> {
    await this.assertAvailableForAdmin();

    const safeVideoId = this.storage.assertValidVideoId(params.providerVideoId);
    const assetDir = this.storage.getVideoAssetDir(safeVideoId);
    const keysDir = path.join(assetDir, 'keys');
    const segmentsDir = path.join(assetDir, 'segments');
    const keyPath = path.join(keysDir, 'enc.key');
    const keyInfoPath = path.join(keysDir, 'enc.keyinfo');
    const playlistPath = path.join(assetDir, 'playlist.m3u8');
    const segmentPattern = path.join(segmentsDir, 'seg_%03d.ts');

    // Clean any leftover output directory for this video ID and recreate privately.
    await rm(assetDir, { recursive: true, force: true });
    await mkdir(keysDir, { recursive: true, mode: 0o700 });
    await mkdir(segmentsDir, { recursive: true, mode: 0o700 });

    const aesKey = randomBytes(16);
    const ivHex = randomBytes(16).toString('hex');

    try {
      await writeFile(keyPath, aesKey, { mode: 0o600 });
      try {
        await chmod(keyPath, 0o600);
      } catch {
        // Best effort on filesystems without full POSIX chmod semantics.
      }

      // Line 1: placeholder URI rewritten per-session by LocalHlsStorageService.
      // Line 2: local key file path used by FFmpeg during segmentation.
      // Line 3: random 128-bit hex IV.
      const keyInfoContent = `key.uri\n${keyPath}\n${ivHex}\n`;
      await writeFile(keyInfoPath, keyInfoContent, { encoding: 'utf8', mode: 0o600 });

      const durationSeconds = await this.probeDurationSeconds(params.inputMp4Path);

      const ffmpegArgs = buildFfmpegHlsArgs({
        inputMp4Path: params.inputMp4Path,
        keyInfoPath,
        segmentPattern,
        playlistPath,
      });

      const timeoutMs = Math.max(
        60_000,
        Math.min(30 * 60_000, Number(process.env.VIDEO_TRANSCODE_TIMEOUT_MS || 15 * 60_000)),
      );

      await execFileAsync(this.ffmpegBin, ffmpegArgs, {
        timeout: timeoutMs,
        windowsHide: true,
        maxBuffer: 4 * 1024 * 1024,
      });

      const manifest = await readFile(playlistPath, 'utf8');
      const segmentCount = countSegmentsInManifest(manifest);
      if (segmentCount === 0 || !manifest.includes('#EXT-X-KEY:')) {
        throw new Error('Generated HLS manifest is missing encrypted segments or key metadata.');
      }

      // Always remove temporary keyinfo and original raw MP4 immediately after encryption succeeds.
      await unlink(keyInfoPath).catch(() => undefined);
      await this.storage.safeUnlink(params.inputMp4Path);

      this.logger?.log(
        {
          event: 'video_transcode_completed',
          providerVideoId: safeVideoId,
          durationSeconds,
          segmentCount,
        },
        'FfmpegHlsService',
      );

      return {
        durationSeconds,
        availableQualities: ['auto'],
        segmentCount,
        playlistPath,
        keyPath,
      };
    } catch (error) {
      await unlink(keyInfoPath).catch(() => undefined);
      await rm(assetDir, { recursive: true, force: true }).catch(() => undefined);
      await this.storage.safeUnlink(params.inputMp4Path);

      this.logger?.error(
        {
          event: 'video_transcode_failed',
          providerVideoId: safeVideoId,
          errMessage: error instanceof Error ? error.message : String(error),
        },
        error instanceof Error ? error.stack : undefined,
        'FfmpegHlsService',
      );

      if (error instanceof AppException) {
        throw error;
      }

      throw new AppException({
        code: 'VIDEO_TRANSCODE_FAILED',
        title: 'تعذرت معالجة ملف الفيديو',
        detail: 'فشل تحويل الفيديو إلى صيغة البث المحمي. يرجى التأكد من سلامة ملف MP4 وإعادة المحاولة.',
        status: HttpStatus.UNPROCESSABLE_ENTITY,
      });
    }
  }
}
