import { NestFactory } from '@nestjs/core';
import { BackupStatus } from '@prisma/client';
import { AppModule } from './app.module';
import { PinoLoggerService } from './common/logger/pino-logger.service';
import { PrismaService } from './common/prisma/prisma.service';
import { BackupQueueService } from './modules/backups/backup-queue.service';
import { FxboWebhookQueueService } from './modules/fxbo-integration/webhooks/fxbo-webhook-queue.service';

async function bootstrapWorker(): Promise<void> {
  const logger = new PinoLoggerService();
  const app = await NestFactory.createApplicationContext(AppModule, { logger });
  app.enableShutdownHooks();

  const prisma = app.get(PrismaService);
  const webhookQueue = app.get(FxboWebhookQueueService);
  const backupQueue = app.get(BackupQueueService);

  let isRunningCycle = false;

  const runHousekeepingCycle = async () => {
    if (isRunningCycle) return;
    isRunningCycle = true;
    try {
      const [recoveredCount, recoveredBackups, scheduledBackups] = await Promise.all([
        webhookQueue.recoverPendingOrRetryingEvents(25),
        backupQueue.recoverQueuedJobs(10),
        backupQueue.triggerDueScheduledPolicies(),
      ]);
      const now = new Date();
      const staleRetentionCutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const staleBackupCutoff = new Date(now.getTime() - 2 * 60 * 60 * 1000);

      // Revoke overdue video sessions that missed client unload cleanup.
      const expiredVideo = await prisma.videoAccessSession.updateMany({
        where: {
          revokedAt: null,
          expiresAt: { lt: now },
        },
        data: {
          revokedAt: now,
          revokeReason: 'TTL_EXPIRED_WORKER',
        },
      });

      // Prune long-expired portal-scoped refresh tokens beyond retention period.
      const prunedRefresh = await prisma.refreshToken.deleteMany({
        where: {
          expiresAt: { lt: staleRetentionCutoff },
        },
      });

      // Fail stuck backup jobs that remained in RUNNING longer than 2 hours without completion.
      const stuckBackups = await prisma.backupJob.updateMany({
        where: {
          status: BackupStatus.RUNNING,
          startedAt: { lt: staleBackupCutoff },
        },
        data: {
          status: BackupStatus.FAILED,
          finishedAt: now,
          errorSummary: 'Worker watchdog marked backup job timed out after 2 hours.',
        },
      });

      if (
        recoveredCount > 0 ||
        recoveredBackups > 0 ||
        scheduledBackups > 0 ||
        expiredVideo.count > 0 ||
        prunedRefresh.count > 0 ||
        stuckBackups.count > 0
      ) {
        logger.log(
          {
            event: 'worker_housekeeping_cycle',
            recoveredWebhooks: recoveredCount,
            recoveredBackupJobs: recoveredBackups,
            scheduledBackupJobs: scheduledBackups,
            expiredVideoSessionsClosed: expiredVideo.count,
            prunedRefreshTokens: prunedRefresh.count,
            timedOutBackupJobs: stuckBackups.count,
          },
          'Worker',
        );
      }
    } catch (error) {
      logger.error(
        {
          event: 'worker_cycle_failed',
          errMessage: error instanceof Error ? error.message : String(error),
        },
        undefined,
        'Worker',
      );
    } finally {
      isRunningCycle = false;
    }
  };

  // Run immediately once on startup, then every 30 seconds.
  void runHousekeepingCycle();
  const interval = setInterval(() => {
    void runHousekeepingCycle();
  }, 30_000);

  const shutdown = async (signal: string) => {
    clearInterval(interval);
    logger.log({ event: 'worker_shutting_down', signal }, 'Worker');
    await app.close();
    process.exit(0);
  };

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  logger.log({ event: 'worker_started' }, 'Worker');
}

void bootstrapWorker();
