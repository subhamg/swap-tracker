import { Injectable } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

@Injectable()
@WebSocketGateway({ cors: { origin: '*' }, path: '/socket.io' })
export class SwapsGateway {
  @WebSocketServer()
  server!: Server;

  broadcastSwap(payload: unknown) {
    if (!this.server) return;
    // Send to all live connections and the default namespace
    this.server.emit('swap', payload);
    for (const [id, socket] of this.server.sockets.sockets) {
      socket.emit('swap', payload);
    }
  }
}
