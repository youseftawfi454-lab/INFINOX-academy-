import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AccountTierGuard } from './guards/account-tier.guard';
import { CsrfProtectionGuard } from './guards/csrf-protection.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { MfaEnforcedGuard } from './guards/mfa-enforced.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { PortalGuard } from './guards/portal.guard';
import { ResourceOwnershipGuard } from './guards/resource-ownership.guard';
import { RolesGuard } from './guards/roles.guard';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AuthService,
    CsrfProtectionGuard,
    JwtAuthGuard,
    PortalGuard,
    RolesGuard,
    PermissionsGuard,
    AccountTierGuard,
    MfaEnforcedGuard,
    ResourceOwnershipGuard,
  ],
  exports: [
    AuthService,
    JwtModule,
    CsrfProtectionGuard,
    JwtAuthGuard,
    PortalGuard,
    RolesGuard,
    PermissionsGuard,
    AccountTierGuard,
    MfaEnforcedGuard,
    ResourceOwnershipGuard,
  ],
})
export class AuthModule {}
