import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Swap } from './swap.entity';

@Injectable()
export class SwapsService {
  constructor(
    @InjectRepository(Swap)
    private readonly swapRepository: Repository<Swap>,
  ) {}

  async createSwap(swap: Omit<Swap, 'id' | 'createdAt'>): Promise<Swap> {
    const entity = this.swapRepository.create(swap as Swap);
    return this.swapRepository.save(entity);
  }

  async getLatest(limit = 10): Promise<Swap[]> {
    return this.swapRepository.find({
      order: { timestamp: 'DESC' },
      take: limit,
    });
  }

  async existsByTxHash(txHash: string): Promise<boolean> {
    const count = await this.swapRepository.count({ where: { txHash } });
    return count > 0;
  }
}


