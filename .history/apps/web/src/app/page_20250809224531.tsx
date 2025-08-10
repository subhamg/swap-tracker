"use client";
import { useEffect, useState } from "react";

type Swap = {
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

export default function Home() {
  const [swaps, setSwaps] = useState<Swap[]>([]);

  useEffect(() => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
    fetch(`${apiBase}/swaps/latest`)
      .then((r) => r.json())
      .then((data) => setSwaps(data));
  
    let cleanup = () => {};
    (async () => {
      const { io } = await import("socket.io-client"); // named import also ok
      const socket = io(apiBase, { transports: ["websocket"] });
      socket.on("swap", (payload: Swap) => {
        setSwaps((prev) => [payload, ...prev].slice(0, 10));
      });
      cleanup = () => socket.close();
    })();
  
    return () => cleanup();
  }, []);
  

  return (
    <div style={{ maxWidth: 960, margin: "32px auto", padding: 16 }}>
      <h1>Solana Swap Tracker</h1>
      <p>Last 10 swaps</p>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {swaps.map((s) => (
          <li key={s.id} style={{ padding: "8px 0", borderBottom: "1px solid #eee" }}>
            <div style={{ fontSize: 12, color: "#666" }}>
              {new Date(s.timestamp).toLocaleString()} • Slot #{s.slot} • Tx {s.txHash.slice(0, 8)}…
            </div>
            <div style={{ fontFamily: "monospace" }}>
              {s.userAddress.slice(0, 6)}… swapped {s.fromAmountUi ?? s.fromAmount} {s.fromToken} → {s.toAmountUi ?? s.toAmount} {s.toToken}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
