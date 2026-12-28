import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema';
import {
  createStreamProviderAdapter,
  STREAM_PROVIDER_ADAPTER,
} from './adapters/stream-provider.adapter';
import { FfmpegHlsService } from './ffmpeg-hls.service';
import { NoRawVideoResponseInterceptor } from './interceptors/no-raw-video.interceptor';
import { LocalHlsStorageService } from './local-hls-storage.service';
import { VideoProtectionController } from './video-protection.controller';
import { VideoProtectionService } from './video-protection.service';
import { VideoStreamController } from './video-stream.controller';

@Module({
  controllers: [VideoProtectionController, VideoStreamController],
  providers: [
    VideoProtectionService,
    LocalHlsStorageService,
    FfmpegHlsService,
    NoRawVideoResponseInterceptor,
    {
      provide: STREAM_PROVIDER_ADAPTER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) => createStreamProviderAdapter(config),
    },
  ],
  exports: [
    VideoProtectionService,
    LocalHlsStorageService,
    FfmpegHlsService,
    STREAM_PROVIDER_ADAPTER,
  ],
})
export class VideoProtectionModule {}
