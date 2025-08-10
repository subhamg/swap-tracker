import {
  Connection,
  PublicKey,
  LogsCallback,
  Commitment,
} from '@solana/web3.js';
import { config } from './config.js';
import { parseSwapFromTx } from './swapParser.js';
import { insertSwap } from './db.js';

export type SwapListener = (swap: ReturnType<typeof parseSwapFromTx>) => void;

export class SolanaWatcher {
  private connection: Connection;
  private dexProgram: PublicKey;
  private lastSlot: number = 0;
  private subscribers: Set<SwapListener> = new Set();

  constructor() {
    this.connection = new Connection(config.solana.httpRpc, {
      wsEndpoint: config.solana.wsRpc,
      commitment: 'confirmed' as Commitment,
    });
    this.dexProgram = new PublicKey(config.solana.dexProgramId);
  }

  getConnection(): Connection {
    return this.connection;
  }

  getLastSlot(): number {
    return this.lastSlot;
  }

  onSwap(listener: SwapListener) {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  }

  async start(): Promise<void> {
    await this.connection.onLogs(
      this.dexProgram,
      async (logs, ctx) => {
        this.lastSlot = ctx.slot;
        const sig = logs.signature;
        if (!sig) return;
        try {
          const tx = await this.connection.getTransaction(sig, {
            maxSupportedTransactionVersion: 0,
            commitment: 'confirmed',
          });
          if (!tx) return;
          const parsed = parseSwapFromTx(tx, this.dexProgram);
          if (!parsed) return;
          const inserted = await insertSwap(parsed);
          if (!inserted) return;
          for (const sub of this.subscribers) sub(parsed);
        } catch (e) {
          console.error('Error handling logs for', sig, e);
        }
      },
      'confirmed'
    );
  }
}


