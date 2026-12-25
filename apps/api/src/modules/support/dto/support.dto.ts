import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PortalType, TicketPriority, TicketStatus } from '@prisma/client';
import {
  IsBoolean,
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

export const ALLOWED_SUPPORT_ATTACHMENT_MIMES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export class SupportAttachmentInputDto {
  @ApiProperty({ example: 'error-screenshot.png' })
  @IsString()
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message: 'Filename may only contain ASCII letters, digits, dots, underscores, and hyphens.',
  })
  @MaxLength(120)
  filename!: string;

  @ApiProperty({ enum: ALLOWED_SUPPORT_ATTACHMENT_MIMES })
  @IsIn([...ALLOWED_SUPPORT_ATTACHMENT_MIMES])
  mimeType!: (typeof ALLOWED_SUPPORT_ATTACHMENT_MIMES)[number];

  @ApiProperty({ description: 'Base64-encoded file payload (max 5 MiB decoded)' })
  @IsString()
  @MinLength(8)
  @MaxLength(7_500_000)
  base64!: string;
}

export class CreateSupportTicketDto {
  @ApiProperty({ example: 'ACCOUNT_VERIFICATION' })
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  category!: string;

  @ApiPropertyOptional({ enum: TicketPriority, default: TicketPriority.MEDIUM })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @ApiProperty({ minLength: 5, maxLength: 200 })
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  subject!: string;

  @ApiProperty({ minLength: 10, maxLength: 4000 })
  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  message!: string;

  @ApiPropertyOptional({ type: SupportAttachmentInputDto })
  @IsOptional()
  attachment?: SupportAttachmentInputDto;
}

export class ReplySupportTicketDto {
  @ApiProperty({ minLength: 2, maxLength: 4000 })
  @IsString()
  @MinLength(2)
  @MaxLength(4000)
  body!: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Internal staff note (strictly restricted to ADMINISTRATION portal)',
  })
  @IsOptional()
  @IsBoolean()
  isInternalNote?: boolean;

  @ApiPropertyOptional({ type: SupportAttachmentInputDto })
  @IsOptional()
  attachment?: SupportAttachmentInputDto;
}

export class AdminUpdateTicketDto {
  @ApiPropertyOptional({ enum: TicketStatus })
  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;

  @ApiPropertyOptional({ enum: TicketPriority })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  assignedAgentId?: string | null;
}

export class ListSupportTicketsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: TicketStatus })
  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;

  @ApiPropertyOptional({ enum: TicketPriority })
  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @ApiPropertyOptional({ enum: PortalType })
  @IsOptional()
  @IsEnum(PortalType)
  portalType?: PortalType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string;
}
