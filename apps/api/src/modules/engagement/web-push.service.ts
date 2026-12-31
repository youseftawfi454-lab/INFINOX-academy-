import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { isAllowedPushEndpoint, isSafeInternalActionPath } from './push-security';

interface WebPushModuleLike {
  setVapidDetails: (subject: string, publicKey: string, privateKey: string) => void;
  sendNotification: (
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options?: { TTL?: number; urgency?: 'very-low' | 'low' | 'normal' | 'high' },
  ) => Promise<unknown>;
}

export interface WebPushPayload {
  title: string;
  body: string;
  actionPath?: string | null;
  tag?: string;
}

export interface PushDispatchResult {
  attempted: number;
  sent: number;
  removedExpired: number;
  failed: number;
  skippedReason?: 'not_configured' | 'no_subscriptions';
}

const SEND_CHUNK_SIZE = 25;

@Injectable()
export class WebPushService {
  private readonly logger = new Logger(WebPushService.name);
  private initialized = false;
  private webPushLib: WebPushModuleLike | null = null;
  private publicKey: string | null = null;
  private unavailableReason: 'missing_env' | 'missing_dependency' | null = null;

  constructor(private readonly prisma: PrismaService) {}

  private ensureInitialized(): boolean {
    if (this.initialized) {
      return Boolean(this.webPushLib && this.publicKey);
    }
    this.initialized = true;

    const pub = process.env.VAPID_PUBLIC_KEY?.trim() || '';
    const priv = process.env.VAPID_PRIVATE_KEY?.trim() || '';
    const subject = process.env.VAPID_SUBJECT?.trim() || '';

    if (!pub || !priv || !subject) {
      this.unavailableReason = 'missing_env';
      return false;
    }

    try {
      // Dynamic require avoids hard build/boot crash when optional web-push package is not yet installed.
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const mod = require('web-push') as WebPushModuleLike;
      mod.setVapidDetails(subject, pub, priv);
      this.webPushLib = mod;
      this.publicKey = pub;
      return true;
    } catch {
      this.unavailableReason = 'missing_dependency';
      this.logger.warn('Optional web-push package not installed; background push disabled.');
      return false;
    }
  }

  getPublicKeyInfo(): { configured: boolean; publicKey: string | null } {
    const ready = this.ensureInitialized();
    return {
      configured: ready,
      publicKey: ready ? this.publicKey : null,
    };
  }

  async getStats() {
    const ready = this.ensureInitialized();
    const totalSubscriptions = await this.prisma.pushSubscription.count();
    return {
      configured: ready,
      unavailableReason: ready ? null : this.unavailableReason,
      totalSubscriptions,
    };
  }

  /**
   * Dispatches non-sensitive Web Push alerts to all active devices of the target user IDs.
   * Automatically removes expired/gone subscriptions (HTTP 404 or 410).
   */
  async sendToUsers(userIds: string[], payload: WebPushPayload): Promise<PushDispatchResult> {
    if (!this.ensureInitialized() || !this.webPushLib) {
      return {
        attempted: 0,
        sent: 0,
        removedExpired: 0,
        failed: 0,
        skippedReason: 'not_configured',
      };
    }

    const uniqueUserIds = Array.from(new Set(userIds)).filter(Boolean);
    if (uniqueUserIds.length === 0) {
      return {
        attempted: 0,
        sent: 0,
        removedExpired: 0,
        failed: 0,
        skippedReason: 'no_subscriptions',
      };
    }

    const subscriptions = await this.prisma.pushSubscription.findMany({
      where: { userId: { in: uniqueUserIds } },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });

    if (subscriptions.length === 0) {
      return {
        attempted: 0,
        sent: 0,
        removedExpired: 0,
        failed: 0,
        skippedReason: 'no_subscriptions',
      };
    }

    const safeActionPath =
      payload.actionPath && isSafeInternalActionPath(payload.actionPath)
        ? payload.actionPath
        : '/ar/clients/notifications';

    // Strict zero-PII/zero-token payload
    const bodyJson = JSON.stringify({
      title: payload.title.slice(0, 140),
      body: payload.body.slice(0, 300),
      actionPath: safeActionPath,
      tag: (payload.tag || 'infinox-academy-notification').slice(0, 80),
    });

    let sent = 0;
    let failed = 0;
    const deadIds: string[] = [];
    const usedIds: string[] = [];

    for (let i = 0; i < subscriptions.length; i += SEND_CHUNK_SIZE) {
      const chunk = subscriptions.slice(i, i + SEND_CHUNK_SIZE);
      await Promise.all(
        chunk.map(async (sub) => {
          if (!isAllowedPushEndpoint(sub.endpoint)) {
            deadIds.push(sub.id);
            return;
          }
          try {
            await this.webPushLib!.sendNotification(
              {
                endpoint: sub.endpoint,
                keys: { p256dh: sub.p256dh, auth: sub.auth },
              },
              bodyJson,
              { TTL: 86400, urgency: 'high' },
            );
            sent += 1;
            usedIds.push(sub.id);
          } catch (err: unknown) {
            const statusCode =
              typeof err === 'object' && err !== null && 'statusCode' in err
                ? Number((err as { statusCode?: unknown }).statusCode)
                : 0;
            if (statusCode === 404 || statusCode === 410) {
              deadIds.push(sub.id);
            } else {
              failed += 1;
            }
          }
        }),
      );
    }

    if (deadIds.length > 0) {
      await this.prisma.pushSubscription
        .deleteMany({ where: { id: { in: deadIds } } })
        .catch(() => undefined);
    }
    if (usedIds.length > 0) {
      await this.prisma.pushSubscription
        .updateMany({ where: { id: { in: usedIds } }, data: { lastUsedAt: new Date() } })
        .catch(() => undefined);
    }

    return {
      attempted: subscriptions.length,
      sent,
      removedExpired: deadIds.length,
      failed,
    };
  }
}
