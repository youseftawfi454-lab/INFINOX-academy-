import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  SecurityIncidentType,
  VideoAssetStatus,
  VideoEncryptionMode,
  VideoProvider,
  WatermarkScope,
} from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const FORBID_RAW_VIDEO_REGEX = /^(?!.*\.(mp4|mov|mkv|avi|wmv)(\?|$)).+$/i;

export class CreatePlaybackSessionDto {
  @ApiProperty({ description: 'Client-generated opaque device fingerprint identifier' })
  @IsString()
  @MinLength(12)
  @MaxLength(256)
  deviceFingerprint!: string;

  @ApiPropertyOptional({ enum: ['WEB', 'ANDROID', 'IOS'], default: 'WEB' })
  @IsOptional()
  @IsIn(['WEB', 'ANDROID', 'IOS'])
  platform?: 'WEB' | 'ANDROID' | 'IOS';
}

export class VideoHeartbeatDto {
  @ApiProperty({ description: 'Short-lived playback session token returned when opening the lesson' })
  @IsString()
  @MinLength(20)
  @MaxLength(512)
  sessionToken!: string;

  @ApiProperty()
  @IsString()
  @MinLength(12)
  @MaxLength(256)
  deviceFingerprint!: string;
}

export class RegisterVideoAssetDto {
  @ApiProperty({ enum: VideoProvider })
  @IsEnum(VideoProvider)
  provider!: VideoProvider;

  @ApiProperty({ description: 'Provider-internal asset identifier ONLY — never an MP4 URL' })
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  @Matches(FORBID_RAW_VIDEO_REGEX, {
    message: 'Raw video files or .mp4 URLs are strictly prohibited in providerVideoId.',
  })
  @Matches(/^(?!https?:\/\/)/i, {
    message: 'URLs are prohibited; supply only the provider asset identifier.',
  })
  providerVideoId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional({ enum: VideoEncryptionMode, default: VideoEncryptionMode.HLS_AES_128 })
  @IsOptional()
  @IsEnum(VideoEncryptionMode)
  encryptionMode?: VideoEncryptionMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  drmKeyReference?: string;

  @ApiPropertyOptional({ enum: VideoAssetStatus, default: VideoAssetStatus.ENCRYPTED })
  @IsOptional()
  @IsEnum(VideoAssetStatus)
  status?: VideoAssetStatus;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  durationSeconds?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  availableQualities?: string[];
}

export class UpsertWatermarkProfileDto {
  @ApiProperty({ enum: WatermarkScope })
  @IsEnum(WatermarkScope)
  scope!: WatermarkScope;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  lessonId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: '{{fullName}} | {{academyId8}} | {{maskedEmail}} | {{serverTimestamp}}' })
  @IsString()
  @MinLength(4)
  @MaxLength(255)
  templateText!: string;

  @ApiProperty({ minimum: 0.05, maximum: 1 })
  @IsNumber()
  @Min(0.05)
  @Max(1)
  opacity!: number;

  @ApiProperty({ minimum: 10, maximum: 48 })
  @IsInt()
  @Min(10)
  @Max(48)
  fontSize!: number;

  @ApiProperty({ minimum: 3, maximum: 120 })
  @IsInt()
  @Min(3)
  @Max(120)
  moveIntervalSeconds!: number;

  @ApiPropertyOptional({ minimum: -45, maximum: 45, default: -18 })
  @IsOptional()
  @IsInt()
  @Min(-45)
  @Max(45)
  rotationDegrees?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class ReportVideoIncidentDto {
  @ApiProperty({ enum: SecurityIncidentType })
  @IsEnum(SecurityIncidentType)
  incidentType!: SecurityIncidentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  accessSessionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  clientNote?: string;
}
