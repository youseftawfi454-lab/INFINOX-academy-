import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { WebhookStatus } from '@prisma/client';
import request from 'supertest';
import { AuditLogService } from '../src/common/audit/audit-log.service';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { PinoLoggerService } from '../src/common/logger/pino-logger.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { RedisService } from '../src/common/redis/redis.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { FXBO_ADAPTER } from '../src/modules/fxbo-integration/adapters/fxbo.adapter.interface';
import { MockFxBackOfficeAdapter } from '../src/modules/fxbo-integration/adapters/mock-fxbo.adapter';
import {
  FxboAdminController,
  FxboIntegrationController,
  FxboWebhookController,
} from '../src/modules/fxbo-integration/fxbo-integration.controller';
import { FxboIntegrationService } from '../src/modules/fxbo-integration/fxbo-integration.service';
import { FxboCircuitBreaker } from '../src/modules/fxbo-integration/resilience/circuit-breaker';
import { FxboWebhookQueueService } from '../src/modules/fxbo-integration/webhooks/fxbo-webhook-queue.service';

describe('Part 5 — FXBO Webhook & Admin Monitoring E2E', () => {
  let app: INestApplication;
  const webhookSecret = 'fxbo_e2e_webhook_secret_at_least_32_characters_long';
  const adapter = new MockFxBackOfficeAdapter(webhookSecret);
  const storedEvents = new Map<string, { id: string; status: WebhookStatus }>();

  beforeAll(async () => {
    const configValues: Record<string, unknown> = {
      FXBO_WEBHOOK_SECRET: webhookSecret,
      FXBO_API_KEY: 'super_secret_api_key_must_never_leak',
      FXBO_BASE_URL: '',
      FXBO_SSO_REDIRECT_URI: 'http://localhost:3000/api/fxbo/sso/callback',
      HASH_PEPPER_SECRET: 'e2e_pepper_secret_with_at_least_32_characters',
      MFA_ENCRYPTION_KEY_HEX: 'c'.repeat(64),
      FXBO_WEBHOOK_MAX_RETRIES: 3,
      FXBO_WEBHOOK_BACKOFF_MS: 50,
      NODE_ENV: 'test',
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [FxboIntegrationController, FxboWebhookController, FxboAdminController],
      providers: [
        FxboIntegrationService,
        FxboWebhookQueueService,
        { provide: FXBO_ADAPTER, useValue: adapter },
        { provide: FxboCircuitBreaker, useValue: new FxboCircuitBreaker(3, 5000, 1) },
        {
          provide: ConfigService,
          useValue: { get: (k: string) => configValues[k] },
        },
        {
          provide: PrismaService,
          useValue: {
            webhookEvent: {
              findUnique: jest.fn(async ({ where }: any) => storedEvents.get(where.idempotencyKey) ?? null),
              create: jest.fn(async ({ data }: any) => {
                const row = { id: `wh-${storedEvents.size + 1}`, ...data };
                storedEvents.set(data.idempotencyKey, { id: row.id, status: row.status });
                return row;
              }),
              update: jest.fn(async ({ where, data }: any) => ({ id: where.id, ...data })),
              groupBy: jest.fn().mockResolvedValue([{ status: WebhookStatus.PROCESSED, _count: { _all: 4 } }]),
            },
          },
        },
        {
          provide: RedisService,
          useValue: {
            getClient: () => ({
              lpush: jest.fn().mockResolvedValue(1),
              get: jest.fn().mockResolvedValue(null),
              set: jest.fn().mockResolvedValue('OK'),
              del: jest.fn().mockResolvedValue(1),
            }),
          },
        },
        {
          provide: AuditLogService,
          useValue: { record: jest.fn().mockResolvedValue(undefined) },
        },
        {
          provide: AuthService,
          useValue: { issueVerifiedSsoSession: jest.fn() },
        },
        {
          provide: PinoLoggerService,
          useValue: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
        },
        CryptoService,
      ],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /api/v1/webhooks/fxbo accepts valid HMAC raw body and deduplicates repeats', async () => {
    const env = adapter.buildSignedWebhook({
      eventType: 'account.live_activated',
      fxboClientId: 'FXBO-MOCK-LIVE-2001',
      eventId: 'e2e-evt-idemp-999',
    });

    const first = await request(app.getHttpServer())
      .post('/api/v1/webhooks/fxbo')
      .set(env.headers)
      .send(env.rawBody)
      .expect(202);

    expect(first.body.accepted).toBe(true);
    expect(first.body.deduplicated).toBe(false);

    const duplicate = await request(app.getHttpServer())
      .post('/api/v1/webhooks/fxbo')
      .set(env.headers)
      .send(env.rawBody)
      .expect(202);

    expect(duplicate.body.accepted).toBe(true);
    expect(duplicate.body.deduplicated).toBe(true);
  });

  it('POST /api/v1/webhooks/fxbo rejects expired timestamp replay attempts', async () => {
    const env = adapter.buildSignedWebhook({
      eventType: 'client.verified',
      fxboClientId: 'FXBO-MOCK-DEMO-1001',
      timestampEpochSeconds: Math.floor(Date.now() / 1000) - 900,
    });

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/fxbo')
      .set(env.headers)
      .send(env.rawBody)
      .expect(401);
  });

  it('GET /api/v1/admin/fxbo/status exposes monitoring health without leaking any secrets', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/fxbo/status')
      .expect(200);

    const serialized = JSON.stringify(res.body);
    expect(res.body.adapterMode).toBe('MOCK');
    expect(res.body.circuitBreaker.state).toBe('CLOSED');
    expect(serialized).not.toContain(webhookSecret);
    expect(serialized).not.toContain('super_secret_api_key_must_never_leak');
  });
});
