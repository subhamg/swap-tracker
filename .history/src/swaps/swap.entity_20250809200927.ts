import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

@Entity({ name: 'swaps' })
@Unique('UQ_swaps_tx_hash', ['txHash'])
export class Swap {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'bigint' })
  @Index()
  slot!: string;

  @Column({ type: 'timestamptz' })
  timestamp!: Date;

  @Column({ type: 'text' })
  @Index()
  userAddress!: string;

  @Column({ type: 'text' })
  fromToken!: string;

  @Column({ type: 'text' })
  toToken!: string;

  @Column({ type: 'numeric', precision: 40, scale: 18 })
  fromAmount!: string;

  @Column({ type: 'numeric', precision: 40, scale: 18 })
  toAmount!: string;

  @Column({ type: 'text' })
  @Index()
  txHash!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}


