import { Module } from '@nestjs/common';
import { FxboIntegrationModule } from '../fxbo-integration/fxbo-integration.module';
import { AdminAnalyticsController } from './admin-analytics.controller';
import { AdminAnalyticsService } from './admin-analytics.service';

@Module({
  imports: [FxboIntegrationModule],
  controllers: [AdminAnalyticsController],
  providers: [AdminAnalyticsService],
})
export class AdminAnalyticsModule {}
