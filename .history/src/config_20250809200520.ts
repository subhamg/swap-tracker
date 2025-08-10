import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '8080', 10),
  solana: {
    httpRpc: process.env.SOLANA_RPC_HTTP || 'https://api.mainnet-beta.solana.com',
    wsRpc: process.env.SOLANA_RPC_WS || 'wss://api.mainnet-beta.solana.com',
    dexProgramId: process.env.DEX_PROGRAM_ID || 'whirLbMiicVdio4qvUfM5KAgBbgwi91RVhQZJ8vYQZx',
  },
  db: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
    database: process.env.POSTGRES_DB || 'solana_swaps',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || 'postgres',
  },
  filters: {
    minNotionalUsd: parseFloat(process.env.MIN_NOTIONAL_USD || '0'),
  },
};


