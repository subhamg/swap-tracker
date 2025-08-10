// lib/useSwaps.ts
"use client";

import { useEffect, useState } from "react";
import { getSocket } from "./socket";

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

export function useSwaps(limit = 10) {
  const [swaps, setSwaps] = useState<Swap[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

    let mounted = true;

    // 1) initial fetch
    (async () => {
      try {
        const r = await fetch(`${apiBase}/swaps/latest`, { cache: "no-store" });
        const data: Swap[] = await r.json();
        if (mounted) setSwaps(data.slice(0, limit));
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    // 2) live updates via socket
    const socket = getSocket();
    socket.connect();

    const onSwap = (payload: Swap) => {
      setSwaps((prev) => [payload, ...prev].slice(0, limit));
    };

    socket.on("swap", onSwap);

    return () => {
      mounted = false;
      socket.off("swap", onSwap);
      // don't .close() here if you share the socket across pages;
      // if this page is the *only* socket user, you can close:
      // socket.close();
    };
  }, [limit]);

  return { swaps, loading };
}
