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
    const httpUrl = process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com';
    const wsUrl = process.env.SOLANA_WS_URL; // must be wss:// for Alchemy
    this.logger.log(`HTTP ${httpUrl}`);
    if (wsUrl) this.logger.log(`WS   ${wsUrl}`);
    this.connection = new Connection(httpUrl, {
      commitment: 'confirmed',
      wsEndpoint: wsUrl,
    });

    // Subscribe to DEX program logs (Orca whirlpool + Raydium AMM v4)
    const programIds = [
      new PublicKey('whirLbMiicVdhaK8ptDWA7CYCDL9fWhFTytetYVdCy6'), // Orca whirlpool
      new PublicKey('675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8'), // Raydium AMM v4
    ];
    for (const programId of programIds) {
      try {
        this.connection.onLogs(programId, async (log: Logs) => {
          const text = Array.isArray((log as any).logs)
            ? ((log as any).logs as string[]).join(' ').toLowerCase()
            : '';
          const looksLikeSwap = /swap|trade|amm|whirlpool|raydium|orca/.test(text);
          if (!looksLikeSwap) return; // prefilter to cut RPC calls
          this.enqueueSignature(log.signature);
        });
      } catch (e) {
        this.logger.warn(`WS logsSubscribe not supported for ${programId.toBase58()}; will use polling`);
      }
    }

    // Also start polling fallback for providers without logsSubscribe
    this.startPolling(programIds);
  }

  private queue: string[] = [];
  private processing = 0;
  private maxConcurrency = parseInt(process.env.SOL_TX_CONCURRENCY ?? '1', 10);
  private enqueued = new Set<string>();
  private minDelayMs = parseInt(process.env.SOL_TX_MIN_DELAY_MS ?? '1000', 10);
  private nextAvailableAt = 0;
  private pollIntervalMs = parseInt(process.env.SOL_POLL_INTERVAL_MS ?? '5000', 10);
  private seenSignatures = new Set<string>();
  private pollTimer?: NodeJS.Timeout;

  private startPolling(programIds: PublicKey[]) {
    if (this.pollTimer) return;
    this.pollTimer = setInterval(async () => {
      for (const programId of programIds) {
        try {
          const sigs = await this.connection.getSignaturesForAddress(programId, { limit: 25 }, 'confirmed');
          for (const s of sigs) {
            const sig = s.signature;
            if (this.seenSignatures.has(sig)) continue;
            this.seenSignatures.add(sig);
            this.enqueueSignature(sig);
          }
        } catch (e) {
          this.logger.debug(`poll error for ${programId.toBase58()}: ${(e as Error).message}`);
        }
      }
    }, this.pollIntervalMs);
  }

  private enqueueSignature(sig: string) {
    if (this.enqueued.has(sig)) return;
    this.enqueued.add(sig);
    this.queue.push(sig);
    this.drainQueue();
  }

  private drainQueue() {
    while (this.processing < this.maxConcurrency && this.queue.length) {
      const sig = this.queue.shift()!;
      this.processing++;
      this.handleSignature(sig)
        .catch((e) => this.logger.debug(`skip tx ${sig}: ${(e as Error).message}`))
        .finally(() => {
          this.enqueued.delete(sig);
          this.processing--;
          if (this.queue.length) setImmediate(() => this.drainQueue());
        });
    }
  }

  private async handleSignature(sig: string) {
    let attempt = 0;
    const maxAttempts = 5;
    while (attempt < maxAttempts) {
      try {
        // Global min-delay to avoid hammering RPC
        const now = Date.now();
        const wait = Math.max(0, this.nextAvailableAt - now);
        if (wait > 0) {
          await new Promise((r) => setTimeout(r, wait));
        }
        const tx = await this.connection.getTransaction(sig, {
          maxSupportedTransactionVersion: 0,
          commitment: 'finalized',
        });
        this.nextAvailableAt = Date.now() + this.minDelayMs;
        if (!tx) return;
        const parsed = await this.tryParseSwap(tx);
        if (!parsed) return;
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
        const created = await this.swapsRepo.findOne({ where: { txHash: parsed.txHash } });
        if (created) this.gateway.broadcastSwap(created);
        return;
      } catch (e) {
        const msg = (e as Error).message || '';
        if (msg.includes('429') || msg.includes('Too Many Requests')) {
          attempt++;
          const delay = Math.min(4000, 500 * Math.pow(2, attempt)) + Math.floor(Math.random() * 250);
          await new Promise((r) => setTimeout(r, delay));
          continue;
        }
        throw e;
      }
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
