import { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Server, ServerOptions } from 'socket.io';

export class SocketIoAdapter extends IoAdapter {
  constructor(private app: INestApplication) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions) {
    // Works for Express; for Fastify, the raw server is at .server
    const httpServer: any = this.app.getHttpServer();
    const rawHttp = httpServer?.server ?? httpServer;

    const server = new Server(rawHttp, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      cors: { origin: ['http://localhost:3000'], credentials: true },
      ...(options ?? {}),
    });

    return server;
  }
}
