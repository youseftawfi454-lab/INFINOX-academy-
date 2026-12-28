import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountTierCode, PublishStatus } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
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

export class ListBooksQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string;

  @ApiPropertyOptional({ enum: AccountTierCode })
  @IsOptional()
  @IsEnum(AccountTierCode)
  requiredTier?: AccountTierCode;
}

export class CreateBookDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(140)
  slug!: string;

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

  @ApiProperty()
  @IsString()
  @MinLength(5)
  descriptionAr!: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  descriptionEn!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(140)
  authorName!: string;

  @ApiProperty({ example: 'introductory' })
  @IsString()
  @MaxLength(64)
  category!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  levelId?: string;

  @ApiProperty({ example: 'fx-handbook.pdf' })
  @IsString()
  @Matches(/\.pdf$/i, { message: 'Only .pdf files are permitted.' })
  originalFileName!: string;

  @ApiProperty({ example: 'application/pdf' })
  @IsString()
  @Matches(/^application\/pdf$/i, { message: 'MIME type must be application/pdf.' })
  mimeType!: string;

  @ApiProperty({ description: 'Base64-encoded PDF content for strict magic-bytes (%PDF-) verification' })
  @IsString()
  @MinLength(12)
  contentBase64!: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 2000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2000)
  pageCount?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  watermarkEnabled?: boolean;

  @ApiPropertyOptional({ enum: AccountTierCode, default: AccountTierCode.ACADEMY_FREE })
  @IsOptional()
  @IsEnum(AccountTierCode)
  requiredTier?: AccountTierCode;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPreview?: boolean;

  @ApiPropertyOptional({ enum: PublishStatus, default: PublishStatus.DRAFT })
  @IsOptional()
  @IsEnum(PublishStatus)
  publishStatus?: PublishStatus;
}

export class UpdateBookDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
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
  @IsString()
  @MaxLength(140)
  authorName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  levelId?: string | null;

  @ApiPropertyOptional({ minimum: 1, maximum: 2000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2000)
  pageCount?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  watermarkEnabled?: boolean;

  @ApiPropertyOptional({ enum: AccountTierCode })
  @IsOptional()
  @IsEnum(AccountTierCode)
  requiredTier?: AccountTierCode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPreview?: boolean;

  @ApiPropertyOptional({ enum: PublishStatus })
  @IsOptional()
  @IsEnum(PublishStatus)
  publishStatus?: PublishStatus;

  @ApiPropertyOptional({ example: 'fx-handbook.pdf' })
  @IsOptional()
  @IsString()
  @Matches(/\.pdf$/i, { message: 'Only .pdf files are permitted.' })
  originalFileName?: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  @Matches(/^application\/pdf$/i, { message: 'MIME type must be application/pdf.' })
  mimeType?: string;

  @ApiPropertyOptional({ description: 'Optional replacement base64-encoded PDF content' })
  @IsOptional()
  @IsString()
  @MinLength(12)
  contentBase64?: string;
}
