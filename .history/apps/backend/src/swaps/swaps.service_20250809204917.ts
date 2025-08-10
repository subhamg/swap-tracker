import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Connection, Logs, PublicKey, VersionedTransactionResponse } from '@solana/web3.js';
import { SwapsGateway } from './swaps.gateway';
import { symbolForMint } from './token-map';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SwapEntity } from './swap.entity';

type ParsedSwap = {
  slot: bigint;
  timestamp: Date;
  userAddress: string;
  fromToken: string;
  toToken: string;
  fromAmount: string; // base units
  toAmount: string; // base units
  fromAmountUi?: string; // human-readable
  toAmountUi?: string; // human-readable
  txHash: string;
};

@Injectable()
export class SwapsService implements OnModuleInit {
  private readonly logger = new Logger(SwapsService.name);
  private connection!: Connection;
  private logSubId?: number;

  constructor(
    @InjectRepository(SwapEntity)
    private readonly swapsRepo: Repository<SwapEntity>,
    private readonly gateway: SwapsGateway,
  ) {}

  async onModuleInit(): Promise<void> {
    const rpcUrl =
      process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com';
    this.connection = new Connection(rpcUrl, { commitment: 'confirmed' });

    // Subscribe to DEX program logs (Orca whirlpool + Raydium AMM v4)
    const programIds = [
      new PublicKey('whirLbMiicVdhaK8ptDWA7CYCDL9fWhFTytetYVdCy6'),
      new PublicKey('675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8'),
    ];
    for (const programId of programIds) {
      this.connection.onLogs(programId, async (log: Logs) => {
      try {
        const sig = log.signature;
        const tx = await this.connection.getTransaction(sig, {
          maxSupportedTransactionVersion: 0,
          commitment: 'confirmed',
        });
        if (!tx) return;
        const parsed = await this.tryParseSwap(tx);
        if (!parsed) return;

        // Persist if not exists
        await this.swapsRepo.upsert(
          {
            slot: parsed.slot.toString(),
            timestamp: parsed.timestamp,
            userAddress: parsed.userAddress,
            fromToken: symbolForMint(parsed.fromToken),
            toToken: symbolForMint(parsed.toToken),
            fromAmount: parsed.fromAmount,
            toAmount: parsed.toAmount,
            txHash: parsed.txHash,
          },
          { conflictPaths: ['txHash'] },
        );

        const created = await this.swapsRepo.findOne({
          where: { txHash: parsed.txHash },
        });
        if (created) this.gateway.broadcastSwap(created);
      } catch (e) {
        this.logger.debug(`skip tx ${log.signature}: ${(e as Error).message}`);
      }
      });
    }
  }

  // Very lightweight parser: infer swaps by looking at pre/post token balances
  private async tryParseSwap(
    tx: VersionedTransactionResponse,
  ): Promise<ParsedSwap | null> {
    const meta = tx.meta;
    if (!meta) return null;
    const pre = meta.preTokenBalances ?? [];
    const post = meta.postTokenBalances ?? [];
    if (pre.length === 0 || post.length === 0) return null;

    // Map owner -> tokenAccount mint deltas
    const ownerSet = new Set<string>();
    for (const b of pre) if (b.owner) ownerSet.add(b.owner);
    for (const b of post) if (b.owner) ownerSet.add(b.owner);

    // Choose a user: prioritize signer with token balance changes
    const msg = tx.transaction.message as any;
    const numSigners: number = msg.header?.numRequiredSignatures ?? 0;
    const accountKeys = msg.getAccountKeys({
      accountKeysFromLookups: meta.loadedAddresses,
    });
    const signer: string[] = Array.from({ length: numSigners }, (_, i) =>
      accountKeys.get(i).toBase58(),
    );
    let userAddress = signer.find((s: string) => ownerSet.has(s));
    if (!userAddress && signer.length > 0) userAddress = signer[0];
    if (!userAddress) return null;

    // Aggregate mint deltas for this user
    const mintToPre = new Map<string, bigint>();
    const mintToPost = new Map<string, bigint>();
    for (const b of pre)
      if (b.owner === userAddress && b.uiTokenAmount) {
        const amt = BigInt(b.uiTokenAmount.amount);
        mintToPre.set(b.mint, (mintToPre.get(b.mint) ?? 0n) + amt);
      }
    for (const b of post)
      if (b.owner === userAddress && b.uiTokenAmount) {
        const amt = BigInt(b.uiTokenAmount.amount);
        mintToPost.set(b.mint, (mintToPost.get(b.mint) ?? 0n) + amt);
      }

    // Compute deltas
    const deltas: Array<{ mint: string; delta: bigint }> = [];
    const mints = new Set([...mintToPre.keys(), ...mintToPost.keys()]);
    for (const m of mints) {
      const d = (mintToPost.get(m) ?? 0n) - (mintToPre.get(m) ?? 0n);
      if (d !== 0n) deltas.push({ mint: m, delta: d });
    }
    if (deltas.length < 2) return null;

    const negatives = deltas
      .filter((d) => d.delta < 0n)
      .sort((a, b) => Number(a.delta - b.delta));
    const positives = deltas
      .filter((d) => d.delta > 0n)
      .sort((a, b) => Number(b.delta - a.delta));
    if (negatives.length === 0 || positives.length === 0) return null;

    const from = negatives[0];
    const to = positives[0];

    // Try to pick UI amounts if present for these mints
    const findUi = (mint: string, owner: string) => {
      const entry = (post.find(b => b.owner === owner && b.mint === mint) || pre.find(b => b.owner === owner && b.mint === mint));
      return entry?.uiTokenAmount?.uiAmountString;
    };
    const fromUi = findUi(from.mint, userAddress);
    const toUi = findUi(to.mint, userAddress);

    const blockTime = tx.blockTime ? new Date(tx.blockTime * 1000) : new Date();
    const slot = BigInt(tx.slot);
    return {
      slot,
      timestamp: blockTime,
      userAddress,
      fromToken: from.mint,
      toToken: to.mint,
      fromAmount: (-from.delta).toString(),
      toAmount: to.delta.toString(),
      fromAmountUi: fromUi,
      toAmountUi: toUi,
      txHash: tx.transaction.signatures[0],
    };
  }

  async latest(limit = 10) {
    return this.swapsRepo.find({ order: { timestamp: 'DESC' }, take: limit });
  }
}
