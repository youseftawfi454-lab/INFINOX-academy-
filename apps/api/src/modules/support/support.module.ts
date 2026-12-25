import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema';
import {
  FxboSyncServiceDeskAdapter,
  InternalOnlyServiceDeskAdapter,
  SERVICE_DESK_ADAPTER,
  type ServiceDeskAdapter,
} from './adapters/service-desk.adapter';
import { SupportController } from './support.controller';
import { SupportService } from './support.service';

@Module({
  controllers: [SupportController],
  providers: [
    SupportService,
    {
      provide: SERVICE_DESK_ADAPTER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>): ServiceDeskAdapter => {
        const mode = config.get('FXBO_SERVICE_DESK_MODE', { infer: true });
        if (mode === 'fxbo_sync') {
          return new FxboSyncServiceDeskAdapter(
            config.get('FXBO_BASE_URL', { infer: true }),
            config.get('FXBO_API_KEY', { infer: true }),
            process.env.FXBO_PATH_SERVICE_DESK_SYNC?.trim() ?? '',
            config.get('FXBO_HTTP_TIMEOUT_MS', { infer: true }),
          );
        }
        return new InternalOnlyServiceDeskAdapter();
      },
    },
  ],
  exports: [SupportService],
})
export class SupportModule {}
