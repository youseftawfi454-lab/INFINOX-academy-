import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,128}$/;

export class RegisterDto {
  @ApiProperty({ example: 'trader@example.com' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ minLength: 10, maxLength: 128 })
  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, {
    message:
      'Password must be 10-128 chars and include uppercase, lowercase, number, and special character.',
  })
  password!: string;

  @ApiProperty({ example: 'أحمد العتيبي' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  fullName!: string;

  @ApiPropertyOptional({ enum: ['ar', 'en'], default: 'ar' })
  @IsOptional()
  @IsIn(['ar', 'en'])
  preferredLocale?: 'ar' | 'en';

  @ApiPropertyOptional({ enum: ['web', 'mobile'], default: 'web' })
  @IsOptional()
  @IsIn(['web', 'mobile'])
  clientMode?: 'web' | 'mobile';

  @ApiPropertyOptional({ enum: ['FULL_NAME', 'FIRST_NAME_INITIAL'], default: 'FULL_NAME' })
  @IsOptional()
  @IsIn(['FULL_NAME', 'FIRST_NAME_INITIAL'])
  certificateDisplayMode?: 'FULL_NAME' | 'FIRST_NAME_INITIAL';
}

export class LoginDto {
  @ApiProperty({ example: 'trader@example.com' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({ example: 'Chrome on Windows' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceLabel?: string;

  @ApiPropertyOptional({ enum: ['web', 'mobile'], default: 'web' })
  @IsOptional()
  @IsIn(['web', 'mobile'])
  clientMode?: 'web' | 'mobile';
}

export class RefreshTokenDto {
  @ApiPropertyOptional({ description: 'Required for mobile JSON clients when cookie is not used' })
  @IsOptional()
  @IsString()
  @MinLength(20)
  @MaxLength(512)
  refreshToken?: string;

  @ApiPropertyOptional({ enum: ['web', 'mobile'] })
  @IsOptional()
  @IsIn(['web', 'mobile'])
  clientMode?: 'web' | 'mobile';
}

export class TokenOnlyDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  @MaxLength(512)
  token!: string;
}

export class EmailOnlyDto {
  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  @MaxLength(512)
  token!: string;

  @ApiProperty()
  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, {
    message:
      'Password must be 10-128 chars and include uppercase, lowercase, number, and special character.',
  })
  newPassword!: string;
}

export class TotpCodeDto {
  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'TOTP code must be exactly 6 digits.' })
  code!: string;
}

export class StepUpTotpDto {
  @ApiProperty({ example: '123456', description: 'Live 6-digit TOTP code for privileged operations' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Step-up TOTP code must be exactly 6 digits.' })
  totpCode!: string;
}

export class VerifyMfaLoginDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  @MaxLength(1024)
  mfaChallengeToken!: string;

  @ApiProperty({ description: '6-digit TOTP code or recovery code' })
  @IsString()
  @Length(6, 20)
  code!: string;

  @ApiPropertyOptional({ example: 'iPhone 15 Pro' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceLabel?: string;

  @ApiPropertyOptional({ enum: ['web', 'mobile'] })
  @IsOptional()
  @IsIn(['web', 'mobile'])
  clientMode?: 'web' | 'mobile';
}

export class DisableMfaDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'TOTP code must be exactly 6 digits.' })
  code!: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty({ minLength: 10, maxLength: 128 })
  @IsString()
  @Matches(STRONG_PASSWORD_REGEX, {
    message:
      'Password must be 10-128 chars and include uppercase, lowercase, number, and special character.',
  })
  newPassword!: string;
}

