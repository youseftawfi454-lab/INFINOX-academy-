import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema';
import {
  createStreamProviderAdapter,
  STREAM_PROVIDER_ADAPTER,
} from './adapters/stream-provider.adapter';
import { NoRawVideoResponseInterceptor } from './interceptors/no-raw-video.interceptor';
import { VideoProtectionController } from './video-protection.controller';
import { VideoProtectionService } from './video-protection.service';

@Module({
  controllers: [VideoProtectionController],
  providers: [
    VideoProtectionService,
    NoRawVideoResponseInterceptor,
    {
      provide: STREAM_PROVIDER_ADAPTER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) => createStreamProviderAdapter(config),
    },
  ],
  exports: [VideoProtectionService, STREAM_PROVIDER_ADAPTER],
})
export class VideoProtectionModule {}
