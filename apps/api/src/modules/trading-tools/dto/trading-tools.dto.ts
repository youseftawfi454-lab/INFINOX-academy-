import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TradingToolType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

const SYMBOL_REGEX = /^[A-Z0-9]{4,14}$/;

export class CalculatePipValueDto {
  @ApiProperty({ example: 'EURUSD' })
  @IsString()
  @Matches(SYMBOL_REGEX, { message: 'symbol must be uppercase alphanumeric (e.g. EURUSD, XAUUSD)' })
  symbol!: string;

  @ApiProperty({ example: 1.0, minimum: 0.01, maximum: 1000 })
  @IsNumber()
  @Min(0.01)
  @Max(1000)
  lotSize!: number;

  @ApiPropertyOptional({ default: 'USD', enum: ['USD', 'EUR', 'GBP', 'AED', 'SAR'] })
  @IsOptional()
  @IsIn(['USD', 'EUR', 'GBP', 'AED', 'SAR'])
  accountCurrency?: 'USD' | 'EUR' | 'GBP' | 'AED' | 'SAR';

  @ApiPropertyOptional({
    description: 'Current pair price or quote-to-account conversion rate if non-USD quote',
    example: 1.085,
  })
  @IsOptional()
  @IsNumber()
  @Min(0.0001)
  @Max(1_000_000)
  conversionRate?: number;

  @ApiPropertyOptional({ description: 'Explicit contract size override (default derived by asset class)' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1_000_000)
  contractSize?: number;

  @ApiPropertyOptional({
    default: false,
    description: 'Strict opt-in: persists calculation log ONLY when explicitly true',
  })
  @IsOptional()
  @IsBoolean()
  save?: boolean;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class CalculateMarginDto {
  @ApiProperty({ example: 'EURUSD' })
  @IsString()
  @Matches(SYMBOL_REGEX, { message: 'symbol must be uppercase alphanumeric (e.g. EURUSD, XAUUSD)' })
  symbol!: string;

  @ApiProperty({ example: 1.0, minimum: 0.01, maximum: 1000 })
  @IsNumber()
  @Min(0.01)
  @Max(1000)
  lotSize!: number;

  @ApiProperty({ example: 100, minimum: 1, maximum: 2000 })
  @IsInt()
  @Min(1)
  @Max(2000)
  leverage!: number;

  @ApiProperty({ example: 1.085, minimum: 0.0001, maximum: 1_000_000 })
  @IsNumber()
  @Min(0.0001)
  @Max(1_000_000)
  entryPrice!: number;

  @ApiPropertyOptional({ default: 'USD', enum: ['USD', 'EUR', 'GBP', 'AED', 'SAR'] })
  @IsOptional()
  @IsIn(['USD', 'EUR', 'GBP', 'AED', 'SAR'])
  accountCurrency?: 'USD' | 'EUR' | 'GBP' | 'AED' | 'SAR';

  @ApiPropertyOptional({ description: 'Base currency conversion rate to account currency' })
  @IsOptional()
  @IsNumber()
  @Min(0.0001)
  @Max(1_000_000)
  baseToAccountRate?: number;

  @ApiPropertyOptional({ description: 'Explicit contract size override' })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1_000_000)
  contractSize?: number;

  @ApiPropertyOptional({
    default: false,
    description: 'Strict opt-in: persists calculation log ONLY when explicitly true',
  })
  @IsOptional()
  @IsBoolean()
  save?: boolean;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class CalculateSpreadCostDto {
  @ApiProperty({ example: 'EURUSD' })
  @IsString()
  @Matches(SYMBOL_REGEX, { message: 'symbol must be uppercase alphanumeric (e.g. EURUSD, XAUUSD)' })
  symbol!: string;

  @ApiProperty({ example: 1.0, minimum: 0.01, maximum: 1000 })
  @IsNumber()
  @Min(0.01)
  @Max(1000)
  lotSize!: number;

  @ApiProperty({ example: 1.4, minimum: 0, maximum: 500 })
  @IsNumber()
  @Min(0)
  @Max(500)
  spreadPips!: number;

  @ApiPropertyOptional({ example: 7.0, minimum: 0, maximum: 500, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(500)
  commissionPerLotUsd?: number;

  @ApiPropertyOptional({ default: 'USD', enum: ['USD', 'EUR', 'GBP', 'AED', 'SAR'] })
  @IsOptional()
  @IsIn(['USD', 'EUR', 'GBP', 'AED', 'SAR'])
  accountCurrency?: 'USD' | 'EUR' | 'GBP' | 'AED' | 'SAR';

  @ApiPropertyOptional({ description: 'Quote-to-account conversion rate if non-USD quote' })
  @IsOptional()
  @IsNumber()
  @Min(0.0001)
  @Max(1_000_000)
  conversionRate?: number;

  @ApiPropertyOptional({
    default: false,
    description: 'Strict opt-in: persists calculation log ONLY when explicitly true',
  })
  @IsOptional()
  @IsBoolean()
  save?: boolean;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class ListTradingCalculationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: TradingToolType })
  @IsOptional()
  @IsEnum(TradingToolType)
  toolType?: TradingToolType;
}

export class MarketInsightsQueryDto {
  @ApiPropertyOptional({ enum: ['ar', 'en'], default: 'ar' })
  @IsOptional()
  @IsIn(['ar', 'en'])
  locale?: 'ar' | 'en';
}
