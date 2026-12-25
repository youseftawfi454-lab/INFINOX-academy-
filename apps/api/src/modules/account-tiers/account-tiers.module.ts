import { Module } from '@nestjs/common';
import { AccountTiersController } from './account-tiers.controller';
import { AccountTiersService } from './account-tiers.service';

@Module({
  controllers: [AccountTiersController],
  providers: [AccountTiersService],
  exports: [AccountTiersService],
})
export class AccountTiersModule {}
