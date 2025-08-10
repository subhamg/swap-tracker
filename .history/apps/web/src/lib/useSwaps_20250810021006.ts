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
        if (mounted) setSwaps(data.slice(0, limit));
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    // 2) live updates via socket (dynamic import to avoid SSR bundling)
    (async () => {
      try {
        const { io } = await import("socket.io-client");
        const socket = io(apiBase, {
          path: "/socket.io/",
          transports: ["websocket", "polling"],
          upgrade: true,
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 1000,
          timeout: 10000,
          withCredentials: false,
        });

        socket.on("connect", () => console.log("socket connected", socket.id));
socket.on("connect_error", (err) => console.error("connect_error", err));
socket.on("error", (err) => console.error("socket error", err));
        const onSwap = (payload: Swap) => {
          setSwaps((prev) => [payload, ...prev].slice(0, limit));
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
