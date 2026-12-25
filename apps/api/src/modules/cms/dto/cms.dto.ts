import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PublishStatus } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpsertCmsSectionDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleAr!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleEn!: string;

  @ApiProperty({ type: Object })
  @IsObject()
  payloadJson!: Record<string, unknown>;

  @ApiPropertyOptional({ enum: PublishStatus, default: PublishStatus.PUBLISHED })
  @IsOptional()
  @IsEnum(PublishStatus)
  publishStatus?: PublishStatus;
}

export class UpsertRegulatoryLicenseDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  sortOrder!: number;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  jurisdictionAr!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  jurisdictionEn!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(200)
  entityName!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(200)
  regulatorLabelAr!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(200)
  regulatorLabelEn!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(96)
  licenseNumber!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  registeredAddress?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isPrimaryFour?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
