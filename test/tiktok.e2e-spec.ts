import { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/configure-app.js';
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

describe('TikTok (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(TIKTOK_CONNECTION_FACTORY)
      .useValue(() => fakeClient())
      .compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app as NestExpressApplication);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('/tiktok (GET)', () => {
    return request(app.getHttpServer()).get('/tiktok').expect(200).expect({
      state: 'idle',
      username: '',
      roomId: '',
      error: '',
    });
  });

  it('/tiktok/connect (POST)', () => {
    return request(app.getHttpServer())
      .post('/tiktok/connect')
      .send({ username: 'streamer' })
      .expect(200)
      .expect({
        state: 'connected',
        username: 'streamer',
        roomId: 'room-9',
        error: '',
      });
  });

  it('/tiktok/connect (POST) rejects an empty username', () => {
    return request(app.getHttpServer())
      .post('/tiktok/connect')
      .send({ username: '' })
      .expect(400);
  });
});
