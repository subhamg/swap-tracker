export const tokenMintToSymbol: Record<string, string> = {
  // Minimal mapping for common mainnet tokens
  // WSOL (represents native SOL in token accounts)
  'So11111111111111111111111111111111111111112': 'SOL',
  // USDC (Circle)
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': 'USDC',
  // USDT
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB': 'USDT',
};

export function symbolForMint(mint: string): string {
  return tokenMintToSymbol[mint] ?? mint;
}

export function mintForSymbol(symbol: string): string | undefined {
  if (symbol === 'SOL') return 'So11111111111111111111111111111111111111112';
  for (const [mint, sym] of Object.entries(tokenMintToSymbol)) {
    if (sym === symbol) return mint;
  }
  return undefined;
}
