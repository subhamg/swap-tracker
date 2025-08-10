"use client";

import { useEffect, useMemo, useState } from "react";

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

export function useSwaps(limit: number = 10) {
  const [swaps, setSwaps] = useState<Swap[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
    let cleanup = () => {};

    (async () => {
      try {
        const res = await fetch(`${apiBase}/swaps/latest?limit=${limit}`, {
          cache: "no-store",
        });
        const data = await res.json();
        setSwaps(data);
      } catch {
        // ignore initial fetch error
      } finally {
        setLoading(false);
      }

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
        socket.on("connect", () => {
          // console.log("socket connected", socket.id);
        });
        socket.on("swap", (payload: Swap) => {
          setSwaps((prev) => [payload, ...prev].slice(0, limit));
        });
        socket.on("disconnect", () => {
          // console.log("socket disconnected");
        });
        cleanup = () => socket.close();
      } catch {
        // ignore socket errors
      }
    })();

    return () => cleanup();
  }, [limit]);

  return { swaps, loading };
}

// lib/useSwaps.ts
"use client";

import { useEffect, useState } from "react";
import { getSocket } from "./socket";
import { Swap } from "@/types/swap";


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
