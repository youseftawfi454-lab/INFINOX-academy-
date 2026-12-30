import { Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import type { AppEnv } from '../../config/env.schema';
import { PinoLoggerService } from '../logger/pino-logger.service';

interface MemoryWindowEntry {
  count: number;
  expiresAt: number;
}

interface MemoryStringEntry {
  value: string;
  expiresAt: number;
}

const MAX_MEMORY_RATE_LIMIT_KEYS = 10_000;
const MAX_MEMORY_KV_KEYS = 5_000;
const REDIS_WARN_THROTTLE_MS = 60_000;

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;
  private isReady = false;
  private lastWarnAt = 0;
  private readonly memoryCounters = new Map<string, MemoryWindowEntry>();
  private readonly memoryStrings = new Map<string, MemoryStringEntry>();

  constructor(
    private readonly config: ConfigService<AppEnv, true>,
    @Optional() private readonly logger?: PinoLoggerService,
  ) {
    const redisUrl = this.config.get('REDIS_URL', { infer: true });
    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2000,
      enableReadyCheck: true,
      lazyConnect: false,
      retryStrategy: (times: number) => Math.min(times * 1000, 30_000),
    });

    this.client.on('ready', () => {
      this.isReady = true;
      this.logger?.log({ event: 'redis_connected' }, 'RedisService');
    });

    this.client.on('close', () => {
      this.isReady = false;
    });

    this.client.on('end', () => {
      this.isReady = false;
    });

    this.client.on('error', (err: Error) => {
      this.isReady = false;
      this.warnThrottled('redis_connection_error', err.message);
    });
  }

  private warnThrottled(event: string, message: string): void {
    const now = Date.now();
    if (now - this.lastWarnAt < REDIS_WARN_THROTTLE_MS) {
      return;
    }
    this.lastWarnAt = now;
    if (this.logger) {
      this.logger.warn({ event, errMessage: message }, 'RedisService');
      return;
    }
    console.warn(`[RedisService] ${event}: ${message}`);
  }

  private incrementInMemory(
    key: string,
    windowSeconds: number,
  ): { count: number; ttl: number } {
    const now = Date.now();
    const safeWindow = Math.max(1, windowSeconds);

    if (this.memoryCounters.size >= MAX_MEMORY_RATE_LIMIT_KEYS) {
      for (const [entryKey, entry] of this.memoryCounters) {
        if (entry.expiresAt <= now) {
          this.memoryCounters.delete(entryKey);
        }
      }
      if (this.memoryCounters.size >= MAX_MEMORY_RATE_LIMIT_KEYS) {
        const oldestKey = this.memoryCounters.keys().next().value;
        if (oldestKey !== undefined) {
          this.memoryCounters.delete(oldestKey);
        }
      }
    }

    const existing = this.memoryCounters.get(key);
    if (!existing || existing.expiresAt <= now) {
      const expiresAt = now + safeWindow * 1000;
      this.memoryCounters.set(key, { count: 1, expiresAt });
      return { count: 1, ttl: safeWindow };
    }

    existing.count += 1;
    const ttl = Math.max(1, Math.ceil((existing.expiresAt - now) / 1000));
    return { count: existing.count, ttl };
  }

  getClient(): Redis {
    return this.client;
  }

  isConnected(): boolean {
    return this.isReady;
  }

  async ping(): Promise<boolean> {
    if (!this.isReady) {
      return false;
    }
    try {
      const reply = await this.client.ping();
      return reply === 'PONG';
    } catch {
      this.isReady = false;
      return false;
    }
  }

  async incrementWithWindow(
    key: string,
    windowSeconds: number,
  ): Promise<{ count: number; ttl: number }> {
    if (!this.isReady) {
      this.warnThrottled(
        'redis_rate_limit_fallback',
        'Redis is unavailable; falling back to in-memory throttling.',
      );
      return this.incrementInMemory(key, windowSeconds);
    }

    try {
      const pipeline = this.client.multi();
      pipeline.incr(key);
      pipeline.ttl(key);
      const results = await pipeline.exec();
      if (!results || results[0]?.[0] || results[1]?.[0]) {
        throw results?.[0]?.[0] ?? results?.[1]?.[0] ?? new Error('Redis pipeline failed');
      }
      const count = Number(results[0]?.[1] ?? 1);
      let ttl = Number(results[1]?.[1] ?? -1);
      if (ttl < 0) {
        await this.client.expire(key, windowSeconds);
        ttl = windowSeconds;
      }
      return { count, ttl };
    } catch (err) {
      this.isReady = false;
      this.warnThrottled(
        'redis_rate_limit_fallback',
        err instanceof Error ? err.message : 'Redis error during throttling',
      );
      return this.incrementInMemory(key, windowSeconds);
    }
  }

  private setInMemoryString(key: string, value: string, ttlSeconds: number): void {
    const now = Date.now();
    if (this.memoryStrings.size >= MAX_MEMORY_KV_KEYS) {
      for (const [entryKey, entry] of this.memoryStrings) {
        if (entry.expiresAt <= now) {
          this.memoryStrings.delete(entryKey);
        }
      }
      if (this.memoryStrings.size >= MAX_MEMORY_KV_KEYS) {
        const oldestKey = this.memoryStrings.keys().next().value;
        if (oldestKey !== undefined) {
          this.memoryStrings.delete(oldestKey);
        }
      }
    }
    const expiresAt = ttlSeconds > 0 ? now + ttlSeconds * 1000 : now + 3_600_000;
    this.memoryStrings.set(key, { value, expiresAt });
  }

  private getInMemoryString(key: string): string | null {
    const entry = this.memoryStrings.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.memoryStrings.delete(key);
      return null;
    }
    return entry.value;
  }

  async setWithTtl(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (!this.isReady) {
      this.warnThrottled(
        'redis_kv_fallback',
        'Redis is unavailable; falling back to bounded in-memory ephemeral store.',
      );
      this.setInMemoryString(key, value, ttlSeconds);
      return;
    }
    try {
      if (ttlSeconds > 0) {
        await this.client.set(key, value, 'EX', ttlSeconds);
      } else {
        await this.client.set(key, value);
      }
    } catch (err) {
      this.isReady = false;
      this.warnThrottled(
        'redis_kv_fallback',
        err instanceof Error ? err.message : 'Redis error during setWithTtl',
      );
      this.setInMemoryString(key, value, ttlSeconds);
    }
  }

  async getString(key: string): Promise<string | null> {
    if (!this.isReady) {
      return this.getInMemoryString(key);
    }
    try {
      return await this.client.get(key);
    } catch (err) {
      this.isReady = false;
      this.warnThrottled(
        'redis_kv_fallback',
        err instanceof Error ? err.message : 'Redis error during getString',
      );
      return this.getInMemoryString(key);
    }
  }

  private getDelInMemoryString(key: string): string | null {
    const value = this.getInMemoryString(key);
    if (value !== null) {
      this.memoryStrings.delete(key);
    }
    return value;
  }

  async getDel(key: string): Promise<string | null> {
    if (!this.isReady) {
      return this.getDelInMemoryString(key);
    }
    try {
      try {
        return await this.client.getdel(key);
      } catch (innerErr) {
        const message = innerErr instanceof Error ? innerErr.message : '';
        if (/unknown command/i.test(message)) {
          const results = await this.client.multi().get(key).del(key).exec();
          if (!results || results[0]?.[0]) {
            throw results?.[0]?.[0] ?? new Error('Redis getDel pipeline failed');
          }
          return (results[0]?.[1] as string | null) ?? null;
        }
        throw innerErr;
      }
    } catch (err) {
      this.isReady = false;
      this.warnThrottled(
        'redis_kv_fallback',
        err instanceof Error ? err.message : 'Redis error during getDel',
      );
      return this.getDelInMemoryString(key);
    }
  }

  async delKey(key: string): Promise<void> {
    this.memoryStrings.delete(key);
    if (!this.isReady) {
      return;
    }
    try {
      await this.client.del(key);
    } catch (err) {
      this.isReady = false;
      this.warnThrottled(
        'redis_kv_fallback',
        err instanceof Error ? err.message : 'Redis error during delKey',
      );
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.getString(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await this.setWithTtl(key, JSON.stringify(value), ttlSeconds);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.isReady) {
      try {
        await this.client.quit();
        return;
      } catch {
        // Fall through to hard disconnect on shutdown.
      }
    }
    this.client.disconnect();
  }
}
