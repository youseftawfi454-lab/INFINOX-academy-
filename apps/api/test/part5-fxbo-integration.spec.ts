import { AccountTierCode, FxboAccountStatus, FxboAccountType, TierSource, UserStatus, WebhookStatus } from '@prisma/client';
import { createHmac } from 'node:crypto';
import { CryptoService } from '../src/common/crypto/crypto.service';
import { sanitizeFxboPayload } from '../src/modules/fxbo-integration/adapters/fxbo.adapter.interface';
import { MockFxBackOfficeAdapter } from '../src/modules/fxbo-integration/adapters/mock-fxbo.adapter';
import { FxboIntegrationService } from '../src/modules/fxbo-integration/fxbo-integration.service';
import {
  FxboCircuitBreaker,
  FxboCircuitOpenError,
} from '../src/modules/fxbo-integration/resilience/circuit-breaker';

describe('Part 5 — FXBackOffice Integration (HMAC, Replay, Idempotency, SSO & Circuit Breaker)', () => {
  const webhookSecret = 'fxbo_unit_test_webhook_secret_at_least_32_chars';
  const pepperSecret = 'unit_test_pepper_secret_at_least_32_chars_long';

  const makeConfig = () => ({
    get: (key: string) => {
      const map: Record<string, unknown> = {
        FXBO_WEBHOOK_SECRET: webhookSecret,
        HASH_PEPPER_SECRET: pepperSecret,
        MFA_ENCRYPTION_KEY_HEX: 'b'.repeat(64),
        FXBO_SSO_REDIRECT_URI: 'http://localhost:3000/api/fxbo/sso/callback',
        NODE_ENV: 'test',
        FXBO_ADAPTER_MODE: 'sandbox_contract',
        FXBO_BASE_URL: '',
        FXBO_API_KEY: '',
      };
      return map[key];
    },
  });

  const makeService = (overrides?: {
    prisma?: Record<string, unknown>;
    redisMap?: Map<string, string>;
    adapter?: MockFxBackOfficeAdapter;
    circuitBreaker?: FxboCircuitBreaker;
    authService?: Record<string, unknown>;
    webhookQueue?: Record<string, unknown>;
  }) => {
    const adapter = overrides?.adapter ?? new MockFxBackOfficeAdapter(webhookSecret);
    const circuitBreaker = overrides?.circuitBreaker ?? new FxboCircuitBreaker(2, 50, 1);
    const redisMap = overrides?.redisMap ?? new Map<string, string>();
    const redis = {
      getClient: () => ({
        get: jest.fn(async (k: string) => redisMap.get(k) ?? null),
        set: jest.fn(async (k: string, v: string) => {
          redisMap.set(k, v);
          return 'OK';
        }),
        del: jest.fn(async (k: string) => {
          redisMap.delete(k);
          return 1;
        }),
        lpush: jest.fn(async () => 1),
      }),
    };
    const config = makeConfig();
    const crypto = new CryptoService(config as any);
    const webhookQueue = overrides?.webhookQueue ?? {
      enqueue: jest.fn(async (id: string) => ({ jobId: `job-${id}`, queue: 'fxbo-webhooks' })),
      registerProcessor: jest.fn(),
    };
    const prisma = overrides?.prisma ?? {
      webhookEvent: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(async ({ data }: any) => ({ id: 'wh-1', ...data })),
      },
    };
    const auditLog = { record: jest.fn().mockResolvedValue(undefined) };
    const authService = overrides?.authService ?? {
      issueVerifiedSsoSession: jest.fn().mockResolvedValue({
        accessToken: 'mock-access-jwt',
        refreshToken: 'mock-refresh-tok',
        sessionId: 'sess-sso-1',
      }),
    };
    const logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };

    const service = new FxboIntegrationService(
      adapter,
      circuitBreaker,
      webhookQueue as any,
      prisma as any,
      redis as any,
      crypto,
      auditLog as any,
      authService as any,
      logger as any,
      config as any,
    );

    return { service, adapter, circuitBreaker, redisMap, webhookQueue, prisma, authService, auditLog };
  };

  describe('Webhook HMAC-SHA256 & ±5m Timestamp Replay Protection', () => {
    it('accepts valid sha256=<hex> and raw <hex> HMAC signatures within ±5 minutes', () => {
      const { service, adapter } = makeService();
      const env = adapter.buildSignedWebhook({
        eventType: 'account.live_activated',
        fxboClientId: 'FXBO-MOCK-LIVE-2001',
      });

      const resWithPrefix = service.verifyWebhookSignature(
        env.rawBody,
        env.headers['x-fxbo-signature'],
        env.headers['x-fxbo-timestamp'],
      );
      expect(resWithPrefix.valid).toBe(true);

      const rawHex = env.headers['x-fxbo-signature'].replace(/^sha256=/, '');
      const resRawHex = service.verifyWebhookSignature(
        env.rawBody,
        rawHex,
        env.headers['x-fxbo-timestamp'],
      );
      expect(resRawHex.valid).toBe(true);
    });

    it('rejects tampered payloads with SIGNATURE_MISMATCH', () => {
      const { service, adapter } = makeService();
      const env = adapter.buildSignedWebhook({
        eventType: 'account.live_activated',
        fxboClientId: 'FXBO-MOCK-LIVE-2001',
      });
      const tampered = env.rawBody.replace('FXBO-MOCK-LIVE-2001', 'FXBO-FAKE-VIP-9999');

      const res = service.verifyWebhookSignature(
        tampered,
        env.headers['x-fxbo-signature'],
        env.headers['x-fxbo-timestamp'],
      );
      expect(res.valid).toBe(false);
      expect(res.reason).toBe('SIGNATURE_MISMATCH');
    });

    it('rejects expired and far-future timestamps outside ±5 minutes (replay defense)', () => {
      const { service, adapter } = makeService();
      const nowSec = Math.floor(Date.now() / 1000);

      const oldEnv = adapter.buildSignedWebhook({
        eventType: 'client.verified',
        fxboClientId: 'FXBO-MOCK-DEMO-1001',
        timestampEpochSeconds: nowSec - 301,
      });
      expect(
        service.verifyWebhookSignature(
          oldEnv.rawBody,
          oldEnv.headers['x-fxbo-signature'],
          oldEnv.headers['x-fxbo-timestamp'],
        ),
      ).toMatchObject({ valid: false, reason: 'TIMESTAMP_EXPIRED' });

      const futureEnv = adapter.buildSignedWebhook({
        eventType: 'client.verified',
        fxboClientId: 'FXBO-MOCK-DEMO-1001',
        timestampEpochSeconds: nowSec + 360,
      });
      expect(
        service.verifyWebhookSignature(
          futureEnv.rawBody,
          futureEnv.headers['x-fxbo-signature'],
          futureEnv.headers['x-fxbo-timestamp'],
        ),
      ).toMatchObject({ valid: false, reason: 'TIMESTAMP_EXPIRED' });
    });
  });

  describe('Webhook Idempotency Deduplication & Payload Sanitization', () => {
    it('strips trading passwords, IBAN, KYC docs, and secrets before persisting webhook payload', () => {
      const cleaned = sanitizeFxboPayload({
        eventType: 'client.profile_updated',
        data: {
          fxboClientId: 'FXBO-123',
          email: 'youssef@infinox.com',
          tradingPassword: 'SuperSecretPassword!',
          iban: 'AE070331234567890123456',
          kycDocument: 'passport_scan_base64',
          apiKey: 'secret-key',
        },
      }) as any;

      expect(cleaned.data.fxboClientId).toBe('FXBO-123');
      expect(cleaned.data.email).toBe('y***@infinox.com');
      expect(cleaned.data.tradingPassword).toBe('[REDACTED]');
      expect(cleaned.data.iban).toBe('[REDACTED]');
      expect(cleaned.data.kycDocument).toBe('[REDACTED]');
      expect(cleaned.data.apiKey).toBe('[REDACTED]');
    });

    it('deduplicates repeated webhooks sharing the same idempotency key without double-enqueueing', async () => {
      const seen = new Map<string, { id: string; status: WebhookStatus }>();
      const enqueue = jest.fn(async (id: string) => ({ jobId: `job-${id}`, queue: 'fxbo-webhooks' }));
      const { service, adapter } = makeService({
        webhookQueue: { enqueue, registerProcessor: jest.fn() },
        prisma: {
          webhookEvent: {
            findUnique: jest.fn(async ({ where }: any) => seen.get(where.idempotencyKey) ?? null),
            create: jest.fn(async ({ data }: any) => {
              const row = { id: 'wh-evt-1', ...data };
              seen.set(data.idempotencyKey, { id: row.id, status: row.status });
              return row;
            }),
          },
        },
      });

      const env = adapter.buildSignedWebhook({
        eventType: 'account.vip_upgraded',
        fxboClientId: 'FXBO-MOCK-LIVE-2001',
        eventId: 'evt-fixed-idemp-001',
      });

      const first = await service.ingestWebhook(env.rawBody, {
        signature: env.headers['x-fxbo-signature'],
        timestamp: env.headers['x-fxbo-timestamp'],
        eventId: env.headers['x-fxbo-event-id'],
      });
      const second = await service.ingestWebhook(env.rawBody, {
        signature: env.headers['x-fxbo-signature'],
        timestamp: env.headers['x-fxbo-timestamp'],
        eventId: env.headers['x-fxbo-event-id'],
      });

      expect(first.deduplicated).toBe(false);
      expect(second.deduplicated).toBe(true);
      expect(second.eventId).toBe(first.eventId);
      expect(enqueue).toHaveBeenCalledTimes(1);
    });

    it('rejects tampered webhook signature and records REJECTED status', async () => {
      const createSpy = jest.fn().mockResolvedValue({ id: 'wh-rej-1' });
      const { service } = makeService({
        prisma: {
          webhookEvent: {
            findUnique: jest.fn().mockResolvedValue(null),
            create: createSpy,
          },
        },
      });
      const ts = String(Math.floor(Date.now() / 1000));
      const badSig = createHmac('sha256', 'wrong-secret').update(`${ts}.{"eventType":"x"}`).digest('hex');

      await expect(
        service.ingestWebhook('{"eventType":"x"}', {
          signature: `sha256=${badSig}`,
          timestamp: ts,
          eventId: 'evt-bad-sig',
        }),
      ).rejects.toMatchObject({ status: 401 });

      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ signatureValid: false, status: WebhookStatus.REJECTED }),
        }),
      );
    });
  });

  describe('Unified Identity — SSO state/nonce CSRF & Replay Protection', () => {
    it('completes valid SSO once, syncs tier, and blocks replay of consumed state', async () => {
      const userUpdateSpy = jest.fn().mockResolvedValue({});
      const { service, adapter } = makeService({
        prisma: {
          fxboLink: {
            findUnique: jest.fn().mockResolvedValue(null),
            upsert: jest.fn().mockResolvedValue({}),
          },
          user: {
            findUnique: jest.fn().mockResolvedValue({
              id: 'user-sso-1',
              email: 'layla.sandbox@infinox-local.test',
              status: UserStatus.ACTIVE,
            }),
            findUniqueOrThrow: jest.fn().mockResolvedValue({
              id: 'user-sso-1',
              emailVerifiedAt: new Date(),
              tierSource: TierSource.FXBO_SYNC,
              tierOverrideExpiresAt: null,
              status: UserStatus.ACTIVE,
              accountTier: { code: AccountTierCode.ACADEMY_FREE },
            }),
            update: userUpdateSpy,
          },
          accountTier: {
            findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'tier-live', code: AccountTierCode.LIVE_CLIENT }),
          },
        },
      });

      const started = await service.initiateSso({ locale: 'ar', returnTo: '/dashboard' }, { ip: '192.0.2.1' });
      adapter.registerMockSsoCode('code-once-123', 'FXBO-MOCK-LIVE-2001', started.nonce);

      const completed = await service.completeSso(
        { code: 'code-once-123', state: started.state, nonce: started.nonce },
        { ip: '192.0.2.1' },
      );

      expect(completed.fxboClientId).toBe('FXBO-MOCK-LIVE-2001');
      expect(completed.tierUpdated).toBe(true);
      expect(userUpdateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.not.objectContaining({ roleId: expect.anything() }),
        }),
      );

      // Replaying the same state must fail immediately.
      await expect(
        service.completeSso(
          { code: 'code-once-123', state: started.state, nonce: started.nonce },
          { ip: '192.0.2.1' },
        ),
      ).rejects.toMatchObject({ status: 401 });
    });

    it('rejects SSO callback when nonce does not match stored transaction', async () => {
      const { service } = makeService();
      const started = await service.initiateSso({ locale: 'en' }, { ip: '192.0.2.1' });

      await expect(
        service.completeSso(
          { code: 'mock:FXBO-MOCK-DEMO-1001', state: started.state, nonce: 'tampered-nonce-value-1234' },
          { ip: '192.0.2.1' },
        ),
      ).rejects.toMatchObject({ status: 401 });
    });
  });

  describe('Smart Sync — Preserves Admin MANUAL_OVERRIDE Lock & RBAC Roles', () => {
    it('does not overwrite accountTier when MANUAL_OVERRIDE is active', async () => {
      const userUpdateSpy = jest.fn();
      const { service } = makeService({
        prisma: {
          fxboLink: {
            findUnique: jest.fn().mockResolvedValue({
              id: 'link-1',
              userId: 'u-locked',
              fxboClientId: 'FXBO-MOCK-LIVE-2001',
              accountType: FxboAccountType.DEMO,
              accountStatus: FxboAccountStatus.ACTIVE,
              lastSyncedAt: null,
              user: { accountTier: { code: AccountTierCode.VIP_CLIENT } },
            }),
            upsert: jest.fn().mockResolvedValue({}),
          },
          user: {
            findUniqueOrThrow: jest.fn().mockResolvedValue({
              id: 'u-locked',
              tierSource: TierSource.MANUAL_OVERRIDE,
              tierOverrideExpiresAt: new Date(Date.now() + 86_400_000),
              accountTier: { code: AccountTierCode.VIP_CLIENT },
            }),
            update: userUpdateSpy,
          },
        },
      });

      const res = await service.syncClientByUserId('u-locked');
      expect(res.degraded).toBe(false);
      if ('lockedByAdminOverride' in res) {
        expect(res.lockedByAdminOverride).toBe(true);
        expect(res.tierUpdated).toBe(false);
      } else {
        throw new Error('Expected non-degraded sync response');
      }
      expect(userUpdateSpy).not.toHaveBeenCalled();
    });
  });

  describe('Circuit Breaker & Graceful Degradation', () => {
    it('transitions CLOSED -> OPEN -> HALF_OPEN -> CLOSED cleanly', async () => {
      const cb = new FxboCircuitBreaker(2, 40, 2);
      expect(cb.getSnapshot().state).toBe('CLOSED');

      await expect(cb.execute(async () => Promise.reject(new Error('down')))).rejects.toThrow('down');
      expect(cb.getSnapshot().state).toBe('CLOSED');

      await expect(cb.execute(async () => Promise.reject(new Error('down')))).rejects.toThrow('down');
      expect(cb.getSnapshot().state).toBe('OPEN');

      await expect(cb.execute(async () => 'should-not-run')).rejects.toThrow(FxboCircuitOpenError);

      // Wait for cooldown -> HALF_OPEN -> two successes -> CLOSED
      await new Promise((r) => setTimeout(r, 55));
      expect(await cb.execute(async () => 'probe-1')).toBe('probe-1');
      expect(cb.getSnapshot().state).toBe('HALF_OPEN');
      expect(await cb.execute(async () => 'probe-2')).toBe('probe-2');
      expect(cb.getSnapshot().state).toBe('CLOSED');
    });

    it('returns cached tier in degraded mode instead of crashing when FXBO fails', async () => {
      const adapter = new MockFxBackOfficeAdapter(webhookSecret);
      adapter.setSimulatedOutage(true);

      const linkUpdateSpy = jest.fn().mockResolvedValue({});
      const { service } = makeService({
        adapter,
        circuitBreaker: new FxboCircuitBreaker(1, 30_000, 1),
        prisma: {
          fxboLink: {
            findUnique: jest.fn().mockResolvedValue({
              id: 'link-deg',
              userId: 'u-deg',
              fxboClientId: 'FXBO-MOCK-DEMO-1001',
              accountType: FxboAccountType.DEMO,
              accountStatus: FxboAccountStatus.ACTIVE,
              lastSyncedAt: new Date('2026-12-20T00:00:00.000Z'),
              user: { accountTier: { code: AccountTierCode.DEMO_TRADER } },
            }),
            update: linkUpdateSpy,
          },
        },
      });

      const first = await service.syncClientByUserId('u-deg');
      expect(first.degraded).toBe(true);
      expect(first.cachedTierCode).toBe(AccountTierCode.DEMO_TRADER);

      const second = await service.syncClientByUserId('u-deg');
      expect(second.degraded).toBe(true);
      expect(second.errorCode).toBe('FXBO_CIRCUIT_OPEN');
      expect(linkUpdateSpy).toHaveBeenCalledTimes(2);
    });
  });
});
