import { Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Subscription } from 'rxjs';
import type { WebSocket, WebSocketServer as WsServer } from 'ws';
import { RaceService } from './race.service.js';
import type { RaceMessage } from './race.types.js';

@WebSocketGateway({ path: '/race' })
export class RaceGateway
  implements OnGatewayConnection, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(RaceGateway.name);
  private events: Subscription | null = null;

  @WebSocketServer()
  server: WsServer;

  constructor(private readonly race: RaceService) {}

  onModuleInit() {
    this.events = this.race.events.subscribe((message) =>
      this.broadcast(message),
    );
  }

  onModuleDestroy() {
    this.events?.unsubscribe();
    this.events = null;
  }

  handleConnection(client: WebSocket) {
    this.send(client, { type: 'status', tiktok: this.race.status() });
    this.send(client, this.race.lobby());
    client.on('message', (raw) => this.handleClientMessage(raw));
  }

  private handleClientMessage(raw: unknown) {
    let payload: unknown;
    try {
      payload = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (!payload || typeof payload !== 'object' || !('type' in payload)) return;
    if (payload.type === 'racing') this.race.markRacing();
    if (payload.type === 'finished') this.race.markFinished();
    if (payload.type === 'dev-start') this.race.forceStart();
    if (
      payload.type === 'host-join' &&
      'lane' in payload &&
      typeof payload.lane === 'number'
    ) {
      this.race.joinHost(payload.lane);
    }
  }

  private broadcast(message: RaceMessage) {
    if (!this.server?.clients) return;
    for (const client of this.server.clients) {
      this.send(client, message);
    }
  }

  private send(client: WebSocket, message: RaceMessage) {
    if (client.readyState !== client.OPEN) return;
    try {
      client.send(JSON.stringify(message));
    } catch (error) {
      const text = error instanceof Error ? error.message : 'send failed';
      this.logger.warn(text);
    }
  }
}
