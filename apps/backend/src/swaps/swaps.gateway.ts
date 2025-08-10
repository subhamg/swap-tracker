import { Injectable, Logger } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer, OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@Injectable()
@WebSocketGateway({ cors: { origin: ['http://localhost:3000'] }, path: '/socket.io', transports: ['websocket', 'polling'] })
export class SwapsGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(SwapsGateway.name);

  @WebSocketServer() server!: Server;

  afterInit(server: Server) {
    this.logger.log(`Socket.io ready at path ${server.path()}`);
  }
  handleConnection(client: Socket) {
    this.logger.log(`client connected: ${client.id}`);
  }
  handleDisconnect(client: Socket) {
    this.logger.log(`client disconnected: ${client.id}`);
  }

  broadcastSwap(payload: unknown) {
    if (!this.server) return;
    this.server.emit('swap', payload);
  }
}
