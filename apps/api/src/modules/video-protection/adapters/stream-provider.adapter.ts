import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VideoEncryptionMode, VideoProvider } from '@prisma/client';
import { createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AppEnv } from '../../../config/env.schema';

export interface SignedPlaybackManifest {
  provider: VideoProvider;
  encryptionMode: VideoEncryptionMode;
  manifestUrl: string;
  manifestType: 'HLS' | 'DASH';
  licenseToken: string;
  maskKey?: string;
  expiresAt: Date;
  allowedQualities: string[];
}

export interface HlsPlaybackTokenPayload {
  v: 1;
  typ: 'hls';
  uid: string;
  vid: string;
  lid?: string;
  sid: string;
  ctx: string;
  mk?: string;
  iat: number;
  exp: number;
}

export interface StreamProviderAdapter {
  readonly provider: VideoProvider;
  createSignedPlayback(input: {
    providerVideoId: string;
    encryptionMode: VideoEncryptionMode;
    sessionId: string;
    contextHash: string;
    ttlSeconds: number;
    qualities: string[];
    userId?: string;
    lessonId?: string;
    encryptedMaskKey?: string;
  }): Promise<SignedPlaybackManifest>;
  revokePlayback(providerVideoId: string, sessionId: string): Promise<void>;
}

const FORBIDDEN_RAW_EXT = /\.(mp4|mov|mkv|avi|wmv|flv)(\?|$)/i;

function assertNoRawVideoUrl(url: string): void {
  if (FORBIDDEN_RAW_EXT.test(url)) {
    throw new InternalServerErrorException(
      'Stream provider violated zero-MP4 security policy.',
    );
  }
}

export function resolveVideoSigningSecret(config: ConfigService<AppEnv, true>): string {
  const dedicated =
    config.get('VIDEO_SIGNING_SECRET', { infer: true })?.trim() ||
    process.env.VIDEO_SIGNING_SECRET?.trim() ||
    '';
  if (dedicated) {
    return dedicated;
  }
  const pepperSecret = config.get('HASH_PEPPER_SECRET', { infer: true });
  return Buffer.from(
    hkdfSync(
      'sha256',
      Buffer.from(pepperSecret, 'utf8'),
      Buffer.alloc(0),
      Buffer.from('infinox:video-signing:v1', 'utf8'),
      32,
    ),
  ).toString('hex');
}

export function signHlsPlaybackToken(
  payload: Omit<HlsPlaybackTokenPayload, 'v' | 'typ' | 'iat' | 'exp'>,
  signingSecret: string,
  ttlSeconds: number,
): { token: string; expiresAt: Date } {
  const nowEpoch = Math.floor(Date.now() / 1000);
  const safeTtl = Math.max(60, Math.min(900, Math.floor(ttlSeconds)));
  const expEpoch = nowEpoch + safeTtl;
  const fullPayload: HlsPlaybackTokenPayload = {
    v: 1,
    typ: 'hls',
    uid: payload.uid,
    vid: payload.vid,
    ...(payload.lid ? { lid: payload.lid } : {}),
    sid: payload.sid,
    ctx: payload.ctx.slice(0, 24),
    ...(payload.mk ? { mk: payload.mk } : {}),
    iat: nowEpoch,
    exp: expEpoch,
  };

  const payloadB64 = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signatureB64 = createHmac('sha256', signingSecret).update(payloadB64).digest('base64url');
  return {
    token: `${payloadB64}.${signatureB64}`,
    expiresAt: new Date(expEpoch * 1000),
  };
}

export function verifyHlsPlaybackToken(
  token: string | undefined,
  signingSecret: string,
  expected?: { videoId?: string },
): HlsPlaybackTokenPayload | null {
  if (!token || typeof token !== 'string' || !signingSecret) {
    return null;
  }

  const parts = token.trim().split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [payloadB64, receivedSigB64] = parts;
  if (!payloadB64 || !receivedSigB64) {
    return null;
  }

  const expectedSigBuf = createHmac('sha256', signingSecret).update(payloadB64).digest();
  let receivedSigBuf: Buffer;
  try {
    receivedSigBuf = Buffer.from(receivedSigB64, 'base64url');
  } catch {
    return null;
  }

  if (expectedSigBuf.length !== receivedSigBuf.length) {
    return null;
  }
  if (!timingSafeEqual(expectedSigBuf, receivedSigBuf)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') {
    return null;
  }

  const candidate = parsed as Partial<HlsPlaybackTokenPayload>;
  const nowEpoch = Math.floor(Date.now() / 1000);
  if (
    candidate.v !== 1 ||
    candidate.typ !== 'hls' ||
    typeof candidate.uid !== 'string' ||
    !candidate.uid ||
    typeof candidate.vid !== 'string' ||
    !candidate.vid ||
    typeof candidate.sid !== 'string' ||
    !candidate.sid ||
    typeof candidate.ctx !== 'string' ||
    typeof candidate.exp !== 'number' ||
    !Number.isFinite(candidate.exp) ||
    candidate.exp <= nowEpoch
  ) {
    return null;
  }

  if (expected?.videoId && candidate.vid !== expected.videoId) {
    return null;
  }

  return candidate as HlsPlaybackTokenPayload;
}

@Injectable()
export class LocalHlsAes128ProviderAdapter implements StreamProviderAdapter {
  readonly provider = VideoProvider.INTERNAL_SANDBOX;

  constructor(private readonly signingSecret: string) {}

  async createSignedPlayback(input: {
    providerVideoId: string;
    encryptionMode: VideoEncryptionMode;
    sessionId: string;
    contextHash: string;
    ttlSeconds: number;
    qualities: string[];
    userId?: string;
    lessonId?: string;
    encryptedMaskKey?: string;
  }): Promise<SignedPlaybackManifest> {
    const { token, expiresAt } = signHlsPlaybackToken(
      {
        uid: input.userId ?? 'session-bound',
        vid: input.providerVideoId,
        lid: input.lessonId,
        sid: input.sessionId,
        ctx: input.contextHash,
        mk: input.encryptedMaskKey,
      },
      this.signingSecret,
      input.ttlSeconds,
    );

    // Extensionless manifest endpoint; requires POST + X-Stream-Session + X-Stream-Proof headers
    // and never embeds tokens or media extensions in the URL or query string.
    const manifestUrl = `/api/v1/video-stream/${encodeURIComponent(input.providerVideoId)}/m`;

    assertNoRawVideoUrl(manifestUrl);

    return {
      provider: this.provider,
      encryptionMode:
        input.encryptionMode === VideoEncryptionMode.NONE_MOCK
          ? VideoEncryptionMode.HLS_AES_128
          : input.encryptionMode,
      manifestUrl,
      manifestType: 'HLS',
      licenseToken: token,
      expiresAt,
      allowedQualities: input.qualities.length ? input.qualities : ['auto'],
    };
  }

  async revokePlayback(_providerVideoId: string, _sessionId: string): Promise<void> {
    return Promise.resolve();
  }
}

@Injectable()
export class MockStreamProviderAdapter implements StreamProviderAdapter {
  readonly provider = VideoProvider.INTERNAL_SANDBOX;

  constructor(private readonly signingSecret: string) {}

  async createSignedPlayback(input: {
    providerVideoId: string;
    encryptionMode: VideoEncryptionMode;
    sessionId: string;
    contextHash: string;
    ttlSeconds: number;
    qualities: string[];
    userId?: string;
    lessonId?: string;
  }): Promise<SignedPlaybackManifest> {
    const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
    const expEpoch = Math.floor(expiresAt.getTime() / 1000);
    const sigPayload = `${input.providerVideoId}:${input.sessionId}:${input.contextHash}:${expEpoch}`;
    const sig = createHmac('sha256', this.signingSecret).update(sigPayload).digest('hex');

    const manifestUrl =
      `https://stream-sandbox.infinox.internal/hls/${encodeURIComponent(input.providerVideoId)}/master.m3u8` +
      `?sid=${encodeURIComponent(input.sessionId)}&exp=${expEpoch}&ctx=${input.contextHash.slice(0, 24)}&sig=${sig}`;

    assertNoRawVideoUrl(manifestUrl);

    const licenseToken = createHmac('sha256', this.signingSecret)
      .update(`lic:${sigPayload}:${randomBytes(8).toString('hex')}`)
      .digest('base64url');

    return {
      provider: this.provider,
      encryptionMode: input.encryptionMode,
      manifestUrl,
      manifestType: 'HLS',
      licenseToken,
      expiresAt,
      allowedQualities: input.qualities.length ? input.qualities : ['360p', '480p', '720p', '1080p'],
    };
  }

  async revokePlayback(_providerVideoId: string, _sessionId: string): Promise<void> {
    return Promise.resolve();
  }
}

@Injectable()
export class CloudflareStreamProviderAdapter implements StreamProviderAdapter {
  readonly provider = VideoProvider.CLOUDFLARE_STREAM;

  constructor(
    private readonly customerCode: string,
    private readonly signingKeyPemOrSecret: string,
  ) {}

  async createSignedPlayback(input: {
    providerVideoId: string;
    encryptionMode: VideoEncryptionMode;
    sessionId: string;
    contextHash: string;
    ttlSeconds: number;
    qualities: string[];
    userId?: string;
    lessonId?: string;
  }): Promise<SignedPlaybackManifest> {
    const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
    const expEpoch = Math.floor(expiresAt.getTime() / 1000);
    const tokenPayload = Buffer.from(
      JSON.stringify({
        sub: input.providerVideoId,
        exp: expEpoch,
        nbf: expEpoch - input.ttlSeconds - 5,
        sid: input.sessionId,
        ctx: input.contextHash.slice(0, 24),
        downloadable: false,
      }),
    ).toString('base64url');
    const sig = createHmac('sha256', this.signingKeyPemOrSecret)
      .update(tokenPayload)
      .digest('base64url');
    const signedToken = `${tokenPayload}.${sig}`;
    const manifestUrl = `https://customer-${encodeURIComponent(this.customerCode)}.cloudflarestream.com/${signedToken}/manifest/video.m3u8`;

    assertNoRawVideoUrl(manifestUrl);

    return {
      provider: this.provider,
      encryptionMode: input.encryptionMode,
      manifestUrl,
      manifestType: 'HLS',
      licenseToken: signedToken,
      expiresAt,
      allowedQualities: input.qualities.length ? input.qualities : ['360p', '480p', '720p', '1080p'],
    };
  }

  async revokePlayback(_providerVideoId: string, _sessionId: string): Promise<void> {
    return Promise.resolve();
  }
}

@Injectable()
export class MuxStreamProviderAdapter implements StreamProviderAdapter {
  readonly provider = VideoProvider.MUX;

  constructor(
    private readonly signingKeyId: string,
    private readonly signingSecret: string,
  ) {}

  async createSignedPlayback(input: {
    providerVideoId: string;
    encryptionMode: VideoEncryptionMode;
    sessionId: string;
    contextHash: string;
    ttlSeconds: number;
    qualities: string[];
    userId?: string;
    lessonId?: string;
  }): Promise<SignedPlaybackManifest> {
    const expiresAt = new Date(Date.now() + input.ttlSeconds * 1000);
    const expEpoch = Math.floor(expiresAt.getTime() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', kid: this.signingKeyId, typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({
        sub: input.providerVideoId,
        aud: 'v',
        exp: expEpoch,
        sid: input.sessionId,
        ctx: input.contextHash.slice(0, 24),
      }),
    ).toString('base64url');
    const sig = createHmac('sha256', this.signingSecret)
      .update(`${header}.${payload}`)
      .digest('base64url');
    const playbackToken = `${header}.${payload}.${sig}`;
    const manifestUrl = `https://stream.mux.com/${encodeURIComponent(input.providerVideoId)}.m3u8?token=${playbackToken}`;

    assertNoRawVideoUrl(manifestUrl);

    return {
      provider: this.provider,
      encryptionMode: input.encryptionMode,
      manifestUrl,
      manifestType: 'HLS',
      licenseToken: playbackToken,
      expiresAt,
      allowedQualities: input.qualities.length ? input.qualities : ['360p', '480p', '720p', '1080p'],
    };
  }

  async revokePlayback(_providerVideoId: string, _sessionId: string): Promise<void> {
    return Promise.resolve();
  }
}

export const STREAM_PROVIDER_ADAPTER = Symbol('STREAM_PROVIDER_ADAPTER');

export function createStreamProviderAdapter(
  config: ConfigService<AppEnv, true>,
): StreamProviderAdapter {
  const mode = config.get('VIDEO_PROVIDER_MODE', { infer: true });
  const derivedVideoSecret = resolveVideoSigningSecret(config);

  if (mode === 'sandbox_mock') {
    return new MockStreamProviderAdapter(derivedVideoSecret);
  }

  const cfCustomer = (
    config.get('CLOUDFLARE_STREAM_CUSTOMER_CODE', { infer: true }) ||
    process.env.CLOUDFLARE_STREAM_CUSTOMER_CODE ||
    ''
  ).trim();
  const cfKey = (
    config.get('CLOUDFLARE_STREAM_SIGNING_SECRET', { infer: true }) ||
    process.env.CLOUDFLARE_STREAM_SIGNING_SECRET ||
    ''
  ).trim();
  if (cfCustomer && cfKey) {
    return new CloudflareStreamProviderAdapter(cfCustomer, cfKey);
  }

  const muxKeyId = (
    config.get('MUX_SIGNING_KEY_ID', { infer: true }) ||
    process.env.MUX_SIGNING_KEY_ID ||
    ''
  ).trim();
  const muxSecret = (
    config.get('MUX_SIGNING_SECRET', { infer: true }) ||
    process.env.MUX_SIGNING_SECRET ||
    ''
  ).trim();
  if (muxKeyId && muxSecret) {
    return new MuxStreamProviderAdapter(muxKeyId, muxSecret);
  }

  // Self-hosted encrypted HLS AES-128 delivery (cPanel-safe, zero external provider required).
  if (mode === 'hls_aes_128') {
    const videoSigningSecret = resolveVideoSigningSecret(config);
    return new LocalHlsAes128ProviderAdapter(videoSigningSecret);
  }

  if (config.get('NODE_ENV', { infer: true }) === 'production') {
    throw new Error(
      'Production multi_drm mode requires Cloudflare Stream or Mux signing credentials. Use VIDEO_PROVIDER_MODE=hls_aes_128 for self-hosted encrypted HLS.',
    );
  }

  return new MockStreamProviderAdapter(derivedVideoSecret);
}
