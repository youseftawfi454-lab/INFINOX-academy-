import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import type { Request, Response } from 'express';
import { AppException } from '../../common/exceptions/app.exception';
import { RateLimit } from '../../common/throttler/redis-throttler.guard';
import type { AppEnv } from '../../config/env.schema';
import { AuthService, type IssuedSession, type RequestMeta } from './auth.service';
import {
  getPortalConfig,
  LEGACY_REFRESH_TOKEN_COOKIE_NAME,
  parsePortalIdentifier,
} from './constants/portal.constants';
import { CurrentUser, Public, SkipMfaCheck } from './decorators/auth.decorators';
import {
  ChangePasswordDto,
  DisableMfaDto,
  EmailOnlyDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResetPasswordDto,
  TokenOnlyDto,
  TotpCodeDto,
  VerifyMfaLoginDto,
} from './dto/auth.dto';
import type { AuthenticatedUser } from './interfaces/auth-user.interface';

@ApiTags('Auth & 2FA')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService<AppEnv, true>,
  ) {}

  private resolveClientMode(req: Request, dtoMode?: 'web' | 'mobile'): 'web' | 'mobile' {
    if (dtoMode === 'mobile') return 'mobile';
    const header = String(req.headers['x-client-platform'] ?? '').toLowerCase();
    return header === 'mobile' || header === 'flutter' ? 'mobile' : 'web';
  }

  private buildMeta(req: Request & { requestId?: string }, dtoMode?: 'web' | 'mobile'): RequestMeta {
    return {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId,
      clientMode: this.resolveClientMode(req, dtoMode),
    };
  }

  private parsePortalParamOrThrow(rawPortal: string): PortalType {
    const portal = parsePortalIdentifier(rawPortal);
    if (!portal) {
      throw new AppException({
        code: 'PORTAL_PARAM_INVALID',
        title: 'Invalid Portal',
        detail: 'Portal must be one of administration, instructors, or clients.',
        status: HttpStatus.BAD_REQUEST,
      });
    }
    return portal;
  }

  private resolveOptionalHeaderPortal(req: Request): PortalType | undefined {
    const headerRaw = req.headers['x-portal-type'];
    if (typeof headerRaw !== 'string' || headerRaw.trim().length === 0) {
      return undefined;
    }
    const parsed = parsePortalIdentifier(headerRaw);
    if (!parsed) {
      throw new AppException({
        code: 'PORTAL_HEADER_INVALID',
        title: 'Invalid Portal Header',
        detail: 'X-Portal-Type must be ADMINISTRATION, INSTRUCTORS, or CLIENTS.',
        status: HttpStatus.BAD_REQUEST,
      });
    }
    return parsed;
  }

  /**
   * Issues strictly isolated per-portal HTTP-only cookies:
   * - Access cookies (`infx_admin_at`, `infx_instructor_at`, `infx_client_at`) use `Path=/`
   *   so Next.js Middleware can inspect session presence cleanly per portal.
   * - Refresh cookies (`infx_admin_rt`, `infx_instructor_rt`, `infx_client_rt`) are scoped
   *   exclusively to `/api/v1/auth/portals/{portal}/refresh`.
   */
  private applyPortalCookies(res: Response, session: IssuedSession): void {
    const isProd = process.env.NODE_ENV === 'production';
    const domain = this.config.get('COOKIE_DOMAIN', { infer: true }) || undefined;
    const portalCfg = getPortalConfig(session.portalType);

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
  }

  private clearPortalCookies(res: Response, portal: PortalType): void {
    const isProd = process.env.NODE_ENV === 'production';
    const domain = this.config.get('COOKIE_DOMAIN', { infer: true }) || undefined;
    const portalCfg = getPortalConfig(portal);
    const cookieOpts = {
      httpOnly: true,
      secure: isProd,
      sameSite: (isProd ? 'strict' : 'lax') as 'strict' | 'lax',
      ...(domain ? { domain } : {}),
    };
    res.clearCookie(portalCfg.accessCookieName, { path: '/', ...cookieOpts });
    res.clearCookie(portalCfg.refreshCookieName, {
      path: portalCfg.refreshCookiePath,
      ...cookieOpts,
    });
  }

  private formatSessionResponse(res: Response, session: IssuedSession, clientMode: 'web' | 'mobile') {
    if (clientMode === 'web') {
      this.applyPortalCookies(res, session);
      return {
        clientMode: 'web',
        portalType: session.portalType,
        user: session.user,
        recommendMfa: session.recommendMfa,
        requireMfa: session.requireMfa,
        mfaSetupRequired: session.mfaSetupRequired,
      };
    }

    return {
      clientMode: 'mobile',
      portalType: session.portalType,
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      refreshExpiresAt: session.refreshExpiresAt.toISOString(),
      user: session.user,
      recommendMfa: session.recommendMfa,
      requireMfa: session.requireMfa,
      mfaSetupRequired: session.mfaSetupRequired,
    };
  }

  // ==========================================================================
  // PORTAL-ISOLATED ENDPOINTS (/api/v1/auth/portals/:portal/*)
  // ==========================================================================

  @Public()
  @Post('portals/:portal/register')
  @RateLimit({ limit: 6, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({
    summary: 'Register a new client account (strictly CLIENTS portal only; disabled for INSTRUCTORS & ADMINISTRATION)',
  })
  async registerForPortal(
    @Param('portal') rawPortal: string,
    @Body() dto: RegisterDto,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const portal = this.parsePortalParamOrThrow(rawPortal);
    const meta = this.buildMeta(req, dto.clientMode);
    const result = await this.authService.register(dto, meta, portal);
    return {
      ...this.formatSessionResponse(res, result.session, meta.clientMode),
      verificationRequired: result.verificationRequired,
      ...(result.devEmailVerificationToken
        ? { devEmailVerificationToken: result.devEmailVerificationToken }
        : {}),
    };
  }

  @Public()
  @Post('portals/:portal/login')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 8, windowSeconds: 60, scope: 'ip_and_email' })
  @ApiOperation({ summary: 'Portal-isolated email + Argon2id login issuing portal-specific cookies & JWT audience' })
  async loginForPortal(
    @Param('portal') rawPortal: string,
    @Body() dto: LoginDto,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const portal = this.parsePortalParamOrThrow(rawPortal);
    const meta = this.buildMeta(req, dto.clientMode);
    const result = await this.authService.login(dto, meta, portal);
    if (result.mfaRequired) {
      return {
        mfaRequired: true,
        portalType: result.portalType,
        mfaChallengeToken: result.mfaChallengeToken,
      };
    }
    return {
      mfaRequired: false,
      ...this.formatSessionResponse(res, result.session, meta.clientMode),
    };
  }

  @Public()
  @Post('portals/:portal/refresh')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 20, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Rotate portal-scoped refresh token (infx_*_rt) with reuse detection' })
  async refreshForPortal(
    @Param('portal') rawPortal: string,
    @Body() dto: RefreshTokenDto,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const portal = this.parsePortalParamOrThrow(rawPortal);
    const portalCfg = getPortalConfig(portal);
    const meta = this.buildMeta(req, dto.clientMode);
    const token =
      dto.refreshToken ?? (req.cookies?.[portalCfg.refreshCookieName] as string | undefined) ?? '';
    const session = await this.authService.refresh(token, meta, portal);
    return this.formatSessionResponse(res, session, meta.clientMode);
  }

  @SkipMfaCheck()
  @Post('portals/:portal/logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke active session family in this portal only and clear portal cookies' })
  async logoutForPortal(
    @Param('portal') rawPortal: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const portal = this.parsePortalParamOrThrow(rawPortal);
    await this.authService.logout(user);
    this.clearPortalCookies(res, portal);
    return { loggedOut: true, portalType: portal };
  }

  @SkipMfaCheck()
  @Post('portals/:portal/logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all sessions for the authenticated user within this portal' })
  async logoutAllForPortal(
    @Param('portal') rawPortal: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const portal = this.parsePortalParamOrThrow(rawPortal);
    await this.authService.logoutAll(user, this.buildMeta(req), true);
    this.clearPortalCookies(res, portal);
    return { loggedOutAll: true, portalType: portal };
  }

  @SkipMfaCheck()
  @Get('portals/:portal/me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated portal user profile, permissions, tier, and KYC status' })
  async meForPortal(@Param('portal') rawPortal: string, @CurrentUser() user: AuthenticatedUser) {
    const portal = this.parsePortalParamOrThrow(rawPortal);
    return this.authService.getMe(user.userId, portal);
  }

  @SkipMfaCheck()
  @Post('portals/:portal/2fa/setup')
  @ApiBearerAuth()
  @RateLimit({ limit: 6, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Generate encrypted TOTP secret and QR code within the authenticated portal' })
  setupMfaForPortal(@Param('portal') rawPortal: string, @CurrentUser() user: AuthenticatedUser) {
    this.parsePortalParamOrThrow(rawPortal);
    return this.authService.setupMfa(user);
  }

  @SkipMfaCheck()
  @Post('portals/:portal/2fa/enable')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @RateLimit({ limit: 6, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Verify TOTP code, activate 2FA, and upgrade portal session token' })
  async enableMfaForPortal(
    @Param('portal') rawPortal: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TotpCodeDto,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    this.parsePortalParamOrThrow(rawPortal);
    const meta = this.buildMeta(req);
    const result = await this.authService.enableMfa(user, dto.code, meta);
    return {
      enabled: result.enabled,
      recoveryCodes: result.recoveryCodes,
      ...this.formatSessionResponse(res, result.session, meta.clientMode),
    };
  }

  @Public()
  @Post('portals/:portal/2fa/verify')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 6, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Complete portal-scoped MFA challenge with TOTP or single-use recovery code' })
  async verifyMfaForPortal(
    @Param('portal') rawPortal: string,
    @Body() dto: VerifyMfaLoginDto,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const portal = this.parsePortalParamOrThrow(rawPortal);
    const meta = this.buildMeta(req, dto.clientMode);
    const session = await this.authService.verifyMfaLogin(dto, meta, portal);
    return this.formatSessionResponse(res, session, meta.clientMode);
  }

  @Post('portals/:portal/2fa/disable')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @RateLimit({ limit: 5, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Disable optional 2FA in the authenticated portal (blocked for mandatory admin roles)' })
  disableMfaForPortal(
    @Param('portal') rawPortal: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DisableMfaDto,
    @Req() req: Request & { requestId?: string },
  ) {
    this.parsePortalParamOrThrow(rawPortal);
    return this.authService.disableMfa(user, dto, this.buildMeta(req));
  }

  // ==========================================================================
  // STANDARD / LEGACY AUTH ENDPOINTS (Defaulting/honoring X-Portal-Type)
  // ==========================================================================

  @Public()
  @Post('register')
  @RateLimit({ limit: 6, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Register a new student account in the Clients portal' })
  @ApiHeader({ name: 'X-Client-Platform', required: false, description: 'Set to mobile/flutter for JSON tokens' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const requestedPortal = this.resolveOptionalHeaderPortal(req) ?? PortalType.CLIENTS;
    const meta = this.buildMeta(req, dto.clientMode);
    const result = await this.authService.register(dto, meta, requestedPortal);
    return {
      ...this.formatSessionResponse(res, result.session, meta.clientMode),
      verificationRequired: result.verificationRequired,
      ...(result.devEmailVerificationToken
        ? { devEmailVerificationToken: result.devEmailVerificationToken }
        : {}),
    };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 8, windowSeconds: 60, scope: 'ip_and_email' })
  @ApiOperation({ summary: 'Authenticate using email + Argon2id password (honors X-Portal-Type if supplied)' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const requestedPortal = this.resolveOptionalHeaderPortal(req);
    const meta = this.buildMeta(req, dto.clientMode);
    const result = await this.authService.login(dto, meta, requestedPortal);
    if (result.mfaRequired) {
      return {
        mfaRequired: true,
        portalType: result.portalType,
        mfaChallengeToken: result.mfaChallengeToken,
      };
    }
    return {
      mfaRequired: false,
      ...this.formatSessionResponse(res, result.session, meta.clientMode),
    };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 20, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Rotate refresh token for mobile/API callers or legacy clients' })
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const expectedPortal = this.resolveOptionalHeaderPortal(req);
    const meta = this.buildMeta(req, dto.clientMode);
    const portalCookieName = expectedPortal
      ? getPortalConfig(expectedPortal).refreshCookieName
      : getPortalConfig(PortalType.CLIENTS).refreshCookieName;
    const token =
      dto.refreshToken ??
      (req.cookies?.[portalCookieName] as string | undefined) ??
      (req.cookies?.[LEGACY_REFRESH_TOKEN_COOKIE_NAME] as string | undefined) ??
      '';
    const session = await this.authService.refresh(token, meta, expectedPortal);
    return this.formatSessionResponse(res, session, meta.clientMode);
  }

  @SkipMfaCheck()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke current portal session family and clear portal cookies' })
  async logout(@CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(user);
    this.clearPortalCookies(res, user.portalType);
    return { loggedOut: true, portalType: user.portalType };
  }

  @SkipMfaCheck()
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all active sessions across all devices and portals' })
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logoutAll(user, this.buildMeta(req), false);
    this.clearPortalCookies(res, PortalType.ADMINISTRATION);
    this.clearPortalCookies(res, PortalType.INSTRUCTORS);
    this.clearPortalCookies(res, PortalType.CLIENTS);
    return { loggedOutAll: true };
  }

  @SkipMfaCheck()
  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user profile, portal, role, tier, and MFA status' })
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.userId, user.portalType);
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 10, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Verify email address using single-use token' })
  verifyEmail(@Body() dto: TokenOnlyDto) {
    return this.authService.verifyEmail(dto.token);
  }

  @Public()
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 5, windowSeconds: 900, scope: 'ip' })
  @ApiOperation({ summary: 'Resend email verification token (neutral response)' })
  resendVerification(@Body() dto: EmailOnlyDto) {
    return this.authService.resendVerification(dto.email);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 5, windowSeconds: 900, scope: 'ip' })
  @ApiOperation({ summary: 'Request password reset link (neutral anti-enumeration response)' })
  forgotPassword(@Body() dto: EmailOnlyDto, @Req() req: Request & { requestId?: string }) {
    return this.authService.forgotPassword(dto.email, this.buildMeta(req));
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 5, windowSeconds: 900, scope: 'ip' })
  @ApiOperation({ summary: 'Reset password using single-use token and revoke all sessions' })
  resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request & { requestId?: string }) {
    return this.authService.resetPassword(dto, this.buildMeta(req));
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @RateLimit({ limit: 5, windowSeconds: 60, scope: 'user' })
  @ApiOperation({
    summary: 'Change authenticated user password and revoke all other active sessions',
  })
  changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.authService.changePassword(user, dto, this.buildMeta(req));
  }

  @SkipMfaCheck()
  @Post('2fa/setup')
  @ApiBearerAuth()
  @RateLimit({ limit: 6, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Generate encrypted TOTP secret and QR code for 2FA setup' })
  setupMfa(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.setupMfa(user);
  }

  @SkipMfaCheck()
  @Post('2fa/enable')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @RateLimit({ limit: 6, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Verify TOTP code, activate 2FA, and upgrade session token' })
  async enableMfa(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TotpCodeDto,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const meta = this.buildMeta(req);
    const result = await this.authService.enableMfa(user, dto.code, meta);
    return {
      enabled: result.enabled,
      recoveryCodes: result.recoveryCodes,
      ...this.formatSessionResponse(res, result.session, meta.clientMode),
    };
  }

  @Public()
  @Post('2fa/verify')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 6, windowSeconds: 60, scope: 'ip' })
  @ApiOperation({ summary: 'Complete login challenge with TOTP or single-use recovery code' })
  async verifyMfaLogin(
    @Body() dto: VerifyMfaLoginDto,
    @Req() req: Request & { requestId?: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const expectedPortal = this.resolveOptionalHeaderPortal(req);
    const meta = this.buildMeta(req, dto.clientMode);
    const session = await this.authService.verifyMfaLogin(dto, meta, expectedPortal);
    return this.formatSessionResponse(res, session, meta.clientMode);
  }

  @Post('2fa/disable')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @RateLimit({ limit: 5, windowSeconds: 60, scope: 'user' })
  @ApiOperation({ summary: 'Disable optional 2FA (blocked for mandatory admin roles)' })
  disableMfa(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DisableMfaDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.authService.disableMfa(user, dto, this.buildMeta(req));
  }
}
