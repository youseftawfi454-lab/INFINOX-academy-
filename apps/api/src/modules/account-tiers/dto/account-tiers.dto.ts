import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateTierEntitlementsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nameAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nameEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  descriptionAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  descriptionEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  fxboAutoSyncEnabled?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 90 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  gracePeriodDays?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 10 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  maxCourseLevelOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowExclusiveCourses?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowAllBooks?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  allowedBookCategories?: string[];

  @ApiPropertyOptional({ nullable: true, description: 'null means unlimited within session capacity' })
  @IsOptional()
  @IsInt()
  @Min(0)
  monthlyLiveSessionsLimit?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowPrivateVipSessions?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  quizMaxAttempts?: number | null;

  @ApiPropertyOptional({ minimum: 0, maximum: 168 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(168)
  quizCooldownHours?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 10 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  maxConcurrentVideoDevices?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 20 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20)
  maxRegisteredDevices?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  certificateEligible?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  exclusiveCertificatesEligible?: boolean;

  @ApiProperty({ description: 'Mandatory audit reason for tier rule modification' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}
