import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema';
import {
  LiveKitMeetingProviderAdapter,
  MEETING_PROVIDER_ADAPTER,
  MockMeetingProviderAdapter,
  ZoomMeetingProviderAdapter,
} from './adapters/meeting-provider.adapter';
import { LiveSessionsController } from './live-sessions.controller';
import { LiveSessionsService } from './live-sessions.service';

@Module({
  controllers: [LiveSessionsController],
  providers: [
    LiveSessionsService,
    {
      provide: MEETING_PROVIDER_ADAPTER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) => {
        const secret = config.get('HASH_PEPPER_SECRET', { infer: true });
        if (process.env.ZOOM_SDK_SECRET) {
          return new ZoomMeetingProviderAdapter(process.env.ZOOM_SDK_SECRET);
        }
        if (process.env.LIVEKIT_API_SECRET) {
          return new LiveKitMeetingProviderAdapter(process.env.LIVEKIT_API_SECRET);
        }
        return new MockMeetingProviderAdapter(secret);
      },
    },
  ],
  exports: [LiveSessionsService],
})
export class LiveSessionsModule {}
