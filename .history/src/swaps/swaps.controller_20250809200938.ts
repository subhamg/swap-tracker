import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';
import { SwapsService } from './swaps.service';

@Controller('swaps')
export class SwapsController {
  constructor(private readonly swapsService: SwapsService) {}

  @Get('latest')
  async latest(@Query('limit', new ParseIntPipe({ optional: true })) limit?: number) {
    const swaps = await this.swapsService.getLatest(limit ?? 10);
    return swaps;
  }
}


