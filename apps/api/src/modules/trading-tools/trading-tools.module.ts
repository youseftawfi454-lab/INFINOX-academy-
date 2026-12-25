import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema';
import {
  ExternalFeedMarketInsightsAdapter,
  MARKET_INSIGHTS_ADAPTER,
  SandboxCuratedMarketInsightsAdapter,
  type MarketInsightsAdapter,
} from './adapters/market-insights.adapter';
import { TradingToolsController } from './trading-tools.controller';
import { TradingToolsService } from './trading-tools.service';

@Module({
  controllers: [TradingToolsController],
  providers: [
    TradingToolsService,
    {
      provide: MARKET_INSIGHTS_ADAPTER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>): MarketInsightsAdapter => {
        const mode = config.get('MARKET_INSIGHTS_MODE', { infer: true });
        if (mode === 'external_feed') {
          return new ExternalFeedMarketInsightsAdapter(
            process.env.MARKET_INSIGHTS_FEED_URL?.trim() ?? '',
            process.env.MARKET_INSIGHTS_FEED_API_KEY?.trim() ?? '',
            config.get('FXBO_HTTP_TIMEOUT_MS', { infer: true }),
          );
        }
        return new SandboxCuratedMarketInsightsAdapter();
      },
    },
  ],
  exports: [TradingToolsService],
})
export class TradingToolsModule {}
