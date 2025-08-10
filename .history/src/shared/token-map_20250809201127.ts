// Minimal mapping for readability; stored values in DB remain mint addresses
export const MINT_TO_SYMBOL: Record<string, string> = {
  // SOL is native; swaps involve WSOL mint
  // WSOL
  'So11111111111111111111111111111111111111112': 'SOL',
  // USDC (native)
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': 'USDC',
  // USDT
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB': 'USDT',
  // mSOL
  'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So': 'mSOL',
  // RAY
  '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R': 'RAY',
};

export function toSymbolOrMint(mint: string): string {
  return MINT_TO_SYMBOL[mint] ?? mint;
}


