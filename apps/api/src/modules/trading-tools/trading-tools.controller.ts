import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import {
  AllowedPortals,
  CurrentUser,
  Public,
  Roles,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  CalculateMarginDto,
  CalculatePipValueDto,
  CalculateSpreadCostDto,
  ListTradingCalculationsQueryDto,
  MarketInsightsQueryDto,
} from './dto/trading-tools.dto';
import { TradingToolsService } from './trading-tools.service';

@ApiTags('Trading Calculators & Market Insights')
@Controller('trading-tools')
export class TradingToolsController {
  constructor(private readonly tradingToolsService: TradingToolsService) {}

  @Public()
  @Get('insights')
  @ApiOperation({ summary: 'Educational market sessions, economic calendar, and watchlist highlights' })
  getMarketInsights(@Query() query: MarketInsightsQueryDto) {
    return this.tradingToolsService.getMarketInsights(query);
  }

  @Post('pip-value')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @Roles('STUDENT')
  @ApiOperation({ summary: 'Calculate pip value (persists log ONLY when save=true)' })
  calculatePipValue(
    @Body() dto: CalculatePipValueDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tradingToolsService.calculatePipValue(dto, user);
  }

  @Post('margin')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @Roles('STUDENT')
  @ApiOperation({ summary: 'Calculate required margin (persists log ONLY when save=true)' })
  calculateMargin(
    @Body() dto: CalculateMarginDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tradingToolsService.calculateMargin(dto, user);
  }

  @Post('spread-cost')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @Roles('STUDENT')
  @ApiOperation({ summary: 'Calculate spread and execution cost (persists log ONLY when save=true)' })
  calculateSpreadCost(
    @Body() dto: CalculateSpreadCostDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tradingToolsService.calculateSpreadCost(dto, user);
  }

  @Get('saved')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @Roles('STUDENT')
  @ApiOperation({ summary: 'List own saved trading calculator snapshots' })
  listSaved(
    @Query() query: ListTradingCalculationsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tradingToolsService.listSavedCalculations(query, user);
  }

  @Delete('saved/:id')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @Roles('STUDENT')
  @ApiOperation({ summary: 'Delete own saved trading calculator snapshot' })
  deleteSaved(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.tradingToolsService.deleteSavedCalculation(id, user);
  }
}
