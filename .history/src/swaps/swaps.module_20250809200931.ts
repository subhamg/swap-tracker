import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Swap } from './swap.entity';
import { SwapsService } from './swaps.service';
import { SwapsController } from './swaps.controller';
import { SwapsGateway } from './swaps.gateway';

@Module({
  imports: [TypeOrmModule.forFeature([Swap])],
  providers: [SwapsService, SwapsGateway],
  controllers: [SwapsController],
  exports: [SwapsService, SwapsGateway],
})
export class SwapsModule {}


