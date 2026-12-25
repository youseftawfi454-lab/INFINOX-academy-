import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../../common/exceptions/app.exception';

export interface MarketCalendarEvent {
  id: string;
  titleAr: string;
  titleEn: string;
  currency: string;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  scheduledTimeUtc: string;
  forecast: string;
  previous: string;
}

export interface MarketSessionOverview {
  sessionCode: 'SYDNEY' | 'TOKYO' | 'LONDON' | 'NEW_YORK';
  labelAr: string;
  labelEn: string;
  openUtc: string;
  closeUtc: string;
  status: 'OPEN' | 'CLOSED';
}

export interface MarketInsightsSnapshot {
  mode: 'sandbox_curated' | 'external_feed';
  generatedAtIso: string;
  disclaimerAr: string;
  disclaimerEn: string;
  sessions: MarketSessionOverview[];
  economicCalendar: MarketCalendarEvent[];
  watchlistHighlights: Array<{
    symbol: string;
    category: 'FX' | 'METALS' | 'INDICES' | 'COMMODITIES';
    typicalPipSize: number;
    educationalFocusAr: string;
    educationalFocusEn: string;
  }>;
}

export interface MarketInsightsAdapter {
  readonly mode: 'sandbox_curated' | 'external_feed';
  fetchInsights(locale: 'ar' | 'en'): Promise<MarketInsightsSnapshot>;
}

export const MARKET_INSIGHTS_ADAPTER = Symbol('MARKET_INSIGHTS_ADAPTER');

@Injectable()
export class SandboxCuratedMarketInsightsAdapter implements MarketInsightsAdapter {
  readonly mode = 'sandbox_curated' as const;

  async fetchInsights(_locale: 'ar' | 'en'): Promise<MarketInsightsSnapshot> {
    const now = new Date();
    const hourUtc = now.getUTCHours();

    const isOpen = (openHour: number, closeHour: number): 'OPEN' | 'CLOSED' => {
      if (openHour < closeHour) {
        return hourUtc >= openHour && hourUtc < closeHour ? 'OPEN' : 'CLOSED';
      }
      return hourUtc >= openHour || hourUtc < closeHour ? 'OPEN' : 'CLOSED';
    };

    return {
      mode: this.mode,
      generatedAtIso: now.toISOString(),
      disclaimerAr:
        'مادة تعليمية وإرشادية فقط — لا تمثل نصيحة استثمارية أو توصية بيع أو شراء.',
      disclaimerEn:
        'Educational market context only — does not constitute investment advice or trade recommendations.',
      sessions: [
        {
          sessionCode: 'SYDNEY',
          labelAr: 'جلسة سيدني',
          labelEn: 'Sydney Session',
          openUtc: '21:00',
          closeUtc: '06:00',
          status: isOpen(21, 6),
        },
        {
          sessionCode: 'TOKYO',
          labelAr: 'جلسة طوكيو',
          labelEn: 'Tokyo Session',
          openUtc: '00:00',
          closeUtc: '09:00',
          status: isOpen(0, 9),
        },
        {
          sessionCode: 'LONDON',
          labelAr: 'جلسة لندن',
          labelEn: 'London Session',
          openUtc: '08:00',
          closeUtc: '17:00',
          status: isOpen(8, 17),
        },
        {
          sessionCode: 'NEW_YORK',
          labelAr: 'جلسة نيويورك',
          labelEn: 'New York Session',
          openUtc: '13:00',
          closeUtc: '22:00',
          status: isOpen(13, 22),
        },
      ],
      economicCalendar: [
        {
          id: 'cal-us-cpi',
          titleAr: 'مؤشر أسعار المستهلك الأمريكي (CPI شهري)',
          titleEn: 'US Consumer Price Index (MoM)',
          currency: 'USD',
          impact: 'HIGH',
          scheduledTimeUtc: '13:30 UTC',
          forecast: '0.3%',
          previous: '0.2%',
        },
        {
          id: 'cal-ecb-rate',
          titleAr: 'قرار الفائدة للبنك المركزي الأوروبي',
          titleEn: 'ECB Interest Rate Decision',
          currency: 'EUR',
          impact: 'HIGH',
          scheduledTimeUtc: '13:15 UTC',
          forecast: '2.75%',
          previous: '3.00%',
        },
        {
          id: 'cal-uk-pmi',
          titleAr: 'مؤشر مديري المشتريات الخدمي البريطاني',
          titleEn: 'UK Services PMI',
          currency: 'GBP',
          impact: 'MEDIUM',
          scheduledTimeUtc: '09:30 UTC',
          forecast: '51.4',
          previous: '51.1',
        },
      ],
      watchlistHighlights: [
        {
          symbol: 'EURUSD',
          category: 'FX',
          typicalPipSize: 0.0001,
          educationalFocusAr: 'مراقبة سيولة تداخل جلستي لندن ونيويورك وتأثير فروق العوائد.',
          educationalFocusEn:
            'Observe London–New York session overlap liquidity and rate differential drivers.',
        },
        {
          symbol: 'XAUUSD',
          category: 'METALS',
          typicalPipSize: 0.01,
          educationalFocusAr: 'إدارة حجم العقد والانزلاق المحتمل عند صدور بيانات التضخم والفائدة.',
          educationalFocusEn:
            'Practice strict lot sizing and volatility management around CPI and rate announcements.',
        },
        {
          symbol: 'USDJPY',
          category: 'FX',
          typicalPipSize: 0.01,
          educationalFocusAr: 'فهم حساب النقطة للأزواج ذات التسعير من خانتين عشريتين.',
          educationalFocusEn:
            'Apply 2-decimal pip math and Bank of Japan yield sensitivity principles.',
        },
      ],
    };
  }
}

/**
 * External market insights feed adapter skeleton.
 * Activated only when `MARKET_INSIGHTS_MODE=external_feed` and explicit URL/key are configured.
 */
@Injectable()
export class ExternalFeedMarketInsightsAdapter implements MarketInsightsAdapter {
  readonly mode = 'external_feed' as const;

  constructor(
    private readonly feedUrl: string,
    private readonly apiKey: string,
    private readonly timeoutMs: number,
  ) {}

  async fetchInsights(locale: 'ar' | 'en'): Promise<MarketInsightsSnapshot> {
    if (!this.feedUrl) {
      throw new AppException({
        code: 'MARKET_INSIGHTS_FEED_NOT_CONFIGURED',
        title: 'Market Feed Not Configured',
        detail: 'MARKET_INSIGHTS_FEED_URL must be configured when using external_feed mode.',
        status: HttpStatus.SERVICE_UNAVAILABLE,
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const url = new URL(this.feedUrl);
      url.searchParams.set('locale', locale);
      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
        },
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Feed HTTP ${response.status}`);
      }
      return (await response.json()) as MarketInsightsSnapshot;
    } catch {
      throw new AppException({
        code: 'MARKET_INSIGHTS_UPSTREAM_FAILED',
        title: 'Market Insights Unavailable',
        detail: 'Unable to fetch external market insights at this time.',
        status: HttpStatus.BAD_GATEWAY,
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
