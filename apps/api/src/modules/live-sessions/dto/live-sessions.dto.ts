import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountTierCode, LiveProviderType, LiveSessionStatus } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateLiveSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  instructorId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleAr!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  descriptionAr!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  descriptionEn!: string;

  @ApiProperty()
  @IsDateString()
  startAt!: string;

  @ApiProperty()
  @IsDateString()
  endAt!: string;

  @ApiPropertyOptional({ default: 'UTC' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @ApiProperty({ minimum: 1, maximum: 5000 })
  @IsInt()
  @Min(1)
  @Max(5000)
  capacity!: number;

  @ApiPropertyOptional({ enum: LiveProviderType, default: LiveProviderType.INTERNAL_SANDBOX })
  @IsOptional()
  @IsEnum(LiveProviderType)
  providerType?: LiveProviderType;

  @ApiPropertyOptional({ enum: AccountTierCode, default: AccountTierCode.ACADEMY_FREE })
  @IsOptional()
  @IsEnum(AccountTierCode)
  requiredTier?: AccountTierCode;
}

export class LinkSessionRecordingDto {
  @ApiProperty({ description: 'Encrypted VideoAsset UUID — raw MP4 URLs strictly forbidden' })
  @IsUUID()
  recordingVideoAssetId!: string;
}

export class RecordAttendanceDto {
  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiProperty({ minimum: 0, maximum: 600, required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600)
  attendanceMinutes?: number;

  @ApiPropertyOptional({ description: 'Simple boolean flag mapped to attendance status' })
  @IsOptional()
  attended?: boolean;
}

export class UpdateLiveStatusDto {
  @ApiProperty({ enum: LiveSessionStatus })
  @IsEnum(LiveSessionStatus)
  status!: LiveSessionStatus;
}

export class UpdateLiveSessionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(5)
  descriptionAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(5)
  descriptionEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endAt?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 5000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5000)
  capacity?: number;

  @ApiPropertyOptional({ enum: AccountTierCode })
  @IsOptional()
  @IsEnum(AccountTierCode)
  requiredTier?: AccountTierCode;

  @ApiPropertyOptional({ enum: LiveSessionStatus })
  @IsOptional()
  @IsEnum(LiveSessionStatus)
  status?: LiveSessionStatus;
}
