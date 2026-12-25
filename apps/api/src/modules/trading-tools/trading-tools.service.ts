import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { Prisma, TradingToolType } from '@prisma/client';
import { buildPaginatedMeta } from '../../common/dto/pagination-query.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  MARKET_INSIGHTS_ADAPTER,
  type MarketInsightsAdapter,
  type MarketInsightsSnapshot,
} from './adapters/market-insights.adapter';
import type {
  CalculateMarginDto,
  CalculatePipValueDto,
  CalculateSpreadCostDto,
  ListTradingCalculationsQueryDto,
  MarketInsightsQueryDto,
} from './dto/trading-tools.dto';

function roundTo(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function inferInstrumentSpecs(symbolRaw: string): {
  symbol: string;
  contractSize: number;
  pipSize: number;
  baseCurrency: string;
  quoteCurrency: string;
} {
  const symbol = symbolRaw.trim().toUpperCase();
  if (symbol.startsWith('XAU')) {
    return {
      symbol,
      contractSize: 100,
      pipSize: 0.01,
      baseCurrency: 'XAU',
      quoteCurrency: symbol.slice(3, 6) || 'USD',
    };
  }
  if (symbol.startsWith('XAG')) {
    return {
      symbol,
      contractSize: 5000,
      pipSize: 0.001,
      baseCurrency: 'XAG',
      quoteCurrency: symbol.slice(3, 6) || 'USD',
    };
  }

  const baseCurrency = symbol.slice(0, 3);
  const quoteCurrency = symbol.slice(3, 6) || 'USD';
  const pipSize = quoteCurrency === 'JPY' ? 0.01 : 0.0001;

  return {
    symbol,
    contractSize: 100_000,
    pipSize,
    baseCurrency,
    quoteCurrency,
  };
}

@Injectable()
export class TradingToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    @Inject(MARKET_INSIGHTS_ADAPTER) private readonly insightsAdapter: MarketInsightsAdapter,
  ) {}

  async calculatePipValue(dto: CalculatePipValueDto, actor: AuthenticatedUser) {
    const specs = inferInstrumentSpecs(dto.symbol);
    const contractSize = dto.contractSize ?? specs.contractSize;
    const accountCurrency = dto.accountCurrency ?? 'USD';
    const units = contractSize * dto.lotSize;
    const pipValueInQuote = units * specs.pipSize;

    const conversionRate =
      dto.conversionRate ??
      (specs.quoteCurrency === accountCurrency ? 1 : 1);
    const pipValueAccount = roundTo(pipValueInQuote * conversionRate, 4);

    const outputs = {
      symbol: specs.symbol,
      accountCurrency,
      contractSize,
      totalUnits: units,
      pipSize: specs.pipSize,
      pipValueInQuote: roundTo(pipValueInQuote, 4),
      conversionRateApplied: conversionRate,
      pipValueAccountCurrency: pipValueAccount,
      tenthPipValueAccountCurrency: roundTo(pipValueAccount * 0.1, 4),
    };

    let savedLogId: string | null = null;
    if (dto.save === true) {
      const log = await this.prisma.tradingToolCalculationLog.create({
        data: {
          userId: actor.userId,
          toolType: TradingToolType.PIP_VALUE,
          symbol: specs.symbol,
          inputsJson: {
            symbol: specs.symbol,
            lotSize: dto.lotSize,
            accountCurrency,
            contractSize,
            conversionRate: dto.conversionRate ?? null,
          } as Prisma.InputJsonValue,
          outputsJson: outputs as Prisma.InputJsonValue,
          note: dto.note?.trim() ?? null,
        },
        select: { id: true },
      });
      savedLogId = log.id;
    }

    return {
      toolType: TradingToolType.PIP_VALUE,
      saved: dto.save === true,
      savedLogId,
      outputs,
    };
  }

  async calculateMargin(dto: CalculateMarginDto, actor: AuthenticatedUser) {
    const specs = inferInstrumentSpecs(dto.symbol);
    const contractSize = dto.contractSize ?? specs.contractSize;
    const accountCurrency = dto.accountCurrency ?? 'USD';
    const units = contractSize * dto.lotSize;

    let baseToAccountRate = dto.baseToAccountRate;
    if (!baseToAccountRate) {
      if (specs.baseCurrency === accountCurrency) {
        baseToAccountRate = 1;
      } else if (specs.quoteCurrency === accountCurrency) {
        baseToAccountRate = dto.entryPrice;
      } else {
        baseToAccountRate = 1;
      }
    }

    const notionalAccountValue = roundTo(units * baseToAccountRate, 2);
    const requiredMargin = roundTo(notionalAccountValue / dto.leverage, 2);
    const marginPercent = roundTo((1 / dto.leverage) * 100, 4);

    const outputs = {
      symbol: specs.symbol,
      accountCurrency,
      contractSize,
      totalUnits: units,
      entryPrice: dto.entryPrice,
      leverage: dto.leverage,
      baseToAccountRateApplied: baseToAccountRate,
      notionalAccountValue,
      requiredMargin,
      marginPercent,
    };

    let savedLogId: string | null = null;
    if (dto.save === true) {
      const log = await this.prisma.tradingToolCalculationLog.create({
        data: {
          userId: actor.userId,
          toolType: TradingToolType.MARGIN_CALCULATOR,
          symbol: specs.symbol,
          inputsJson: {
            symbol: specs.symbol,
            lotSize: dto.lotSize,
            leverage: dto.leverage,
            entryPrice: dto.entryPrice,
            accountCurrency,
            contractSize,
            baseToAccountRate: dto.baseToAccountRate ?? null,
          } as Prisma.InputJsonValue,
          outputsJson: outputs as Prisma.InputJsonValue,
          note: dto.note?.trim() ?? null,
        },
        select: { id: true },
      });
      savedLogId = log.id;
    }

    return {
      toolType: TradingToolType.MARGIN_CALCULATOR,
      saved: dto.save === true,
      savedLogId,
      outputs,
    };
  }

  async calculateSpreadCost(dto: CalculateSpreadCostDto, actor: AuthenticatedUser) {
    const specs = inferInstrumentSpecs(dto.symbol);
    const accountCurrency = dto.accountCurrency ?? 'USD';
    const units = specs.contractSize * dto.lotSize;
    const pipValueInQuote = units * specs.pipSize;
    const conversionRate =
      dto.conversionRate ?? (specs.quoteCurrency === accountCurrency ? 1 : 1);
    const pipValueAccount = pipValueInQuote * conversionRate;

    const spreadCost = roundTo(pipValueAccount * dto.spreadPips, 4);
    const commissionCost = roundTo((dto.commissionPerLotUsd ?? 0) * dto.lotSize, 4);
    const totalExecutionCost = roundTo(spreadCost + commissionCost, 4);
    const breakEvenPips =
      pipValueAccount > 0 ? roundTo(totalExecutionCost / pipValueAccount, 2) : 0;

    const outputs = {
      symbol: specs.symbol,
      accountCurrency,
      pipSize: specs.pipSize,
      pipValueAccountCurrency: roundTo(pipValueAccount, 4),
      spreadPips: dto.spreadPips,
      spreadCost,
      commissionCost,
      totalExecutionCost,
      breakEvenPips,
    };

    let savedLogId: string | null = null;
    if (dto.save === true) {
      const log = await this.prisma.tradingToolCalculationLog.create({
        data: {
          userId: actor.userId,
          toolType: TradingToolType.SPREAD_COST,
          symbol: specs.symbol,
          inputsJson: {
            symbol: specs.symbol,
            lotSize: dto.lotSize,
            spreadPips: dto.spreadPips,
            commissionPerLotUsd: dto.commissionPerLotUsd ?? 0,
            accountCurrency,
          } as Prisma.InputJsonValue,
          outputsJson: outputs as Prisma.InputJsonValue,
          note: dto.note?.trim() ?? null,
        },
        select: { id: true },
      });
      savedLogId = log.id;
    }

    return {
      toolType: TradingToolType.SPREAD_COST,
      saved: dto.save === true,
      savedLogId,
      outputs,
    };
  }

  async listSavedCalculations(
    query: ListTradingCalculationsQueryDto,
    actor: AuthenticatedUser,
  ) {
    const where: Prisma.TradingToolCalculationLogWhereInput = {
      userId: actor.userId,
    };
    if (query.toolType) where.toolType = query.toolType;
    if (query.search) {
      where.OR = [
        { symbol: { contains: query.search, mode: 'insensitive' } },
        { note: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const skip = (query.page - 1) * query.limit;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.tradingToolCalculationLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: query.limit,
      }),
      this.prisma.tradingToolCalculationLog.count({ where }),
    ]);

    return { items, meta: buildPaginatedMeta(total, query.page, query.limit) };
  }

  async deleteSavedCalculation(id: string, actor: AuthenticatedUser) {
    const log = await this.prisma.tradingToolCalculationLog.findUnique({ where: { id } });
    if (!log || log.userId !== actor.userId) {
      throw new AppException({
        code: 'IDOR_ACCESS_DENIED',
        title: 'Calculation Log Not Found',
        detail: 'You can only delete your own saved trading calculations.',
        status: HttpStatus.FORBIDDEN,
      });
    }

    await this.prisma.tradingToolCalculationLog.delete({ where: { id } });
    return { deleted: true, id };
  }

  async getMarketInsights(query: MarketInsightsQueryDto): Promise<MarketInsightsSnapshot> {
    const locale = query.locale ?? 'ar';
    const cacheKey = `trading-tools:insights:${locale}`;

    try {
      const cached = await this.redis.getJson<MarketInsightsSnapshot>(cacheKey);
      if (cached) {
        return cached;
      }
    } catch {
      // Cache read failure falls back cleanly to adapter fetch.
    }

    const fresh = await this.insightsAdapter.fetchInsights(locale);
    try {
      await this.redis.setJson(cacheKey, fresh, 300);
    } catch {
      // Non-fatal cache write failure.
    }
    return fresh;
  }
}
