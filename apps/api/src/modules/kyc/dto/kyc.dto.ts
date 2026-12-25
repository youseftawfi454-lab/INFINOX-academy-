import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { KycStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class AdminListKycQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: KycStatus })
  @IsOptional()
  @IsEnum(KycStatus)
  status?: KycStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  manualEditLocked?: boolean;
}

export class AdminReviewKycDto {
  @ApiProperty({ enum: KycStatus })
  @IsEnum(KycStatus)
  status!: KycStatus;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  sanitizedRejectReason?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requireVerifiedForAdvanced?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;

  @ApiProperty({ minLength: 5, maxLength: 400 })
  @IsString()
  @MinLength(5)
  @MaxLength(400)
  reason!: string;
}

export class AdminToggleKycLockDto {
  @ApiProperty()
  @IsBoolean()
  manualEditLocked!: boolean;

  @ApiProperty({ minLength: 5, maxLength: 400 })
  @IsString()
  @MinLength(5)
  @MaxLength(400)
  reason!: string;
}

export class AdminKycEligibilityDto {
  @ApiProperty()
  @IsBoolean()
  requireVerifiedForAdvanced!: boolean;

  @ApiProperty({ minLength: 5, maxLength: 400 })
  @IsString()
  @MinLength(5)
  @MaxLength(400)
  reason!: string;
}
