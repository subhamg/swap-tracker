import { Module } from '@nestjs/common';
import { SwapsService } from './swaps.service';
import { SwapsController } from './swaps.controller';
import { PrismaService } from '../utils/prisma.service';
import { SwapsGateway } from './swaps.gateway';

@Module({
  controllers: [SwapsController],
  providers: [SwapsService, PrismaService, SwapsGateway],
  exports: [SwapsService],
})
export class SwapsModule {}

