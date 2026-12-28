#!/usr/bin/env node
/**
 * Offline AES-128 HLS Video Encryptor for INFINOX Trading Academy (cPanel-safe)
 *
 * Encrypts a local .mp4 video on your computer using ffmpeg so cPanel shared hosting
 * never needs ffmpeg or heavy CPU transcoding at runtime.
 *
 * Usage:
 *   node apps/api/scripts/encrypt-video-hls.mjs --input ./lesson.mp4 --video-id intro-lesson-01 --out ./video-storage
 *   node apps/api/scripts/encrypt-video-hls.mjs --input ./lesson.mp4 --video-id intro-lesson-01 --out ./video-storage --transcode
 *
 * Output layout (upload the <videoId> folder into VIDEO_STORAGE_DIR on cPanel, OUTSIDE public_html):
 *   <out>/<videoId>/
 *     playlist.m3u8
 *     keys/
 *       enc.key
 *     segments/
 *       segment_000.ts
 *       segment_001.ts
 *       ...
 */

import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';

const SAFE_VIDEO_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/;

function parseArgs(argv) {
  const args = {
    input: '',
    videoId: '',
    out: path.resolve(process.cwd(), 'video-storage'),
    segmentSeconds: 6,
    transcode: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--input' || token === '-i') {
      args.input = argv[++i] ?? '';
    } else if (token === '--video-id' || token === '-v') {
      args.videoId = argv[++i] ?? '';
    } else if (token === '--out' || token === '-o') {
      args.out = path.resolve(argv[++i] ?? args.out);
    } else if (token === '--segment-seconds' || token === '-s') {
      const parsed = Number(argv[++i]);
      if (Number.isFinite(parsed) && parsed >= 2 && parsed <= 15) {
        args.segmentSeconds = Math.floor(parsed);
      }
    } else if (token === '--transcode') {
      args.transcode = true;
    } else if (token === '--help' || token === '-h') {
      console.log(
        [
          'Usage:',
          '  node apps/api/scripts/encrypt-video-hls.mjs --input <file.mp4> --video-id <safe-id> [--out <dir>] [--segment-seconds 6] [--transcode]',
          '',
          'Options:',
          '  --input, -i            Path to source local MP4 video file',
          '  --video-id, -v         Safe folder/asset ID matching VideoAsset.providerVideoId (letters, numbers, _ and -)',
          '  --out, -o              Output root directory (default: ./video-storage)',
          '  --segment-seconds, -s  HLS segment duration in seconds (2-15, default: 6)',
          '  --transcode            Re-encode to H.264/AAC instead of fast stream copy (-c copy)',
        ].join('\n'),
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${token}`);
    }
  }

  return args;
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!args.input) {
    throw new Error('Missing --input <file.mp4>. Run with --help for usage.');
  }
  const inputPath = path.resolve(args.input);
  if (!existsSync(inputPath)) {
    throw new Error(`Source file not found: ${inputPath}`);
  }

  if (!SAFE_VIDEO_ID_REGEX.test(args.videoId) || args.videoId.includes('..')) {
    throw new Error(
      'Invalid --video-id. Use only letters, numbers, underscores (_), and hyphens (-), max 128 chars.',
    );
  }

  // Verify ffmpeg is available locally.
  const check = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore', shell: false });
  if (check.error || check.status !== 0) {
    throw new Error('ffmpeg is required locally to encrypt videos offline. Please install ffmpeg first.');
  }

  const videoDir = path.resolve(args.out, args.videoId);
  const keysDir = path.resolve(videoDir, 'keys');
  const segmentsDir = path.resolve(videoDir, 'segments');

  if (!videoDir.startsWith(path.resolve(args.out) + path.sep)) {
    throw new Error('Output video directory escapes output root.');
  }

  mkdirSync(keysDir, { recursive: true });
  mkdirSync(segmentsDir, { recursive: true });

  const keyFilePath = path.resolve(keysDir, 'enc.key');
  const playlistPath = path.resolve(videoDir, 'playlist.m3u8');
  const segmentPattern = path.resolve(segmentsDir, 'segment_%03d.ts');

  const keyBytes = randomBytes(16);
  const ivHex = randomBytes(16).toString('hex');
  writeFileSync(keyFilePath, keyBytes, { mode: 0o600 });

  // Place temporary keyinfo outside the upload directory and delete it in finally.
  const tempKeyInfoPath = path.resolve(
    tmpdir(),
    `infinox-hls-keyinfo-${randomBytes(8).toString('hex')}.txt`,
  );
  // Line 1: placeholder URI rewritten dynamically by the API per signed session
  // Line 2: local key file path for ffmpeg encryption
  // Line 3: random 128-bit IV
  writeFileSync(tempKeyInfoPath, `keys/enc.key\n${keyFilePath}\n${ivHex}\n`, { mode: 0o600 });

  const codecArgs = args.transcode
    ? [
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-profile:v', 'main',
        '-level', '4.0',
        '-pix_fmt', 'yuv420p',
        '-g', String(args.segmentSeconds * 30),
        '-sc_threshold', '0',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-ar', '48000',
      ]
    : ['-c', 'copy', '-bsf:v', 'h264_mp4toannexb'];

  const ffmpegArgs = [
    '-y',
    '-i', inputPath,
    '-map', '0:v:0',
    '-map', '0:a:0?',
    ...codecArgs,
    '-hls_time', String(args.segmentSeconds),
    '-hls_playlist_type', 'vod',
    '-hls_list_size', '0',
    '-hls_key_info_file', tempKeyInfoPath,
    '-hls_segment_filename', segmentPattern,
    '-f', 'hls',
    playlistPath,
  ];

  try {
    const result = spawnSync('ffmpeg', ffmpegArgs, {
      stdio: 'inherit',
      shell: false,
    });

    if (result.error) {
      throw result.error;
    }
    if (result.status !== 0) {
      throw new Error(
        `ffmpeg exited with status ${result.status}. If the source uses HEVC/non-H.264 codecs, retry with --transcode.`,
      );
    }
  } finally {
    rmSync(tempKeyInfoPath, { force: true });
  }

  console.log('');
  console.log('Encrypted HLS package created successfully:');
  console.log(`  Folder:   ${videoDir}`);
  console.log(`  Playlist: ${playlistPath}`);
  console.log(`  Key:      ${keyFilePath} (16-byte random AES-128 key, value hidden)`);
  console.log(`  Segments: ${segmentsDir}/segment_000.ts ...`);
  console.log('');
  console.log('Next steps:');
  console.log(`  1. Upload "${args.videoId}/" into VIDEO_STORAGE_DIR on cPanel (default: ~/infinox-api/video-storage/${args.videoId}/, OUTSIDE public_html and app/).`);
  console.log(`  2. Register a VideoAsset with provider="INTERNAL_SANDBOX", encryptionMode="HLS_AES_128", status="ENCRYPTED", providerVideoId="${args.videoId}".`);
}

try {
  main();
} catch (error) {
  console.error(`[encrypt-video-hls] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
