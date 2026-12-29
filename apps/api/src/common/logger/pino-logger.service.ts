import { Injectable, LoggerService, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pino, { Logger } from 'pino';
import type { AppEnv } from '../../config/env.schema';

const REDACTED_FIELDS = [
  'password',
  '*.password',
  'passwordHash',
  '*.passwordHash',
  'newPassword',
  '*.newPassword',
  'currentPassword',
  '*.currentPassword',
  'authorization',
  '*.authorization',
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'cookie',
  '*.cookie',
  'refreshToken',
  '*.refreshToken',
  'accessToken',
  '*.accessToken',
  'token',
  '*.token',
  'tokenHash',
  '*.tokenHash',
  'mfaSecret',
  '*.mfaSecret',
  'mfaSecretEncrypted',
  '*.mfaSecretEncrypted',
  'totpCode',
  '*.totpCode',
  'recoveryCode',
  '*.recoveryCode',
  'email',
  '*.email',
  'phone',
  '*.phone',
  'signedUrl',
  '*.signedUrl',
  'licenseToken',
  '*.licenseToken',
  'playbackToken',
  '*.playbackToken',
  'videoSigningSecret',
  '*.videoSigningSecret',
  'aesKey',
  '*.aesKey',
  'maskKey',
  '*.maskKey',
  'req.headers["x-playback-license"]',
  'req.headers["x-stream-session"]',
  'req.headers["x-stream-proof"]',
  'fxboApiKey',
  '*.fxboApiKey',
  'fxboWebhookSecret',
  '*.fxboWebhookSecret',
  'webhookSecret',
  '*.webhookSecret',
  'apiKey',
  '*.apiKey',
  'tradingPassword',
  '*.tradingPassword',
  'iban',
  '*.iban',
  'bankAccount',
  '*.bankAccount',
  'req.headers["x-fxbo-signature"]',
  'req.headers["x-fxbo-api-key"]',
  'req.headers.referer',
  'sessionToken',
  '*.sessionToken',
  'mfaChallengeToken',
  '*.mfaChallengeToken',
  'resetToken',
  '*.resetToken',
  'verificationToken',
  '*.verificationToken',
  'recoveryCodes',
  '*.recoveryCodes',
  'encryptedMaskKey',
  '*.encryptedMaskKey',
  'mk',
  '*.mk',
  'attachment',
  '*.attachment',
  'kyc',
  '*.kyc',
];

@Injectable()
export class PinoLoggerService implements LoggerService {
  private readonly logger: Logger;

  constructor(@Optional() config?: ConfigService<AppEnv, true>) {
    const level = config?.get('LOG_LEVEL', { infer: true }) ?? process.env.LOG_LEVEL ?? 'info';
    this.logger = pino({
      level,
      redact: {
        paths: REDACTED_FIELDS,
        censor: '[REDACTED]',
      },
      base: {
        service: 'infinox-academy-api',
        env: process.env.NODE_ENV ?? 'development',
      },
      timestamp: pino.stdTimeFunctions.isoTime,
    });
  }

  log(message: unknown, context?: string): void {
    if (typeof message === 'object' && message !== null) {
      this.logger.info({ context, ...message });
      return;
    }
    this.logger.info({ context }, String(message));
  }

  error(message: unknown, trace?: string, context?: string): void {
    const includeStack = process.env.NODE_ENV !== 'production';
    if (typeof message === 'object' && message !== null) {
      this.logger.error({ context, ...(includeStack && trace ? { trace } : {}), ...message });
      return;
    }
    this.logger.error({ context, ...(includeStack && trace ? { trace } : {}) }, String(message));
  }

  warn(message: unknown, context?: string): void {
    if (typeof message === 'object' && message !== null) {
      this.logger.warn({ context, ...message });
      return;
    }
    this.logger.warn({ context }, String(message));
  }

  debug(message: unknown, context?: string): void {
    if (typeof message === 'object' && message !== null) {
      this.logger.debug({ context, ...message });
      return;
    }
    this.logger.debug({ context }, String(message));
  }

  verbose(message: unknown, context?: string): void {
    this.debug(message, context);
  }
}
