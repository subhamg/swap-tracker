import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'swap' })
export class SwapEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ type: 'bigint' })
  slot!: string; // store bigint as string

  @Column({ type: 'timestamptz' })
  timestamp!: Date;

  @Index()
  @Column({ type: 'text' })
  userAddress!: string;

  @Column({ type: 'text' })
  fromToken!: string;

  @Column({ type: 'text' })
  toToken!: string;

  @Column({ type: 'numeric' })
  fromAmount!: string; // numeric stored as string

  @Column({ type: 'numeric' })
  toAmount!: string; // numeric stored as string

  @Index({ unique: true })
  @Column({ type: 'text' })
  txHash!: string;
}

