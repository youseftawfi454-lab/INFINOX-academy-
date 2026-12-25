import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountTierCode, AnnouncementTarget } from '@prisma/client';
import {
  IsBoolean,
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
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class CreateAnnouncementDto {
  @ApiProperty({ minLength: 3, maxLength: 200 })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleAr!: string;

  @ApiProperty({ minLength: 3, maxLength: 200 })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleEn!: string;

  @ApiProperty({ minLength: 5, maxLength: 4000 })
  @IsString()
  @MinLength(5)
  @MaxLength(4000)
  bodyAr!: string;

  @ApiProperty({ minLength: 5, maxLength: 4000 })
  @IsString()
  @MinLength(5)
  @MaxLength(4000)
  bodyEn!: string;

  @ApiPropertyOptional({ enum: AnnouncementTarget, default: AnnouncementTarget.CLIENTS })
  @IsOptional()
  @IsEnum(AnnouncementTarget)
  targetPortal?: AnnouncementTarget;

  @ApiPropertyOptional({ enum: AccountTierCode, nullable: true })
  @IsOptional()
  @IsEnum(AccountTierCode)
  targetTierCode?: AccountTierCode | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  endsAt?: string | null;
}

export class UpdateAnnouncementDto {
  @ApiPropertyOptional({ minLength: 3, maxLength: 200 })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleAr?: string;

  @ApiPropertyOptional({ minLength: 3, maxLength: 200 })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleEn?: string;

  @ApiPropertyOptional({ minLength: 5, maxLength: 4000 })
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(4000)
  bodyAr?: string;

  @ApiPropertyOptional({ minLength: 5, maxLength: 4000 })
  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(4000)
  bodyEn?: string;

  @ApiPropertyOptional({ enum: AnnouncementTarget })
  @IsOptional()
  @IsEnum(AnnouncementTarget)
  targetPortal?: AnnouncementTarget;

  @ApiPropertyOptional({ enum: AccountTierCode, nullable: true })
  @IsOptional()
  @IsEnum(AccountTierCode)
  targetTierCode?: AccountTierCode | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startsAt?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  endsAt?: string | null;
}

export class ListAnnouncementsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AnnouncementTarget })
  @IsOptional()
  @IsEnum(AnnouncementTarget)
  targetPortal?: AnnouncementTarget;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateLoyaltySettingDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  contestsEnabled?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 500 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  pointsPerLesson?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 1000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  pointsPerQuizPass?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 5000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5000)
  pointsPerCourseComplete?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  activeContestTitleAr?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  activeContestTitleEn?: string | null;
}

export class AdminAdjustLoyaltyDto {
  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiProperty({ minimum: -50000, maximum: 50000 })
  @IsInt()
  @Min(-50000)
  @Max(50000)
  pointsDelta!: number;

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  badgeCode?: string;

  @ApiProperty({ minLength: 5, maxLength: 255 })
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  note!: string;
}

export class ListLoyaltyLedgerQueryDto extends PaginationQueryDto {}
