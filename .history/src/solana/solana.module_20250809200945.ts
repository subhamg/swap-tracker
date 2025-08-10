import { Module } from '@nestjs/common';
import { SolanaService } from './solana.service';
import { SwapsModule } from '../swaps/swaps.module';

@Module({
  imports: [SwapsModule],
  providers: [SolanaService],
})
export class SolanaModule {}


