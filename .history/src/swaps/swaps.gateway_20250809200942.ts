import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway({ cors: { origin: '*' } })
export class SwapsGateway {
  @WebSocketServer()
  server!: Server;

  broadcastSwap(event: unknown) {
    this.server.emit('swap', event);
  }
}


