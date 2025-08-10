import { ParsedTransactionWithMeta, PublicKey } from '@solana/web3.js';
import { ParsedSwap } from './types.js';

type TokenBalance = {
  owner: string;
  mint: string;
  amount: number; // human units
};

function indexByOwnerMint(balances: readonly any[]): Map<string, TokenBalance> {
  const map = new Map<string, TokenBalance>();
  for (const b of balances || []) {
    const key = `${b.owner}:${b.mint}`;
    const uiAmount = b.uiTokenAmount?.uiAmount;
    map.set(key, { owner: b.owner, mint: b.mint, amount: uiAmount ?? 0 });
  }
  return map;
}

export function parseSwapFromTx(
  tx: ParsedTransactionWithMeta,
  dexProgramId: PublicKey
): ParsedSwap | null {
  if (!tx.meta || !tx.transaction) return null;
  const feePayer = tx.transaction.message.accountKeys[0].pubkey.toString();
  const slot = tx.slot as number;
  const blockTime = tx.blockTime ?? Math.floor(Date.now() / 1000);
  const signature = tx.transaction.signatures[0];

  // Ensure the DEX program is involved to reduce false positives
  const programKeys = new Set(
    tx.transaction.message.instructions.map((ix: any) => {
      // Handle both compiled and parsed formats
      if ('programId' in ix) return ix.programId.toString();
      const keys = tx.transaction.message.staticAccountKeys || tx.transaction.message.accountKeys;
      const idx = ix.programIdIndex;
      return keys[idx].toString();
    })
  );
  if (!programKeys.has(dexProgramId.toString())) return null;

  // Compare token balances for fee payer owner
  const pre = indexByOwnerMint(tx.meta.preTokenBalances || []);
  const post = indexByOwnerMint(tx.meta.postTokenBalances || []);

  const deltas: TokenBalance[] = [];
  const ownersMints = new Set<string>([...pre.keys(), ...post.keys()]);
  for (const key of ownersMints) {
    const [owner, mint] = key.split(':');
    if (owner !== feePayer) continue;
    const before = pre.get(key)?.amount ?? 0;
    const after = post.get(key)?.amount ?? 0;
    const delta = after - before;
    if (Math.abs(delta) > 0) deltas.push({ owner, mint, amount: delta });
  }

  // Identify from/to by sign of delta
  const negatives = deltas.filter((d) => d.amount < 0).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const positives = deltas.filter((d) => d.amount > 0).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

  if (negatives.length === 0 || positives.length === 0) {
    return null;
  }

  const from = negatives[0];
  const to = positives[0];

  return {
    slot,
    timestamp: blockTime,
    userAddress: feePayer,
    fromToken: from.mint,
    toToken: to.mint,
    fromAmount: Math.abs(from.amount),
    toAmount: Math.abs(to.amount),
    txHash: signature,
  };
}


