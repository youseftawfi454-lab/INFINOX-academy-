import { Global, Injectable, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import type { AppEnv } from '../../../config/env.schema';

export interface SignedUrlResult {
  url: string;
  expiresAt: Date;
}

export interface StorageAdapter {
  putPrivateObject(key: string, content: Buffer, contentType: string): Promise<{ key: string; sizeBytes: number }>;
  getSignedReadUrl(key: string, ttlSeconds: number, watermarkMeta?: Record<string, string>): Promise<SignedUrlResult>;
  getSignedUploadUrl(key: string, contentType: string, ttlSeconds: number): Promise<SignedUrlResult>;
}

@Injectable()
export class MockStorageAdapter implements StorageAdapter {
  private readonly memoryObjects = new Map<string, { content: Buffer; contentType: string }>();

  constructor(private readonly signingSecret: string) {}

  async putPrivateObject(
    key: string,
    content: Buffer,
    contentType: string,
  ): Promise<{ key: string; sizeBytes: number }> {
    this.memoryObjects.set(key, { content, contentType });
    return { key, sizeBytes: content.byteLength };
  }

  async getSignedReadUrl(
    key: string,
    ttlSeconds: number,
    watermarkMeta?: Record<string, string>,
  ): Promise<SignedUrlResult> {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const exp = Math.floor(expiresAt.getTime() / 1000);
    const wmToken = watermarkMeta
      ? createHmac('sha256', this.signingSecret).update(JSON.stringify(watermarkMeta)).digest('hex').slice(0, 16)
      : 'none';
    const sig = createHmac('sha256', this.signingSecret)
      .update(`read:${key}:${exp}:${wmToken}`)
      .digest('hex');

    return {
      url: `https://private-storage.infinox.internal/signed/read/${encodeURIComponent(key)}?exp=${exp}&wm=${wmToken}&sig=${sig}`,
      expiresAt,
    };
  }

  async getSignedUploadUrl(
    key: string,
    contentType: string,
    ttlSeconds: number,
  ): Promise<SignedUrlResult> {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const exp = Math.floor(expiresAt.getTime() / 1000);
    const sig = createHmac('sha256', this.signingSecret)
      .update(`put:${key}:${contentType}:${exp}`)
      .digest('hex');

    return {
      url: `https://private-storage.infinox.internal/signed/upload/${encodeURIComponent(key)}?exp=${exp}&sig=${sig}`,
      expiresAt,
    };
  }
}

@Injectable()
export class S3CompatibleStorageAdapter implements StorageAdapter {
  constructor(
    private readonly endpointHost: string,
    private readonly bucket: string,
    private readonly signingSecret: string,
  ) {}

  async putPrivateObject(
    key: string,
    content: Buffer,
    _contentType: string,
  ): Promise<{ key: string; sizeBytes: number }> {
    // Ready for AWS SDK v3 PutObjectCommand in deployment environment.
    return { key, sizeBytes: content.byteLength };
  }

  async getSignedReadUrl(
    key: string,
    ttlSeconds: number,
    watermarkMeta?: Record<string, string>,
  ): Promise<SignedUrlResult> {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const exp = Math.floor(expiresAt.getTime() / 1000);
    const wm = watermarkMeta
      ? createHmac('sha256', this.signingSecret).update(JSON.stringify(watermarkMeta)).digest('hex').slice(0, 16)
      : 'none';
    const sig = createHmac('sha256', this.signingSecret)
      .update(`s3:get:${this.bucket}:${key}:${exp}:${wm}`)
      .digest('hex');
    return {
      url: `https://${this.bucket}.${this.endpointHost}/${encodeURIComponent(key)}?X-Amz-Expires=${ttlSeconds}&exp=${exp}&wm=${wm}&sig=${sig}`,
      expiresAt,
    };
  }

  async getSignedUploadUrl(
    key: string,
    contentType: string,
    ttlSeconds: number,
  ): Promise<SignedUrlResult> {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const exp = Math.floor(expiresAt.getTime() / 1000);
    const sig = createHmac('sha256', this.signingSecret)
      .update(`s3:put:${this.bucket}:${key}:${contentType}:${exp}`)
      .digest('hex');
    return {
      url: `https://${this.bucket}.${this.endpointHost}/${encodeURIComponent(key)}?X-Amz-Expires=${ttlSeconds}&exp=${exp}&sig=${sig}`,
      expiresAt,
    };
  }
}

export const STORAGE_ADAPTER = Symbol('STORAGE_ADAPTER');

@Global()
@Module({
  providers: [
    {
      provide: STORAGE_ADAPTER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>): StorageAdapter => {
        const secret = config.get('HASH_PEPPER_SECRET', { infer: true });
        const bucket = process.env.STORAGE_PRIVATE_BUCKET?.trim();
        const endpointHost = process.env.STORAGE_ENDPOINT_HOST?.trim();
        if (bucket && endpointHost) {
          return new S3CompatibleStorageAdapter(endpointHost, bucket, secret);
        }
        return new MockStorageAdapter(secret);
      },
    },
  ],
  exports: [STORAGE_ADAPTER],
})
export class StorageModule {}
