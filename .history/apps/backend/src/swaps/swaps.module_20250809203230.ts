import { Module } from '@nestjs/common';
import { SwapsService } from './swaps.service';
import { SwapsController } from './swaps.controller';
import { SwapsGateway } from './swaps.gateway';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SwapEntity } from './swap.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SwapEntity])],
  controllers: [SwapsController],
  providers: [SwapsService, SwapsGateway],
  exports: [SwapsService],
})
export class SwapsModule {}

