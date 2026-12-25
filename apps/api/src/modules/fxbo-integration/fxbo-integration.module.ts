import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema';
import { AuthModule } from '../auth/auth.module';
import { FXBO_ADAPTER, type FxBackOfficeAdapter } from './adapters/fxbo.adapter.interface';
import {
  FXBO_CLIENT_API_ADAPTER,
  type FxboClientApiAdapter,
} from './adapters/fxbo-client-api.adapter.interface';
import {
  FXBO_REST_ADAPTER,
  type FxboRestAdapter,
} from './adapters/fxbo-rest.adapter.interface';
import { HttpFxBackOfficeAdapter } from './adapters/http-fxbo.adapter';
import { HttpFxboClientApiAdapter } from './adapters/http-fxbo-client-api.adapter';
import { HttpFxboRestAdapter } from './adapters/http-fxbo-rest.adapter';
import { MockFxBackOfficeAdapter } from './adapters/mock-fxbo.adapter';
import { MockFxboClientApiAdapter } from './adapters/mock-fxbo-client-api.adapter';
import { MockFxboRestAdapter } from './adapters/mock-fxbo-rest.adapter';
import {
  FxboAdminController,
  FxboIntegrationController,
  FxboWebhookController,
} from './fxbo-integration.controller';
import { FxboIntegrationService } from './fxbo-integration.service';
import {
  FXBO_CLIENT_CIRCUIT_BREAKER,
  FXBO_REST_CIRCUIT_BREAKER,
  FxboCircuitBreaker,
} from './resilience/circuit-breaker';
import { FxboWebhookQueueService } from './webhooks/fxbo-webhook-queue.service';

@Module({
  imports: [AuthModule],
  controllers: [FxboIntegrationController, FxboWebhookController, FxboAdminController],
  providers: [
    {
      provide: FXBO_ADAPTER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>): FxBackOfficeAdapter => {
        const mode = config.get('FXBO_ADAPTER_MODE', { infer: true });
        if (mode === 'webhook_and_api') {
          return new HttpFxBackOfficeAdapter({
            baseUrl: config.get('FXBO_BASE_URL', { infer: true }),
            apiKey: config.get('FXBO_API_KEY', { infer: true }),
            timeoutMs: config.get('FXBO_HTTP_TIMEOUT_MS', { infer: true }),
            maxRetries: config.get('FXBO_HTTP_MAX_RETRIES', { infer: true }),
            endpoints: {
              accountOpenPath: config.get('FXBO_PATH_ACCOUNT_OPEN', { infer: true }),
              ssoAuthorizePath: config.get('FXBO_PATH_SSO_AUTHORIZE', { infer: true }),
              ssoTokenExchangePath: config.get('FXBO_PATH_SSO_TOKEN_EXCHANGE', { infer: true }),
              clientStatusPath: config.get('FXBO_PATH_CLIENT_STATUS', { infer: true }),
              clientSyncPath: config.get('FXBO_PATH_CLIENT_SYNC', { infer: true }),
              healthPath: config.get('FXBO_PATH_HEALTH', { infer: true }),
            },
          });
        }

        const webhookSecret =
          config.get('FXBO_WEBHOOK_SECRET', { infer: true }) ||
          config.get('HASH_PEPPER_SECRET', { infer: true });
        return new MockFxBackOfficeAdapter(webhookSecret);
      },
    },
    {
      provide: FXBO_REST_ADAPTER,
      inject: [ConfigService, FXBO_ADAPTER],
      useFactory: (
        config: ConfigService<AppEnv, true>,
        sharedAdapter: FxBackOfficeAdapter,
      ): FxboRestAdapter => {
        const mode = config.get('FXBO_ADAPTER_MODE', { infer: true });
        if (mode === 'webhook_and_api') {
          return new HttpFxboRestAdapter({
            baseUrl: config.get('FXBO_BASE_URL', { infer: true }),
            apiKey: config.get('FXBO_API_KEY', { infer: true }),
            timeoutMs: config.get('FXBO_HTTP_TIMEOUT_MS', { infer: true }),
            maxRetries: config.get('FXBO_HTTP_MAX_RETRIES', { infer: true }),
            endpoints: {
              clientStatusPath: config.get('FXBO_PATH_CLIENT_STATUS', { infer: true }),
              clientSyncPath: config.get('FXBO_PATH_CLIENT_SYNC', { infer: true }),
              healthPath: config.get('FXBO_PATH_HEALTH', { infer: true }),
            },
          });
        }
        return new MockFxboRestAdapter(
          sharedAdapter instanceof MockFxBackOfficeAdapter ? sharedAdapter : undefined,
        );
      },
    },
    {
      provide: FXBO_CLIENT_API_ADAPTER,
      inject: [ConfigService, FXBO_ADAPTER],
      useFactory: (
        config: ConfigService<AppEnv, true>,
        sharedAdapter: FxBackOfficeAdapter,
      ): FxboClientApiAdapter => {
        const mode = config.get('FXBO_ADAPTER_MODE', { infer: true });
        if (mode === 'webhook_and_api') {
          return new HttpFxboClientApiAdapter({
            baseUrl:
              config.get('FXBO_CLIENT_API_BASE_URL', { infer: true }) ||
              config.get('FXBO_BASE_URL', { infer: true }),
            apiKey:
              config.get('FXBO_CLIENT_API_KEY', { infer: true }) ||
              config.get('FXBO_API_KEY', { infer: true }),
            timeoutMs: config.get('FXBO_HTTP_TIMEOUT_MS', { infer: true }),
            maxRetries: config.get('FXBO_HTTP_MAX_RETRIES', { infer: true }),
            endpoints: {
              accountOpenPath: config.get('FXBO_PATH_ACCOUNT_OPEN', { infer: true }),
              ssoAuthorizePath: config.get('FXBO_PATH_SSO_AUTHORIZE', { infer: true }),
              ssoTokenExchangePath: config.get('FXBO_PATH_SSO_TOKEN_EXCHANGE', { infer: true }),
              clientWidgetTokenPath: config.get('FXBO_PATH_CLIENT_WIDGET_TOKEN', { infer: true }),
              healthPath: config.get('FXBO_PATH_HEALTH', { infer: true }),
            },
          });
        }
        const mockStore =
          sharedAdapter instanceof MockFxBackOfficeAdapter
            ? sharedAdapter
            : new MockFxBackOfficeAdapter(
                config.get('FXBO_WEBHOOK_SECRET', { infer: true }) ||
                  config.get('HASH_PEPPER_SECRET', { infer: true }),
              );
        return new MockFxboClientApiAdapter(mockStore);
      },
    },
    {
      provide: FxboCircuitBreaker,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) =>
        new FxboCircuitBreaker(
          config.get('FXBO_CB_FAILURE_THRESHOLD', { infer: true }),
          config.get('FXBO_CB_COOLDOWN_MS', { infer: true }),
          2,
        ),
    },
    {
      provide: FXBO_REST_CIRCUIT_BREAKER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) =>
        new FxboCircuitBreaker(
          config.get('FXBO_CB_FAILURE_THRESHOLD', { infer: true }),
          config.get('FXBO_CB_COOLDOWN_MS', { infer: true }),
          2,
        ),
    },
    {
      provide: FXBO_CLIENT_CIRCUIT_BREAKER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) =>
        new FxboCircuitBreaker(
          config.get('FXBO_CB_FAILURE_THRESHOLD', { infer: true }),
          config.get('FXBO_CB_COOLDOWN_MS', { infer: true }),
          2,
        ),
    },
    FxboWebhookQueueService,
    FxboIntegrationService,
  ],
  exports: [
    FXBO_ADAPTER,
    FXBO_REST_ADAPTER,
    FXBO_CLIENT_API_ADAPTER,
    FXBO_REST_CIRCUIT_BREAKER,
    FXBO_CLIENT_CIRCUIT_BREAKER,
    FxboIntegrationService,
    FxboCircuitBreaker,
  ],
})
export class FxboIntegrationModule {}
