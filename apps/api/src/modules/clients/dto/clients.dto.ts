import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountTierCode, FxboAccountStatus, FxboAccountType } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class ListClientsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AccountTierCode })
  @IsOptional()
  @IsEnum(AccountTierCode)
  accountTierCode?: AccountTierCode;

  @ApiPropertyOptional({ enum: FxboAccountStatus })
  @IsOptional()
  @IsEnum(FxboAccountStatus)
  fxboStatus?: FxboAccountStatus;

  @ApiPropertyOptional({ enum: FxboAccountType })
  @IsOptional()
  @IsEnum(FxboAccountType)
  fxboType?: FxboAccountType;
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
