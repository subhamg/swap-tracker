
export type Swap = {
    id: string;
    slot: string;
    timestamp: string;
    userAddress: string;
    fromToken: string;
    toToken: string;
    fromAmount: string;
    toAmount: string;
    fromAmountUi?: string;
    toAmountUi?: string;
    txHash: string;
  };