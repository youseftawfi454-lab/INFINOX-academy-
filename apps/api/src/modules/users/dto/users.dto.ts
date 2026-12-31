import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountTierCode, CertificateDisplayMode, ThemeMode, UserStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,128}$/;

export class UpdateProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  fullName?: string;

  @ApiPropertyOptional({ enum: ['ar', 'en'] })
  @IsOptional()
  @IsIn(['ar', 'en'])
  preferredLocale?: 'ar' | 'en';

  @ApiPropertyOptional({ enum: CertificateDisplayMode })
  @IsOptional()
  @IsEnum(CertificateDisplayMode)
  certificateDisplayMode?: CertificateDisplayMode;

  @ApiPropertyOptional({ enum: ThemeMode })
  @IsOptional()
  @IsEnum(ThemeMode)
  preferredTheme?: ThemeMode;
}

export class UpdateThemeDto {
  @ApiProperty({ enum: ThemeMode })
  @IsEnum(ThemeMode)
  preferredTheme!: ThemeMode;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty()
  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, {
    message:
      'Password must be 10-128 chars and include uppercase, lowercase, number, and special character.',
  })
  newPassword!: string;
}

export class AdminListUsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  roleCode?: string;

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional({ enum: AccountTierCode })
  @IsOptional()
  @IsEnum(AccountTierCode)
  accountTierCode?: AccountTierCode;

  @ApiPropertyOptional({ enum: ['active_7d', 'inactive_30d', 'never_logged_in'] })
  @IsOptional()
  @IsIn(['active_7d', 'inactive_30d', 'never_logged_in'])
  activity?: 'active_7d' | 'inactive_30d' | 'never_logged_in';
}

export class AdminUpdateUserStatusDto {
  @ApiProperty({ enum: UserStatus })
  @IsEnum(UserStatus)
  status!: UserStatus;

  @ApiProperty({ description: 'Mandatory audit reason for status change' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class AdminAssignRoleDto {
  @ApiProperty()
  @IsUUID()
  roleId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class ForceLogoutDto {
  @ApiProperty({ description: 'Mandatory audit reason for forcing logout' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class AdminUpdateUserProfileDto {
  @ApiPropertyOptional({ minLength: 2, maxLength: 160 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  fullName?: string;

  @ApiPropertyOptional({ maxLength: 32, nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsString()
  @MaxLength(32)
  @Matches(/^[0-9+*()\s-]{4,32}$/, {
    message: 'phoneMasked may contain only digits, spaces, +, -, (, ), and *.',
  })
  phoneMasked?: string | null;

  @ApiPropertyOptional({ enum: ['ar', 'en'] })
  @IsOptional()
  @IsIn(['ar', 'en'])
  preferredLocale?: 'ar' | 'en';

  @ApiPropertyOptional({ enum: CertificateDisplayMode })
  @IsOptional()
  @IsEnum(CertificateDisplayMode)
  certificateDisplayMode?: CertificateDisplayMode;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(2000)
  bioAr?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(2000)
  bioEn?: string;

  @ApiPropertyOptional({ maxLength: 160 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(160)
  specialtyAr?: string;

  @ApiPropertyOptional({ maxLength: 160 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(160)
  specialtyEn?: string;
}

export class AdminUpdateUserTierDto {
  @ApiProperty({ enum: AccountTierCode })
  @IsEnum(AccountTierCode)
  tierCode!: AccountTierCode;

  @ApiProperty({ description: 'Mandatory audit reason for tier change' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({ description: 'Optional ISO expiry for manual tier override', nullable: true })
  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;
}

