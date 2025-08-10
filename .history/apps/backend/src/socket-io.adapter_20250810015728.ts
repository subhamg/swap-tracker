import { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { ServerOptions } from 'socket.io';

export class SocketIOAdapter extends IoAdapter {
  constructor(app: INestApplication) {
    super(app);
  }

  // Ensure consistent path/CORS/transports
  createIOServer(port: number, options?: ServerOptions) {
    const server = super.createIOServer(port, {
      path: '/socket.io',
      cors: { origin: '*' },
      transports: ['websocket', 'polling'],
      ...(options || {}),
    });
    return server;
  }
}


