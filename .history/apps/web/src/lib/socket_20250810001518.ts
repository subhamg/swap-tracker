"use client";

import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (socket) return socket;

  const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

  socket = io(apiBase, {
    transports: ["websocket"],
    autoConnect: false, // we'll connect explicitly
  });

  return socket;
}
