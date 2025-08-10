import { Controller, Get, Query } from '@nestjs/common';
import { SwapsService } from './swaps.service';
import { mintForSymbol } from './token-map';

@Controller('swaps')
export class SwapsController {
  constructor(private readonly swaps: SwapsService) {}

  @Get('latest')
  async latest(
    @Query('limit') limit?: string,
    @Query('min_usd') minUsd?: string,
  ) {
    const l = limit ? Math.min(100, Math.max(1, parseInt(limit, 10))) : 10;
    const m = minUsd ? Number(minUsd) : 0;
    if (m > 0) return this.swaps.latestFiltered(l, m);
    return this.swaps.latest(l);
  }

  @Get('status')
  async status() {
    return this.swaps.status();
  }
}
