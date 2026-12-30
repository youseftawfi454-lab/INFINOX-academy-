import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WebhookStatus } from '@prisma/client';
import { PinoLoggerService } from '../../../common/logger/pino-logger.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { RedisService } from '../../../common/redis/redis.service';
import type { AppEnv } from '../../../config/env.schema';

export interface FxboWebhookJob {
  webhookEventId: string;
  attempt: number;
  enqueuedAtIso: string;
}

export interface FxboWebhookQueueProcessor {
  (webhookEventId: string): Promise<void>;
}

/**
 * BullMQ-compatible asynchronous webhook queue with exponential backoff retries
 * and a persistent Dead-Letter Queue (DLQ) in PostgreSQL (`webhook_events.status = DEAD_LETTER`)
 * plus a Redis DLQ mirror (`fxbo:webhook:dlq`) for ops alerting.
 */
const MAX_WEBHOOK_REDIS_LIST_LENGTH = 1000;
const WEBHOOK_REDIS_LIST_TTL_SECONDS = 7 * 24 * 60 * 60;

@Injectable()
export class FxboWebhookQueueService {
  readonly maxAttempts: number;
  readonly baseBackoffMs: number;
  private processor: FxboWebhookQueueProcessor | null = null;
  private readonly pendingTimers = new Set<NodeJS.Timeout>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly logger: PinoLoggerService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {
    this.maxAttempts = this.config.get('FXBO_WEBHOOK_MAX_RETRIES', { infer: true });
    this.baseBackoffMs = this.config.get('FXBO_WEBHOOK_BACKOFF_MS', { infer: true });
  }

  registerProcessor(processor: FxboWebhookQueueProcessor): void {
    this.processor = processor;
  }

  computeBackoffDelayMs(attempt: number): number {
    const exp = Math.min(attempt - 1, 8);
    const delay = Math.min(60_000, this.baseBackoffMs * 2 ** exp);
    const jitter = Math.floor(Math.random() * Math.min(250, delay * 0.2));
    return delay + jitter;
  }

  async enqueue(webhookEventId: string, attempt = 1): Promise<{ jobId: string; queue: string }> {
    const jobId = `fxbo-wh-${webhookEventId}-a${attempt}`;
    const jobPayload: FxboWebhookJob = {
      webhookEventId,
      attempt,
      enqueuedAtIso: new Date().toISOString(),
    };

    if (this.redis.isConnected()) {
      try {
        const client = this.redis.getClient();
        await client.lpush('fxbo:webhook:pending', JSON.stringify(jobPayload));
        await client.ltrim('fxbo:webhook:pending', 0, MAX_WEBHOOK_REDIS_LIST_LENGTH - 1);
        await client.expire('fxbo:webhook:pending', WEBHOOK_REDIS_LIST_TTL_SECONDS);
      } catch {
        // Redis tracking outage must not block durable DB-backed retry processing.
        this.logger.warn({ event: 'fxbo_queue_redis_tracking_failed', webhookEventId }, 'FxboWebhookQueue');
      }
    }

    // Dispatch asynchronously so webhook endpoint responds immediately with 202 Accepted.
    const timer = setTimeout(() => {
      this.pendingTimers.delete(timer);
      void this.executeJob(jobPayload);
    }, 5);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    this.pendingTimers.add(timer);

    return { jobId, queue: 'fxbo-webhooks' };
  }

  async executeJob(
    job: FxboWebhookJob,
    preClaimed = false,
  ): Promise<'PROCESSED' | 'RETRYING' | 'DEAD_LETTER'> {
    if (!this.processor) {
      this.logger.error(
        { event: 'fxbo_queue_no_processor', webhookEventId: job.webhookEventId },
        undefined,
        'FxboWebhookQueue',
      );
      return 'RETRYING';
    }

    if (!preClaimed) {
      const claimed = await this.prisma.webhookEvent.updateMany({
        where: {
          id: job.webhookEventId,
          status: { in: [WebhookStatus.PENDING, WebhookStatus.RETRYING] },
        },
        data: {
          status: WebhookStatus.PROCESSING,
          retryCount: job.attempt - 1,
        },
      });
      if (claimed.count === 0) {
        return 'PROCESSED';
      }
    }

    try {
      await this.processor(job.webhookEventId);
      await this.prisma.webhookEvent.update({
        where: { id: job.webhookEventId },
        data: {
          status: WebhookStatus.PROCESSED,
          processedAt: new Date(),
          lastError: null,
        },
      });
      return 'PROCESSED';
    } catch (err) {
      const sanitizedError =
        err instanceof Error ? err.message.slice(0, 180) : 'WEBHOOK_PROCESSING_FAILED';

      if (job.attempt >= this.maxAttempts) {
        await this.prisma.webhookEvent.update({
          where: { id: job.webhookEventId },
          data: {
            status: WebhookStatus.DEAD_LETTER,
            retryCount: job.attempt,
            lastError: sanitizedError,
          },
        });
        if (this.redis.isConnected()) {
          try {
            const client = this.redis.getClient();
            await client.lpush(
              'fxbo:webhook:dlq',
              JSON.stringify({
                webhookEventId: job.webhookEventId,
                failedAtIso: new Date().toISOString(),
                attempts: job.attempt,
                errorCode: sanitizedError,
              }),
            );
            await client.ltrim('fxbo:webhook:dlq', 0, MAX_WEBHOOK_REDIS_LIST_LENGTH - 1);
            await client.expire('fxbo:webhook:dlq', WEBHOOK_REDIS_LIST_TTL_SECONDS);
          } catch {
            // Database DEAD_LETTER status remains authoritative.
          }
        }
        this.logger.error(
          {
            event: 'fxbo_webhook_dead_letter',
            webhookEventId: job.webhookEventId,
            attempts: job.attempt,
            errorCode: sanitizedError,
          },
          undefined,
          'FxboWebhookQueue',
        );
        return 'DEAD_LETTER';
      }

      const nextDelayMs = this.computeBackoffDelayMs(job.attempt);
      await this.prisma.webhookEvent.update({
        where: { id: job.webhookEventId },
        data: {
          status: WebhookStatus.RETRYING,
          retryCount: job.attempt,
          lastError: sanitizedError,
        },
      });

      const timer = setTimeout(() => {
        this.pendingTimers.delete(timer);
        void this.executeJob({
          webhookEventId: job.webhookEventId,
          attempt: job.attempt + 1,
          enqueuedAtIso: new Date().toISOString(),
        });
      }, nextDelayMs);
      if (typeof timer.unref === 'function') {
        timer.unref();
      }
      this.pendingTimers.add(timer);

      return 'RETRYING';
    }
  }

  async recoverPendingOrRetryingEvents(limit = 25): Promise<number> {
    if (!this.processor) {
      return 0;
    }

    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    const staleCutoff = new Date(Date.now() - 15_000);
    const candidates = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{ id: string; retry_count: number; received_at: Date }>
      >`
        SELECT id, retry_count, received_at
        FROM webhook_events
        WHERE (status = 'PENDING'::"WebhookStatus" AND received_at < ${staleCutoff})
           OR (status = 'RETRYING'::"WebhookStatus" AND updated_at < ${staleCutoff})
        ORDER BY received_at ASC
        LIMIT ${safeLimit}
        FOR UPDATE SKIP LOCKED
      `;

      if (rows.length === 0) {
        return [];
      }

      await tx.webhookEvent.updateMany({
        where: {
          id: { in: rows.map((row) => row.id) },
          status: { in: [WebhookStatus.PENDING, WebhookStatus.RETRYING] },
        },
        data: {
          status: WebhookStatus.PROCESSING,
        },
      });

      return rows;
    });

    let recovered = 0;
    for (const evt of candidates) {
      const nextAttempt = Math.min(this.maxAttempts, evt.retry_count + 1);
      await this.executeJob(
        {
          webhookEventId: evt.id,
          attempt: nextAttempt,
          enqueuedAtIso: new Date(evt.received_at).toISOString(),
        },
        true,
      );
      recovered += 1;
    }
    return recovered;
  }

  onModuleDestroy(): void {
    for (const timer of this.pendingTimers) {
      clearTimeout(timer);
    }
    this.pendingTimers.clear();
  }
}
