import { Global, Injectable, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import type { AppEnv } from '../../config/env.schema';

@Injectable()
export class CryptoService {
  private readonly pepper: string;
  private readonly mfaKey: Buffer;

  constructor(private readonly config: ConfigService<AppEnv, true>) {
    this.pepper = this.config.get('HASH_PEPPER_SECRET', { infer: true });
    const hexKey = this.config.get('MFA_ENCRYPTION_KEY_HEX', { infer: true });
    this.mfaKey = Buffer.from(hexKey, 'hex');
    if (this.mfaKey.length !== 32) {
      throw new Error('MFA_ENCRYPTION_KEY_HEX must decode to exactly 32 bytes for AES-256-GCM.');
    }
  }

  async hashPassword(plainPassword: string): Promise<string> {
    return argon2.hash(plainPassword, {
      type: argon2.argon2id,
      memoryCost: 65536, // 64 MiB (RFC 9106 baseline)
      timeCost: 3,
      parallelism: 1,
      hashLength: 32,
    });
  }

  async verifyPassword(hash: string, plainPassword: string): Promise<boolean> {
    if (!hash || hash.startsWith('$disabled-seed$')) {
      return false;
    }
    try {
      return await argon2.verify(hash, plainPassword);
    } catch {
      return false;
    }
  }

  generateOpaqueToken(byteLength = 48): string {
    return randomBytes(byteLength).toString('base64url');
  }

  generateNumericCode(length = 8): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = randomBytes(length);
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars[bytes[i] % chars.length];
    }
    return result;
  }

  hashToken(rawValue: string): string {
    return createHmac('sha256', this.pepper).update(rawValue).digest('hex');
  }

  hashContext(rawValue: string | undefined | null): string {
    const normalized = (rawValue ?? 'unknown').trim().toLowerCase();
    return createHmac('sha256', this.pepper).update(`ctx:${normalized}`).digest('hex');
  }

  constantTimeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
  }

  encryptSecret(plainText: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.mfaKey, iv);
    const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${authTag.toString('base64url')}.${encrypted.toString('base64url')}`;
  }

  decryptSecret(payload: string): string {
    const parts = payload.split('.');
    if (parts.length !== 3) {
      throw new Error('Invalid encrypted secret envelope format.');
    }
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const encrypted = Buffer.from(dataB64, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', this.mfaKey, iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  }
}

@Global()
@Module({
  providers: [CryptoService],
  exports: [CryptoService],
})
export class CryptoModule {}
