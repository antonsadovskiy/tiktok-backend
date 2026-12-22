import { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModule } from '@nestjs/testing';
import { WebSocket } from 'ws';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/configure-app.js';
import { RaceService } from './../src/race/race.service.js';
import {
  TIKTOK_CONNECTION_FACTORY,
  type TikTokLiveClient,
} from './../src/tiktok/tiktok.connection.js';

function fakeClient(): TikTokLiveClient {
  return {
    isConnected: true,
    roomId: 'room-9',
    connect: async () => ({
      isConnected: true,
      isConnecting: false,
      roomId: 'room-9',
      roomInfo: null,
      availableGifts: null,
    }),
    disconnect: async () => undefined,
    on: (() => fakeClient()) as TikTokLiveClient['on'],
  };
}

function collectMessages(socket: WebSocket) {
  const messages: Array<{
    type?: string;
    players?: number;
    hostLane?: number | null;
  }> = [];
  socket.on('message', (raw) => {
    const text = Buffer.isBuffer(raw)
      ? raw.toString()
      : Array.isArray(raw)
        ? Buffer.concat(raw).toString()
        : Buffer.from(raw).toString();
    messages.push(JSON.parse(text) as { type?: string; players?: number });
  });
  return messages;
}

function waitForMessage(
  messages: Array<{
    type?: string;
    players?: number;
    hostLane?: number | null;
  }>,
  match: (message: {
    type?: string;
    players?: number;
    hostLane?: number | null;
  }) => boolean,
) {
  return new Promise<{
    type?: string;
    players?: number;
    hostLane?: number | null;
  }>((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      const found = messages.find(match);
      if (found) {
        resolve(found);
        return;
      }
      if (Date.now() - started > 2000) {
        reject(new Error('ws timeout'));
        return;
      }
      setTimeout(tick, 20);
    };
    tick();
  });
}

describe('Race lobby (e2e)', () => {
  let app: INestApplication;
  let port: number;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(TIKTOK_CONNECTION_FACTORY)
      .useValue(() => fakeClient())
      .compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app as NestExpressApplication);
    await app.listen(0);
    const address = app.getHttpServer().address();
    port = typeof address === 'object' && address ? address.port : 0;
  });

  afterEach(async () => {
    await app.close();
  });

  it('sends the lobby snapshot and counts lane choices', async () => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/race`);
    const messages = collectMessages(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('open', () => resolve());
      socket.once('error', reject);
    });

    const snapshot = await waitForMessage(
      messages,
      (message) => message.type === 'lobby',
    );
    expect(snapshot).toMatchObject({
      type: 'lobby',
      phase: 'waiting',
      players: 0,
      waitUntil: null,
      hostLane: null,
    });

    const race = app.get(RaceService);
    const joined = waitForMessage(
      messages,
      (message) => message.type === 'lobby' && message.players === 1,
    );
    race.handleChat({ userId: '1', displayId: 'anna', content: '2' });
    await expect(joined).resolves.toMatchObject({ players: 1 });

    const hostJoined = waitForMessage(
      messages,
      (message) => message.type === 'lobby' && message.players === 2,
    );
    socket.send(JSON.stringify({ type: 'host-join', lane: 4 }));
    await expect(hostJoined).resolves.toMatchObject({
      players: 2,
      hostLane: 4,
    });
    socket.close();
  });
});
