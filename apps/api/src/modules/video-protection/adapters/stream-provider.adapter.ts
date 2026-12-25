import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VideoEncryptionMode, VideoProvider } from '@prisma/client';
import { createHmac, randomBytes } from 'node:crypto';
import type { AppEnv } from '../../../config/env.schema';

export interface SignedPlaybackManifest {
  provider: VideoProvider;
  encryptionMode: VideoEncryptionMode;
  manifestUrl: string;
  manifestType: 'HLS' | 'DASH';
  licenseToken: string;
  expiresAt: Date;
  allowedQualities: string[];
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
  const signingSecret = config.get('HASH_PEPPER_SECRET', { infer: true });

  if (mode === 'sandbox_mock') {
    return new MockStreamProviderAdapter(signingSecret);
  }

  const cfCustomer = process.env.CLOUDFLARE_STREAM_CUSTOMER_CODE?.trim();
  const cfKey = process.env.CLOUDFLARE_STREAM_SIGNING_SECRET?.trim();
  if (cfCustomer && cfKey) {
    return new CloudflareStreamProviderAdapter(cfCustomer, cfKey);
  }

  const muxKeyId = process.env.MUX_SIGNING_KEY_ID?.trim();
  const muxSecret = process.env.MUX_SIGNING_SECRET?.trim();
  if (muxKeyId && muxSecret) {
    return new MuxStreamProviderAdapter(muxKeyId, muxSecret);
  }

  if (config.get('NODE_ENV', { infer: true }) === 'production') {
    throw new Error(
      'Production video security requires Cloudflare Stream or Mux signing credentials.',
    );
  }

  return new MockStreamProviderAdapter(signingSecret);
}
