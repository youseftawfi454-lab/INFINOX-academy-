import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema';
import { FxboIntegrationModule } from '../fxbo-integration/fxbo-integration.module';
import {
  IsolatedKycStorageAdapter,
  KYC_STORAGE_ADAPTER,
} from './adapters/kyc-storage.adapter';
import { KycController } from './kyc.controller';
import { KycService } from './kyc.service';

@Module({
  imports: [FxboIntegrationModule],
  controllers: [KycController],
  providers: [
    {
      provide: KYC_STORAGE_ADAPTER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) =>
        new IsolatedKycStorageAdapter(
          config.get('KYC_STORAGE_MODE', { infer: true }),
          config.get('KYC_PRIVATE_PREFIX', { infer: true }),
        ),
    },
    KycService,
  ],
  exports: [KycService],
})
export class KycModule {}
