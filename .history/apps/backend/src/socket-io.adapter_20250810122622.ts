import {    INestApplicationContext } from '@nestjs/common';
import { HttpServer } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Server, ServerOptions } from 'socket.io';

export class SocketIoAdapter extends IoAdapter {
  constructor(private app: INestApplicationContext) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions & { namespace?: string }) {
    // Attach to the SAME Express HTTP server
    const httpServer = this.app.get(HttpServer);

    // Merge your options here; no need to keep your own httpServer field
    const server = new Server(httpServer, {
      path: '/socket.io',                 // <— important: must match the client
      transports: ['websocket', 'polling'],
      cors: {
        origin: ['http://localhost:3000'], // Next.js dev URL
        credentials: true,
      },
      ...(options || {}),
    });

    return server;
  }
}
