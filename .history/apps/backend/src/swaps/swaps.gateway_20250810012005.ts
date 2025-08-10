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
    this.server.emit('swap', payload);
  }
}
