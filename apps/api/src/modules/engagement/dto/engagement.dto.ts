import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountTierCode, AnnouncementTarget, NotificationType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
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

export class CreateDirectNotificationDto {
  @ApiProperty()
  @IsUUID('4')
  userId!: string;

  @ApiProperty({ enum: ['NOTIFICATION', 'ACTION_REQUEST'] })
  @IsIn(['NOTIFICATION', 'ACTION_REQUEST'])
  kind!: 'NOTIFICATION' | 'ACTION_REQUEST';

  @ApiPropertyOptional({ enum: NotificationType, default: NotificationType.SYSTEM })
  @IsOptional()
  @IsEnum(NotificationType)
  type?: NotificationType;

  @ApiProperty({ minLength: 2, maxLength: 200 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleAr!: string;

  @ApiProperty({ minLength: 2, maxLength: 200 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleEn!: string;

  @ApiProperty({ minLength: 3, maxLength: 2000 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  bodyAr!: string;

  @ApiProperty({ minLength: 3, maxLength: 2000 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  bodyEn!: string;

  @ApiPropertyOptional({
    description: 'Relative internal portal path for action requests (e.g. /clients/settings)',
    nullable: true,
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsString()
  @MaxLength(255)
  @Matches(/^\/(?!\/)[a-zA-Z0-9/_-]{1,250}$/, {
    message: 'actionPath must be a safe relative internal path starting with a single /.',
  })
  actionPath?: string | null;
}

export class ListNotificationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['ALL', 'UNREAD', 'ACTION_REQUEST', 'NOTIFICATION'] })
  @IsOptional()
  @IsIn(['ALL', 'UNREAD', 'ACTION_REQUEST', 'NOTIFICATION'])
  filter?: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION';
}

export class PushSubscribeKeysDto {
  @ApiProperty({ maxLength: 256 })
  @IsString()
  @MinLength(40)
  @MaxLength(256)
  @Matches(/^[A-Za-z0-9_-]+={0,2}$/)
  p256dh!: string;

  @ApiProperty({ maxLength: 128 })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  @Matches(/^[A-Za-z0-9_-]+={0,2}$/)
  auth!: string;
}

export class PushSubscribeDto {
  @ApiProperty({ maxLength: 2048 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(12)
  @MaxLength(2048)
  endpoint!: string;

  @ApiProperty({ type: PushSubscribeKeysDto })
  keys!: PushSubscribeKeysDto;
}

export class PushUnsubscribeDto {
  @ApiProperty({ maxLength: 2048 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(12)
  @MaxLength(2048)
  endpoint!: string;
}

export class BroadcastAudienceDto {
  @ApiProperty({ enum: ['SINGLE', 'ALL_STUDENTS', 'BY_TIER', 'BY_COURSE', 'ALL_INSTRUCTORS'] })
  @IsIn(['SINGLE', 'ALL_STUDENTS', 'BY_TIER', 'BY_COURSE', 'ALL_INSTRUCTORS'])
  audience!: 'SINGLE' | 'ALL_STUDENTS' | 'BY_TIER' | 'BY_COURSE' | 'ALL_INSTRUCTORS';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  userId?: string;

  @ApiPropertyOptional({ enum: AccountTierCode })
  @IsOptional()
  @IsEnum(AccountTierCode)
  tierCode?: AccountTierCode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  courseId?: string;
}

export class BroadcastNotificationDto extends BroadcastAudienceDto {
  @ApiProperty({ enum: ['NOTIFICATION', 'ACTION_REQUEST'] })
  @IsIn(['NOTIFICATION', 'ACTION_REQUEST'])
  kind!: 'NOTIFICATION' | 'ACTION_REQUEST';

  @ApiPropertyOptional({ enum: NotificationType, default: NotificationType.ANNOUNCEMENT })
  @IsOptional()
  @IsEnum(NotificationType)
  type?: NotificationType;

  @ApiProperty({ minLength: 2, maxLength: 200 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleAr!: string;

  @ApiProperty({ minLength: 2, maxLength: 200 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleEn!: string;

  @ApiProperty({ minLength: 3, maxLength: 2000 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  bodyAr!: string;

  @ApiProperty({ minLength: 3, maxLength: 2000 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  bodyEn!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsString()
  @MaxLength(255)
  @Matches(/^\/(?!\/)[a-zA-Z0-9/_-]{1,250}$/, {
    message: 'actionPath must be a safe relative internal path starting with a single /.',
  })
  actionPath?: string | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  sendPush?: boolean;
}

export class ListBroadcastHistoryQueryDto extends PaginationQueryDto {}


