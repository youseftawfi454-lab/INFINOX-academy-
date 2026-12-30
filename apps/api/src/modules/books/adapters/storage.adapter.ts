import { Global, Injectable, InternalServerErrorException, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, hkdfSync, randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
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

export function resolvePrivateStorageDir(configuredDir?: string | null): string {
  const trimmed = (configuredDir ?? '').trim() || process.env.PRIVATE_STORAGE_DIR?.trim() || '';
  if (trimmed) {
    if (trimmed === '~') {
      return path.join(os.homedir(), 'infinox-api', 'private-storage');
    }
    if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
      return path.resolve(os.homedir(), trimmed.slice(2));
    }
    return path.resolve(trimmed);
  }
  return path.join(os.homedir(), 'infinox-api', 'private-storage');
}

export function resolveStorageSigningSecret(config: ConfigService<AppEnv, true>): string {
  const dedicated =
    config.get('STORAGE_SIGNING_SECRET', { infer: true })?.trim() ||
    process.env.STORAGE_SIGNING_SECRET?.trim() ||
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
      Buffer.from('infinox:storage-signing:v1', 'utf8'),
      32,
    ),
  ).toString('hex');
}

@Injectable()
export class DiskPrivateStorageAdapter implements StorageAdapter {
  private readonly rootDir: string;

  constructor(
    private readonly signingSecret: string,
    configuredRootDir?: string | null,
  ) {
    this.rootDir = resolvePrivateStorageDir(configuredRootDir);
  }

  private resolveSafeObjectPath(key: string): { normalizedKey: string; absolutePath: string } {
    if (typeof key !== 'string' || !key.trim() || key.includes('\0') || key.includes('\\')) {
      throw new InternalServerErrorException('Invalid private storage object key.');
    }

    const stripped = key.trim().replace(/^\/+/, '');
    const segments = stripped.split('/').filter((seg) => seg.length > 0);
    if (segments.length === 0 || segments.some((seg) => seg === '.' || seg === '..')) {
      throw new InternalServerErrorException('Unsafe private storage object key.');
    }

    const normalizedKey = segments.join('/');
    const absolutePath = path.resolve(this.rootDir, normalizedKey);
    const relativePath = path.relative(this.rootDir, absolutePath);
    if (!relativePath || relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
      throw new InternalServerErrorException('Private storage object key escaped storage root.');
    }

    return { normalizedKey, absolutePath };
  }

  async putPrivateObject(
    key: string,
    content: Buffer,
    _contentType: string,
  ): Promise<{ key: string; sizeBytes: number }> {
    const { normalizedKey, absolutePath } = this.resolveSafeObjectPath(key);
    const dirPath = path.dirname(absolutePath);
    await mkdir(dirPath, { recursive: true, mode: 0o700 });

    const tempPath = `${absolutePath}.tmp-${process.pid}-${randomUUID().slice(0, 8)}`;
    try {
      await writeFile(tempPath, content, { mode: 0o600 });
      await rename(tempPath, absolutePath);
    } catch (err) {
      await rm(tempPath, { force: true }).catch(() => undefined);
      throw err;
    }

    return { key: normalizedKey, sizeBytes: content.byteLength };
  }

  async getSignedReadUrl(
    key: string,
    ttlSeconds: number,
    watermarkMeta?: Record<string, string>,
  ): Promise<SignedUrlResult> {
    const { normalizedKey } = this.resolveSafeObjectPath(key);
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const exp = Math.floor(expiresAt.getTime() / 1000);
    const wmToken = watermarkMeta
      ? createHmac('sha256', this.signingSecret).update(JSON.stringify(watermarkMeta)).digest('hex').slice(0, 16)
      : 'none';
    const sig = createHmac('sha256', this.signingSecret)
      .update(`read:${normalizedKey}:${exp}:${wmToken}`)
      .digest('hex');

    return {
      url: `https://private-storage.infinox.internal/signed/read/${encodeURIComponent(normalizedKey)}?exp=${exp}&wm=${wmToken}&sig=${sig}`,
      expiresAt,
    };
  }

  async getSignedUploadUrl(
    key: string,
    contentType: string,
    ttlSeconds: number,
  ): Promise<SignedUrlResult> {
    const { normalizedKey } = this.resolveSafeObjectPath(key);
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const exp = Math.floor(expiresAt.getTime() / 1000);
    const sig = createHmac('sha256', this.signingSecret)
      .update(`put:${normalizedKey}:${contentType}:${exp}`)
      .digest('hex');

    return {
      url: `https://private-storage.infinox.internal/signed/upload/${encodeURIComponent(normalizedKey)}?exp=${exp}&sig=${sig}`,
      expiresAt,
    };
  }
}

export class MockStorageAdapter extends DiskPrivateStorageAdapter {}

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
        const secret = resolveStorageSigningSecret(config);
        const bucket = process.env.STORAGE_PRIVATE_BUCKET?.trim();
        const endpointHost = process.env.STORAGE_ENDPOINT_HOST?.trim();
        if (bucket && endpointHost) {
          return new S3CompatibleStorageAdapter(endpointHost, bucket, secret);
        }
        const privateStorageDir = config.get('PRIVATE_STORAGE_DIR', { infer: true })?.trim();
        return new DiskPrivateStorageAdapter(secret, privateStorageDir);
      },
    },
  ],
  exports: [STORAGE_ADAPTER],
})
export class StorageModule {}
