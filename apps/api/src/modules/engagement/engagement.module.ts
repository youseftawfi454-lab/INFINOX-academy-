import { Module } from '@nestjs/common';
import { EngagementController } from './engagement.controller';
import { EngagementService } from './engagement.service';
import { WebPushService } from './web-push.service';

@Module({
  controllers: [EngagementController],
  providers: [EngagementService, WebPushService],
  exports: [EngagementService, WebPushService],
})
export class EngagementModule {}
