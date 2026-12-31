import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AccountTierCode,
  FxboAccountStatus,
  FxboAccountType,
  TradingAccountSubtype,
} from '@prisma/client';
import { IsDateString, IsEnum, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export const CLIENT_FXBO_TYPE_FILTER_VALUES = [
  'NONE',
  'DEMO',
  'LIVE',
  'VIP',
  'STP',
  'ECN',
  'PAMM',
  'SWAP_FREE',
] as const;

export type ClientFxboTypeFilterValue = (typeof CLIENT_FXBO_TYPE_FILTER_VALUES)[number];

export class ListClientsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AccountTierCode })
  @IsOptional()
  @IsEnum(AccountTierCode)
  accountTierCode?: AccountTierCode;

  @ApiPropertyOptional({ enum: FxboAccountStatus })
  @IsOptional()
  @IsEnum(FxboAccountStatus)
  fxboStatus?: FxboAccountStatus;

  @ApiPropertyOptional({ enum: CLIENT_FXBO_TYPE_FILTER_VALUES })
  @IsOptional()
  @IsIn(CLIENT_FXBO_TYPE_FILTER_VALUES)
  fxboType?: ClientFxboTypeFilterValue | FxboAccountType | TradingAccountSubtype;
}

export class OverrideClientTierDto {
  @ApiProperty({ enum: AccountTierCode })
  @IsEnum(AccountTierCode)
  tierCode!: AccountTierCode;

  @ApiPropertyOptional({ description: 'Optional ISO expiry timestamp for temporary override' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiProperty({ description: 'Mandatory audit reason' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}
