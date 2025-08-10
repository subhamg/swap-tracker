import { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { ServerOptions, Server } from 'socket.io';
import { Server as HttpServer } from 'http';

export class SocketIOAdapter extends IoAdapter {
  private serverRef: HttpServer; // <-- renamed to avoid clashing

  constructor(app: INestApplication) {
    super(app);
    this.serverRef = app.getHttpServer();
  }

  override createIOServer(_port: number, options?: ServerOptions) {
    const io = new Server(this.serverRef, {
      path: '/socket.io/',                 // keep identical on client
      cors: { origin: '*' },
      transports: ['websocket', 'polling'],
      ...(options ?? {}),
    });
    return io;
  }
}
