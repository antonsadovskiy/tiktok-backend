import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  ControlEvent,
  UserOfflineError,
  WebcastEvent,
} from 'tiktok-live-connector';
import { RaceService } from '../race/race.service.js';
import {
  TIKTOK_CONNECTION_FACTORY,
  type TikTokLiveClient,
} from './tiktok.connection.js';
import { TikTokService } from './tiktok.service.js';

type Handler = (event: unknown) => void;

function fakeClient() {
  const handlers = new Map<string, Handler[]>();
  const client: TikTokLiveClient & {
    emit: (event: string, payload?: unknown) => void;
  } = {
    isConnected: false,
    roomId: 'room-1',
    connect: vi.fn(async () => ({
      isConnected: true,
      isConnecting: false,
      roomId: 'room-1',
      roomInfo: null,
      availableGifts: null,
    })),
    disconnect: vi.fn(async () => undefined),
    on: vi.fn((event: string, handler: Handler) => {
      const list = handlers.get(event) ?? [];
      list.push(handler);
      handlers.set(event, list);
      return client;
    }) as TikTokLiveClient['on'],
    emit(event, payload) {
      for (const handler of handlers.get(event) ?? []) handler(payload);
    },
  };
  return client;
}

describe('TikTokService', () => {
  let tiktok: TikTokService;
  let race: RaceService;
  let client: ReturnType<typeof fakeClient>;

  beforeEach(async () => {
    client = fakeClient();
    const module = await Test.createTestingModule({
      providers: [
        TikTokService,
        RaceService,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              ({ TIKTOK_USERNAME: '', SIGN_API_KEY: 'test-key' })[key],
          },
        },
        {
          provide: TIKTOK_CONNECTION_FACTORY,
          useValue: () => client,
        },
      ],
    }).compile();

    tiktok = module.get(TikTokService);
    race = module.get(RaceService);
  });

  afterEach(async () => {
    race.onModuleDestroy();
    await tiktok.disconnect();
  });

  it('connects and turns gifts into race boosts', async () => {
    const status = await tiktok.connect('streamer');
    expect(status.state).toBe('connected');
    expect(status.roomId).toBe('room-1');

    const events: unknown[] = [];
    race.events.subscribe((event) => events.push(event));
    client.emit(WebcastEvent.CHAT, {
      user: { id: '7', displayId: 'anna', nickname: 'Anna' },
      content: '2',
    });
    client.emit(WebcastEvent.GIFT, {
      user: { id: '7', displayId: 'anna', nickname: 'Anna' },
      gift: { type: 2, name: 'TikTok', diamondCount: 1 },
      repeatEnd: 1,
      repeatCount: 1,
    });

    expect(events).toEqual([
      { type: 'join', lane: 1, user: 'anna' },
      {
        type: 'lobby',
        phase: 'waiting',
        players: 1,
        waitUntil: expect.any(Number),
        minPlayers: 2,
        hostLane: null,
      },
      {
        type: 'boost',
        lane: 1,
        delta: 10,
        source: 'gift',
        user: 'anna',
        giftName: 'TikTok',
      },
    ]);
  });

  it('waits when the streamer is offline', async () => {
    client.connect = vi.fn(async () => {
      throw new UserOfflineError('offline');
    });
    const status = await tiktok.connect('streamer');
    expect(status.state).toBe('waiting');
    expect(status.error).toBe('Стример сейчас не в эфире');
  });

  it('marks a dropped connection as waiting', async () => {
    await tiktok.connect('streamer');
    client.emit(ControlEvent.DISCONNECTED, { code: 1006 });
    expect(tiktok.status().state).toBe('waiting');
  });
});
