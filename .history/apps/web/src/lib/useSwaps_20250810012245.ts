"use client";

import { useEffect, useState } from "react";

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
    let socketCleanup = () => {};

    // 1) initial fetch
    (async () => {
      try {
        const r = await fetch(`${apiBase}/swaps/latest?limit=${limit}`, { cache: "no-store" });
        const data: Swap[] = await r.json();
        if (mounted) {
          const ordered = data
            .slice()
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
            .slice(0, limit);
          setSwaps(ordered);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    // 2) live updates via socket (dynamic import to avoid SSR bundling)
    (async () => {
      try {
        const { io } = await import("socket.io-client");
        const socket = io(apiBase, {
          transports: ["websocket"],
          path: "/socket.io",
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 1000,
          timeout: 10000,
          withCredentials: false,
        });
        const onSwap = (payload: Swap) => {
          setSwaps((prev) => {
            const dedup = prev.filter((p) => p.txHash !== payload.txHash);
            dedup.unshift(payload);
            return dedup.slice(0, limit);
          });
        };
        socket.on("swap", onSwap);
        socketCleanup = () => {
          socket.off("swap", onSwap);
          socket.close();
        };
      } catch {
        // ignore
      }
    })();

    return () => {
      mounted = false;
      socketCleanup();
    };
  }, [limit]);

  return { swaps, loading };
}
