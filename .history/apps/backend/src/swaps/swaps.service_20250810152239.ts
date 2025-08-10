import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Connection, Logs, PublicKey, VersionedTransactionResponse, Message } from '@solana/web3.js';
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

/**
 * Tracks swaps in near real time by subscribing to DEX program logs and
 * fetching the corresponding transactions. Parsing relies on pre/post token
 * balances for the signer rather than protocol SDKs to satisfy the
 * "no high-level abstractions" constraint. A small, paced queue protects
 * against RPC 429s.
 */
@Injectable()
export class SwapsService implements OnModuleInit {
  private readonly logger = new Logger(SwapsService.name);
  private connection!: Connection;

  // Program IDs we care about
  // Orca Whirlpool (AMM v2)
  private static readonly ORCA_WHIRLPOOL_PROGRAM_ID = new PublicKey(
    'whirLbMiicVdhaK8ptDWA7CYCDL9fWhFTytetYVdCy6',
  );
  // Raydium AMM v4
  private static readonly RAYDIUM_AMM_V4_PROGRAM_ID = new PublicKey(
    '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8',
  );
  private static readonly SWAP_LOG_REGEX = /swap|trade|amm|whirlpool|raydium|orca/i;

  constructor(
    @InjectRepository(SwapEntity)
    private readonly swapsRepo: Repository<SwapEntity>,
    private readonly gateway: SwapsGateway,
  ) {}

  async onModuleInit(): Promise<void> {
    this.initConnection();
    this.subscribeDexLogs([
      SwapsService.ORCA_WHIRLPOOL_PROGRAM_ID,
      SwapsService.RAYDIUM_AMM_V4_PROGRAM_ID,
    ]);
  }

  /**
   * Establish a Connection with optional WS endpoint for log subscriptions.
   * Callers may point `SOLANA_WS_URL` to a provider that supports logs.
   */
  private initConnection(): void {
    const httpUrl = process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com';
    const wsUrl = process.env.SOLANA_WS_URL; // if provider supports WS logs
    this.logger.log(`HTTP ${httpUrl}`);
    if (wsUrl) this.logger.log(`WS   ${wsUrl}`);
    this.connection = new Connection(httpUrl, {
      commitment: 'confirmed',
      wsEndpoint: wsUrl,
    });
  }

  /**
   * Subscribe to program logs for the DEXes we care about and enqueue
   * candidate signatures. A fast text prefilter reduces unnecessary RPC calls.
   */
  private subscribeDexLogs(programIds: PublicKey[]): void {
    for (const programId of programIds) {
      this.connection.onLogs(programId, (log: Logs) => {
        const text = Array.isArray(log.logs) ? log.logs.join(' ') : '';
        if (!SwapsService.SWAP_LOG_REGEX.test(text)) return;
        this.enqueueSignature(log.signature);
      });
    }
  }

  // Minimal paced work queue to avoid 429s while keeping latency reasonable.
  private queue: string[] = [];
  private processing = 0;
  private maxConcurrency = parseInt(process.env.SOL_TX_CONCURRENCY ?? '1', 10);
  private enqueued = new Set<string>();
  private minDelayMs = parseInt(process.env.SOL_TX_MIN_DELAY_MS ?? '250', 10);
  private nextAvailableAt = 0;
  private latestSlot: number = 0;

  private enqueueSignature(sig: string) {
    if (this.enqueued.has(sig)) return;
    this.enqueued.add(sig);
    this.queue.push(sig);
    this.drainQueue();
  }

  /**
   * Pull work from the queue up to `maxConcurrency` and process in parallel.
   * Each unit applies a minimum inter-call delay to further smooth RPC load.
   */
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

  /**
   * Fetch, parse and persist a signature with retry/backoff on 429s.
   */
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
        if (tx.slot && tx.slot > this.latestSlot) this.latestSlot = tx.slot;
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

  // Lightweight parser: infer swaps from pre/post token balances.
  private async tryParseSwap(tx: VersionedTransactionResponse): Promise<ParsedSwap | null> {
    const meta = tx.meta;
    if (!meta) return null;
    const pre = meta.preTokenBalances ?? [];
    const post = meta.postTokenBalances ?? [];
    if (pre.length === 0 || post.length === 0) return null;

    const userAddress = this.pickUserAddress(tx.transaction.message, meta);
    if (!userAddress) return null;

    const { mintToPre, mintToPost } = this.buildMintAggregates(pre, post, userAddress);
    const deltas = this.computeMintDeltas(mintToPre, mintToPost);
    if (deltas.length < 2) return null;

    const negatives = deltas.filter((d) => d.delta < 0n).sort((a, b) => Number(a.delta - b.delta));
    const positives = deltas.filter((d) => d.delta > 0n).sort((a, b) => Number(b.delta - a.delta));
    if (negatives.length === 0 || positives.length === 0) return null;

    const from = negatives[0];
    const to = positives[0];

    const findUi = (mint: string) => {
      const match = post.find((b) => b.owner === userAddress && b.mint === mint) || pre.find((b) => b.owner === userAddress && b.mint === mint);
      return match?.uiTokenAmount?.uiAmountString;
    };
    const fromUi = findUi(from.mint);
    const toUi = findUi(to.mint);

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

  /**
   * Heuristically pick the user address: prefer a signer that also owns token
   * accounts changing balance; otherwise default to the first signer.
   */
  private pickUserAddress(
    message: VersionedTransactionResponse['transaction']['message'],
    meta: VersionedTransactionResponse['meta'] | null | undefined,
  ): string | null {
    if (!meta) return null;
    const owners = new Set<string>();
    for (const b of meta.preTokenBalances ?? []) if (b.owner) owners.add(b.owner);
    for (const b of meta.postTokenBalances ?? []) if (b.owner) owners.add(b.owner);

    // Collect signer addresses for both legacy and v0 messages
    const header = (message as { header?: { numRequiredSignatures?: number } }).header;
    const numSigners = header?.numRequiredSignatures ?? 0;
    const signers: string[] = [];
    // Versioned message path
    if ('getAccountKeys' in (message as object) && meta.loadedAddresses) {
      type LoadedAddrs = NonNullable<VersionedTransactionResponse['meta']>['loadedAddresses'];
      const loadedAddrs: LoadedAddrs = meta.loadedAddresses;
      const keys = (message as unknown as {
        getAccountKeys: (opts: { accountKeysFromLookups: LoadedAddrs }) => {
          get: (i: number) => PublicKey;
        };
      }).getAccountKeys({ accountKeysFromLookups: loadedAddrs });
      for (let i = 0; i < numSigners; i++) signers.push(keys.get(i).toBase58());
    }
    // Legacy message path
    if (signers.length === 0 && 'accountKeys' in (message as object)) {
      const keys = (message as unknown as { accountKeys: PublicKey[] }).accountKeys;
      for (let i = 0; i < Math.min(numSigners, keys.length); i++) signers.push(keys[i].toBase58());
    }

    const match = signers.find((s) => owners.has(s));
    return match ?? (signers.length > 0 ? signers[0] : null);
  }

  /**
   * Build per-mint aggregated amounts for the owner's token accounts before
   * and after the transaction.
   */
  private buildMintAggregates(
    pre: NonNullable<VersionedTransactionResponse['meta']>['preTokenBalances'],
    post: NonNullable<VersionedTransactionResponse['meta']>['postTokenBalances'],
    owner: string,
  ) {
    const mintToPre = new Map<string, bigint>();
    const mintToPost = new Map<string, bigint>();
    for (const b of pre ?? []) {
      if (b.owner === owner && b.uiTokenAmount) {
        const amt = BigInt(b.uiTokenAmount.amount);
        mintToPre.set(b.mint, (mintToPre.get(b.mint) ?? 0n) + amt);
      }
    }
    for (const b of post ?? []) {
      if (b.owner === owner && b.uiTokenAmount) {
        const amt = BigInt(b.uiTokenAmount.amount);
        mintToPost.set(b.mint, (mintToPost.get(b.mint) ?? 0n) + amt);
      }
    }
    return { mintToPre, mintToPost };
  }

  /**
   * Compute net deltas per mint. Negative indicates outflow (sold), positive
   * indicates inflow (bought).
   */
  private computeMintDeltas(mintToPre: Map<string, bigint>, mintToPost: Map<string, bigint>) {
    const deltas: Array<{ mint: string; delta: bigint }> = [];
    const mints = new Set<string>([...mintToPre.keys(), ...mintToPost.keys()]);
    for (const mint of mints) {
      const delta = (mintToPost.get(mint) ?? 0n) - (mintToPre.get(mint) ?? 0n);
      if (delta !== 0n) deltas.push({ mint, delta });
    }
    return deltas;
  }

  async latest(limit = 10) {
    return this.swapsRepo.find({ order: { timestamp: 'DESC' }, take: limit });
  }

  async latestFiltered(limit = 10, minUsd = 0) {
    if (!minUsd || minUsd <= 0) return this.latest(limit);
    // Simple server-side filter: consider USDC on either side only
    const batch = await this.swapsRepo.find({ order: { timestamp: 'DESC' }, take: Math.max(limit * 3, 50) });
    const parseNum = (v?: string | null) => (v ? Number(v) : 0);
    const filtered = batch.filter((s) => {
      if (s.toToken === 'USDC') return parseNum((s as any).toAmountUi ?? s.toAmount) >= minUsd;
      if (s.fromToken === 'USDC') return parseNum((s as any).fromAmountUi ?? s.fromAmount) >= minUsd;
      return false;
    });
    return filtered.slice(0, limit);
  }

  status() {
    return {
      latestSlot: this.latestSlot,
      queueSize: this.queue.length,
      processing: this.processing,
    };
  }
}
