// Minimal known tokens. Extend as needed.
export const TOKEN_REGISTRY: Record<string, { symbol: string; decimals: number }> = {
  // USDC (Mainnet)
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB': { symbol: 'USDT', decimals: 6 },
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': { symbol: 'USDC', decimals: 6 },
  // Wrapped SOL
  'So11111111111111111111111111111111111111112': { symbol: 'SOL', decimals: 9 },
};

export function toSymbol(mint: string): string {
  return TOKEN_REGISTRY[mint]?.symbol || mint.slice(0, 8);
}


