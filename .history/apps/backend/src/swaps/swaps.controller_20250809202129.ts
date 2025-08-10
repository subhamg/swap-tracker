import { Controller, Get, Query } from '@nestjs/common';
import { SwapsService } from './swaps.service';

@Controller('swaps')
export class SwapsController {
  constructor(private readonly swaps: SwapsService) {}

  @Get('latest')
  async latest(@Query('limit') limit?: string) {
    const l = limit ? Math.min(100, Math.max(1, parseInt(limit, 10))) : 10;
    return this.swaps.latest(l);
  }
}

