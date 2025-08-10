import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Connection, PublicKey, ParsedInstruction, PartiallyDecodedInstruction } from '@solana/web3.js';
import { SwapsService } from '../swaps/swaps.service';
import { SwapsGateway } from '../swaps/swaps.gateway';
import { toSymbolOrMint } from '../shared/token-map';

// Well-known program IDs
const JUPITER_V6 = new PublicKey('JUP6LkbZbjS1nQa3q5bmkEviL6QpNSN3N9339sVz8w');
const ORCA_WHIRLPOOL = new PublicKey('whirLbMiicVdio4qvUfM5KAg6xLDrqxgZk7K8Q3vjUe');
const RAYDIUM_AMM = new PublicKey('675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8');

@Injectable()
export class SolanaService implements OnModuleInit, OnModuleDestroy {
  private connection!: Connection;
  private logSubIds: number[] = [];

  constructor(
    private readonly swapsService: SwapsService,
    private readonly swapsGateway: SwapsGateway,
  ) {}

  onModuleInit() {
    const rpcUrl = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
    this.connection = new Connection(rpcUrl, { commitment: 'confirmed' });
    this.subscribeLogs();
  }

  onModuleDestroy() {
    for (const id of this.logSubIds) {
      this.connection.removeOnLogsListener(id).catch(() => undefined);
    }
  }

  private subscribeLogs() {
    // Subscribe to logs for selected DEX program IDs
    const programIds = [JUPITER_V6, ORCA_WHIRLPOOL, RAYDIUM_AMM];
    for (const programId of programIds) {
      this.connection.onLogs(programId, async (logInfo) => {
        try {
          await this.handleLogs(programId, logInfo.signature);
        } catch (err) {
          // eslint-disable-next-line no-console
          console.error('Error handling logs', err);
        }
      }, 'confirmed').then((id) => this.logSubIds.push(id));
    }
  }

  private async handleLogs(programId: PublicKey, signature: string) {
    const tx = await this.connection.getTransaction(signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });
    if (!tx) return;

    const slot = tx.slot.toString();
    const blockTime = tx.blockTime ? new Date(tx.blockTime * 1000) : new Date();

    // Heuristic parsing using pre/post token balances
    const pre = tx.meta?.preTokenBalances || [];
    const post = tx.meta?.postTokenBalances || [];
    if (!pre.length || !post.length) return;

    // Map owner -> mint -> amount change
    const ownerToMintToDelta = new Map<string, Map<string, bigint>>();

    const record = (
      owner: string,
      mint: string,
      preUi: string | undefined,
      postUi: string | undefined,
    ) => {
      const preAmount = BigInt(preUi ?? '0');
      const postAmount = BigInt(postUi ?? '0');
      const delta = postAmount - preAmount;
      if (delta === 0n) return;
      const byMint = ownerToMintToDelta.get(owner) ?? new Map<string, bigint>();
      byMint.set(mint, (byMint.get(mint) ?? 0n) + delta);
      ownerToMintToDelta.set(owner, byMint);
    };

    // Build indices by account index
    const preByIdx = new Map<number, (typeof pre)[number]>();
    for (const b of pre) if (typeof b.accountIndex === 'number') preByIdx.set(b.accountIndex, b);
    const postByIdx = new Map<number, (typeof post)[number]>();
    for (const b of post) if (typeof b.accountIndex === 'number') postByIdx.set(b.accountIndex, b);

    for (const [idx, preBal] of preByIdx.entries()) {
      const postBal = postByIdx.get(idx);
      if (!postBal) continue;
      const owner = preBal.owner || postBal.owner;
      const mint = preBal.mint || postBal.mint || '';
      record(owner, mint, preBal.uiTokenAmount?.amount, postBal.uiTokenAmount?.amount);
    }

    // Find the user with both negative and positive changes → likely initiator
    for (const [owner, mintToDelta] of ownerToMintToDelta.entries()) {
      const negatives: Array<{ mint: string; amt: bigint }> = [];
      const positives: Array<{ mint: string; amt: bigint }> = [];
      for (const [mint, delta] of mintToDelta.entries()) {
        if (delta < 0n) negatives.push({ mint, amt: -delta });
        if (delta > 0n) positives.push({ mint, amt: delta });
      }
      if (!negatives.length || !positives.length) continue;

      // Choose largest magnitude on each side
      negatives.sort((a, b) => (a.amt > b.amt ? -1 : 1));
      positives.sort((a, b) => (a.amt > b.amt ? -1 : 1));
      const fromMint = negatives[0].mint;
      const toMint = positives[0].mint;
      const fromAmount = negatives[0].amt.toString();
      const toAmount = positives[0].amt.toString();

      const exists = await this.swapsService.existsByTxHash(signature);
      if (exists) return;

      const swap = await this.swapsService.createSwap({
        slot,
        timestamp: blockTime,
        userAddress: owner,
        fromToken: fromMint,
        toToken: toMint,
        fromAmount,
        toAmount,
        txHash: signature,
      });

      this.swapsGateway.broadcastSwap({
        programId: programId.toBase58(),
        ...swap,
        fromTokenSymbol: toSymbolOrMint(fromMint),
        toTokenSymbol: toSymbolOrMint(toMint),
      });
      return;
    }
  }
}


