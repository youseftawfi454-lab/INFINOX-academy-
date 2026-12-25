import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TradingAccountSubtype, WebhookStatus } from '@prisma/client';
import {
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

export class OpenTradingAccountDto {
  @ApiProperty({ enum: ['DEMO', 'LIVE'] })
  @IsIn(['DEMO', 'LIVE'])
  accountType!: 'DEMO' | 'LIVE';

  @ApiPropertyOptional({ enum: TradingAccountSubtype, default: TradingAccountSubtype.DEMO })
  @IsOptional()
  @IsEnum(TradingAccountSubtype)
  tradingAccountType?: TradingAccountSubtype;

  @ApiPropertyOptional({ enum: ['MT4', 'MT5', 'WEB'] })
  @IsOptional()
  @IsIn(['MT4', 'MT5', 'WEB'])
  preferredPlatform?: 'MT4' | 'MT5' | 'WEB';

  @ApiPropertyOptional({ enum: ['ar', 'en'] })
  @IsOptional()
  @IsIn(['ar', 'en'])
  locale?: 'ar' | 'en';

  @ApiPropertyOptional({ maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-zA-Z0-9_-]+$/, { message: 'ibPartnerRef must be alphanumeric with dashes/underscores only.' })
  ibPartnerRef?: string;
}

export class UpgradeTradingAccountDto {
  @ApiProperty({ enum: TradingAccountSubtype })
  @IsEnum(TradingAccountSubtype)
  targetTradingAccountType!: TradingAccountSubtype;

  @ApiPropertyOptional({ enum: ['MT4', 'MT5', 'WEB'] })
  @IsOptional()
  @IsIn(['MT4', 'MT5', 'WEB'])
  preferredPlatform?: 'MT4' | 'MT5' | 'WEB';

  @ApiPropertyOptional({ enum: ['ar', 'en'] })
  @IsOptional()
  @IsIn(['ar', 'en'])
  locale?: 'ar' | 'en';
}

export class InitiateSsoDto {
  @ApiPropertyOptional({ enum: ['ar', 'en'] })
  @IsOptional()
  @IsIn(['ar', 'en'])
  locale?: 'ar' | 'en';

  @ApiPropertyOptional({ description: 'Relative academy path after SSO completion', example: '/dashboard' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^\/(?!\/)[a-zA-Z0-9/_-]*$/, {
    message: 'returnTo must be a safe relative path starting with a single slash.',
  })
  returnTo?: string;
}

export class VerifySsoCallbackDto {
  @ApiProperty({ minLength: 4, maxLength: 512 })
  @IsString()
  @MinLength(4)
  @MaxLength(512)
  code!: string;

  @ApiProperty({ minLength: 16, maxLength: 128 })
  @IsString()
  @MinLength(16)
  @MaxLength(128)
  state!: string;

  @ApiProperty({ minLength: 16, maxLength: 128 })
  @IsString()
  @MinLength(16)
  @MaxLength(128)
  nonce!: string;
}

export class ListWebhookEventsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: WebhookStatus })
  @IsOptional()
  @IsEnum(WebhookStatus)
  status?: WebhookStatus;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  eventType?: string;
}

export class SimulateFxboWebhookDto {
  @ApiProperty({
    enum: [
      'client.registered',
      'client.verified',
      'account.demo_opened',
      'account.live_activated',
      'account.vip_upgraded',
      'account.status_changed',
      'client.profile_updated',
      'kyc.status_updated',
    ],
  })
  @IsIn([
    'client.registered',
    'client.verified',
    'account.demo_opened',
    'account.live_activated',
    'account.vip_upgraded',
    'account.status_changed',
    'client.profile_updated',
    'kyc.status_updated',
  ])
  eventType!:
    | 'client.registered'
    | 'client.verified'
    | 'account.demo_opened'
    | 'account.live_activated'
    | 'account.vip_upgraded'
    | 'account.status_changed'
    | 'client.profile_updated'
    | 'kyc.status_updated';

  @ApiProperty({ example: 'FXBO-MOCK-DEMO-1001' })
  @IsString()
  @MinLength(3)
  @MaxLength(128)
  fxboClientId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academyUserId?: string;
}
