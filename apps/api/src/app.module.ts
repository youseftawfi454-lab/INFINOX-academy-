import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AuditLogModule } from './common/audit/audit-log.module';
import { CryptoModule } from './common/crypto/crypto.service';
import { Rfc7807ExceptionFilter } from './common/filters/rfc7807-exception.filter';
import { AuditInterceptor } from './common/interceptors/audit.interceptor';
import { RequestIdInterceptor } from './common/interceptors/request-id.interceptor';
import { PinoLoggerService } from './common/logger/pino-logger.service';
import { PrismaModule } from './common/prisma/prisma.module';
import { RedisModule } from './common/redis/redis.module';
import { RedisThrottlerGuard } from './common/throttler/redis-throttler.guard';
import { validateEnv } from './config/env.schema';
import { AccountTiersModule } from './modules/account-tiers/account-tiers.module';
import { AdminAnalyticsModule } from './modules/admin-analytics/admin-analytics.module';
import { AuthModule } from './modules/auth/auth.module';
import { AccountTierGuard } from './modules/auth/guards/account-tier.guard';
import { CsrfProtectionGuard } from './modules/auth/guards/csrf-protection.guard';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';
import { MfaEnforcedGuard } from './modules/auth/guards/mfa-enforced.guard';
import { PermissionsGuard } from './modules/auth/guards/permissions.guard';
import { PortalGuard } from './modules/auth/guards/portal.guard';
import { ResourceOwnershipGuard } from './modules/auth/guards/resource-ownership.guard';
import { RolesGuard } from './modules/auth/guards/roles.guard';
import { BackupsModule } from './modules/backups/backups.module';
import { StorageModule } from './modules/books/adapters/storage.adapter';
import { BooksModule } from './modules/books/books.module';
import { CertificatesModule } from './modules/certificates/certificates.module';
import { ClientsModule } from './modules/clients/clients.module';
import { CmsModule } from './modules/cms/cms.module';
import { CoursesModule } from './modules/courses/courses.module';
import { EngagementModule } from './modules/engagement/engagement.module';
import { FxboIntegrationModule } from './modules/fxbo-integration/fxbo-integration.module';
import { HealthModule } from './modules/health/health.module';
import { InstructorsModule } from './modules/instructors/instructors.module';
import { KycModule } from './modules/kyc/kyc.module';
import { LiveSessionsModule } from './modules/live-sessions/live-sessions.module';
import { QuizzesModule } from './modules/quizzes/quizzes.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { RolesAndPermissionsModule } from './modules/roles/roles.module';
import { SupportModule } from './modules/support/support.module';
import { TradingToolsModule } from './modules/trading-tools/trading-tools.module';
import { UsersModule } from './modules/users/users.module';
import { NoRawVideoResponseInterceptor } from './modules/video-protection/interceptors/no-raw-video.interceptor';
import { VideoProtectionModule } from './modules/video-protection/video-protection.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    PrismaModule,
    RedisModule,
    CryptoModule,
    AuditLogModule,
    StorageModule,
    HealthModule,
    AuthModule,
    UsersModule,
    RolesAndPermissionsModule,
    AccountTiersModule,
    InstructorsModule,
    ClientsModule,
    VideoProtectionModule,
    CoursesModule,
    BooksModule,
    CertificatesModule,
    QuizzesModule,
    LiveSessionsModule,
    CmsModule,
    AdminAnalyticsModule,
    FxboIntegrationModule,
    KycModule,
    ReviewsModule,
    BackupsModule,
    SupportModule,
    EngagementModule,
    TradingToolsModule,
  ],
  providers: [
    PinoLoggerService,
    // Global execution order: RequestId -> Audit -> NoRawVideo Guard -> Exception Filter
    { provide: APP_INTERCEPTOR, useClass: RequestIdInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_INTERCEPTOR, useClass: NoRawVideoResponseInterceptor },
    { provide: APP_FILTER, useClass: Rfc7807ExceptionFilter },
    // Global security guard pipeline: RateLimit -> CSRF -> JWT -> Portal Isolation -> MFA Enforcement -> RBAC -> Permissions -> Tier -> Anti-IDOR
    { provide: APP_GUARD, useClass: RedisThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfProtectionGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PortalGuard },
    { provide: APP_GUARD, useClass: MfaEnforcedGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: AccountTierGuard },
    { provide: APP_GUARD, useClass: ResourceOwnershipGuard },
  ],
})
export class AppModule {}
