export type SwapEvent = {
  id: string;
  slot: number;
  timestamp: Date;
  userAddress: string;
  fromToken: string; // mint address
  toToken: string;   // mint address
  fromAmount: number; // human units
  toAmount: number;   // human units
  txHash: string;
};

export type ParsedSwap = Omit<SwapEvent, 'id' | 'timestamp'> & { timestamp: number };


