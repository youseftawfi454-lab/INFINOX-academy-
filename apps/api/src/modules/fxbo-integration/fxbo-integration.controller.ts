import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import type { Request, Response } from 'express';
import { RateLimit } from '../../common/throttler/redis-throttler.guard';
import type { AppEnv } from '../../config/env.schema';
import { getPortalConfig } from '../auth/constants/portal.constants';
import { AllowedPortals, CurrentUser, Public, Roles } from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  InitiateSsoDto,
  ListWebhookEventsQueryDto,
  OpenTradingAccountDto,
  SimulateFxboWebhookDto,
  UpgradeTradingAccountDto,
  VerifySsoCallbackDto,
} from './dto/fxbo.dto';
import { FxboIntegrationService } from './fxbo-integration.service';

type RawBodyRequest = Request & { rawBody?: Buffer; requestId?: string };

@ApiTags('FXBO Integration (Clients Portal & Public SSO)')
@Controller('fxbo')
export class FxboIntegrationController {
  constructor(
    private readonly fxboService: FxboIntegrationService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  @Post('account-opening')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @RateLimit({ limit: 10, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Initiate Demo or Live trading account opening via FXBackOffice Client API adapter' })
  openTradingAccount(
    @Body() dto: OpenTradingAccountDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RawBodyRequest,
  ) {
    return this.fxboService.openTradingAccount(actor, dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @Post('account-upgrade')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @RateLimit({ limit: 8, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Request trading account subtype upgrade (DEMO/STP/ECN/PAMM/SWAP_FREE) via Client API' })
  requestAccountUpgrade(
    @Body() dto: UpgradeTradingAccountDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RawBodyRequest,
  ) {
    return this.fxboService.requestTradingAccountUpgrade(actor, dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @Get('me/widget-token')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @RateLimit({ limit: 20, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Get short-lived scoped Client API portal widget token' })
  getWidgetToken(@CurrentUser() actor: AuthenticatedUser) {
    return this.fxboService.getClientWidgetToken(actor);
  }

  @Public()
  @Post('sso/initiate')
  @RateLimit({ limit: 12, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Start FXBackOffice SSO login with CSRF state and Replay nonce' })
  initiateSso(@Body() dto: InitiateSsoDto, @Req() req: RawBodyRequest) {
    return this.fxboService.initiateSso(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });
  }

  @Public()
  @Post('sso/callback')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 12, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Verify FXBackOffice SSO callback (single-use state + nonce) and sync tier & KYC' })
  async completeSso(
    @Body() dto: VerifySsoCallbackDto,
    @Req() req: RawBodyRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.fxboService.completeSso(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
    });

    const clientHeader = String(req.headers['x-client-platform'] ?? '').toLowerCase();
    const isMobile = clientHeader === 'mobile' || clientHeader === 'flutter';
    const { session, ...rest } = result;

    if (isMobile) {
      return result;
    }

    const isProd = process.env.NODE_ENV === 'production';
    const domain = this.config.get('COOKIE_DOMAIN', { infer: true }) || undefined;
    const portalCfg = getPortalConfig(PortalType.CLIENTS);

    res.cookie(portalCfg.accessCookieName, session.accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'strict' : 'lax',
      path: '/',
      maxAge: 15 * 60 * 1000,
      ...(domain ? { domain } : {}),
    });

    res.cookie(portalCfg.refreshCookieName, session.refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'strict' : 'lax',
      path: portalCfg.refreshCookiePath,
      expires: session.refreshExpiresAt,
      ...(domain ? { domain } : {}),
    });

    return {
      ...rest,
      clientMode: 'web',
      portalType: PortalType.CLIENTS,
      user: session.user,
      recommendMfa: session.recommendMfa,
      requireMfa: session.requireMfa,
      mfaSetupRequired: session.mfaSetupRequired,
    };
  }

  @Get('me/status')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'Get authenticated client FXBO link status, trading account subtype, KYC, and cached tier' })
  getMyStatus(@CurrentUser() actor: AuthenticatedUser) {
    return this.fxboService.getMyStatus(actor);
  }
}

@ApiTags('FXBO Webhooks')
@Controller('webhooks/fxbo')
export class FxboWebhookController {
  constructor(private readonly fxboService: FxboIntegrationService) {}

  @Public()
  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @RateLimit({ limit: 120, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({
    summary: 'Receive cryptographically signed FXBackOffice webhooks (HMAC-SHA256 + ±5m replay + idempotency)',
  })
  receiveWebhook(
    @Req() req: RawBodyRequest,
    @Headers('x-fxbo-signature') signature?: string,
    @Headers('x-fxbo-timestamp') timestamp?: string,
    @Headers('x-fxbo-event-id') eventId?: string,
  ) {
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body ?? {});
    return this.fxboService.ingestWebhook(rawBody, {
      signature,
      timestamp,
      eventId,
    });
  }
}

@ApiTags('Admin — FXBO Dual Monitoring')
@ApiBearerAuth()
@AllowedPortals(PortalType.ADMINISTRATION)
@Roles('SUPER_ADMIN', 'ACADEMY_MANAGER')
@Controller('admin/fxbo')
export class FxboAdminController {
  constructor(private readonly fxboService: FxboIntegrationService) {}

  @Get('status')
  @ApiOperation({ summary: 'Inspect dual FXBO adapter statuses (REST API + Client API), circuit breakers & queues (no secrets)' })
  getStatus() {
    return this.fxboService.getAdminStatus();
  }

  @Get('webhooks')
  @ApiOperation({ summary: 'List sanitized FXBO webhook events for auditing and DLQ monitoring' })
  listWebhooks(@Query() query: ListWebhookEventsQueryDto) {
    return this.fxboService.listWebhookEvents(query);
  }

  @Post('webhooks/:id/retry')
  @ApiOperation({ summary: 'Manually re-queue a failed/DLQ verified webhook event' })
  retryWebhook(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.fxboService.retryWebhookEvent(id, actor);
  }

  @Post('clients/:userId/sync')
  @ApiOperation({ summary: 'Trigger immediate FXBO REST sync (tier, tradingAccountType, KYC) for a client' })
  syncClient(
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.fxboService.syncClientByUserId(userId, actor, 'admin_manual_sync');
  }

  @Post('sandbox/simulate-webhook')
  @ApiOperation({ summary: 'Emit a signed sandbox webhook event (non-production mock mode only)' })
  simulateWebhook(
    @Body() dto: SimulateFxboWebhookDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.fxboService.simulateSandboxWebhook(dto, actor);
  }
}
