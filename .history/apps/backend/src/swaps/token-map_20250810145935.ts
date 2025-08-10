export const tokenMintToSymbol: Record<string, string> = {
  // Common tokens on Solana mainnet
  // SOL is native; for WSOL:
  'So11111111111111111111111111111111111111112': 'SOL',
  // USDC (Mint can vary; canonical circle on Solana):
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
