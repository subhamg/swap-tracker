import { Pool } from 'pg';
import { config } from './config.js';
import { v4 as uuidv4 } from 'uuid';
import { SwapEvent, ParsedSwap } from './types.js';

export const pool = new Pool({
  host: config.db.host,
  port: config.db.port,
  database: config.db.database,
  user: config.db.user,
  password: config.db.password,
});

export async function migrate(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS swaps (
      id UUID PRIMARY KEY,
      slot BIGINT NOT NULL,
      timestamp TIMESTAMPTZ NOT NULL,
      user_address TEXT NOT NULL,
      from_token TEXT NOT NULL,
      to_token TEXT NOT NULL,
      from_amount DOUBLE PRECISION NOT NULL,
      to_amount DOUBLE PRECISION NOT NULL,
      tx_hash TEXT UNIQUE NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_swaps_slot ON swaps(slot);
    CREATE INDEX IF NOT EXISTS idx_swaps_timestamp ON swaps(timestamp);
  `);
}

export async function insertSwap(parsed: ParsedSwap): Promise<SwapEvent | null> {
  const id = uuidv4();
  const ts = new Date(parsed.timestamp * 1000);
  try {
    const { rows } = await pool.query(
      `INSERT INTO swaps (id, slot, timestamp, user_address, from_token, to_token, from_amount, to_amount, tx_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (tx_hash) DO NOTHING
       RETURNING *`,
      [
        id,
        parsed.slot,
        ts,
        parsed.userAddress,
        parsed.fromToken,
        parsed.toToken,
        parsed.fromAmount,
        parsed.toAmount,
        parsed.txHash,
      ]
    );
    return rows[0] || null;
  } catch (e) {
    console.error('Insert swap failed', e);
    return null;
  }
}

export async function getLatestSwaps(limit: number): Promise<SwapEvent[]> {
  const { rows } = await pool.query(
    `SELECT * FROM swaps ORDER BY timestamp DESC LIMIT $1`,
    [limit]
  );
  return rows.map((r) => ({
    id: r.id,
    slot: Number(r.slot),
    timestamp: new Date(r.timestamp),
    userAddress: r.user_address,
    fromToken: r.from_token,
    toToken: r.to_token,
    fromAmount: Number(r.from_amount),
    toAmount: Number(r.to_amount),
    txHash: r.tx_hash,
  }));
}


