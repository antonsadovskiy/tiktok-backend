import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ControlEvent,
  UserOfflineError,
  WebcastEvent,
  type WebcastChatMessage,
  type WebcastGiftMessage,
  type WebcastLikeMessage,
} from 'tiktok-live-connector';
import { RaceService } from '../race/race.service.js';
import type { TikTokStatus } from '../race/race.types.js';
import {
  TIKTOK_CONNECTION_FACTORY,
  type TikTokConnectionFactory,
  type TikTokLiveClient,
} from './tiktok.connection.js';

const OFFLINE_RETRY_MS = 15_000;
const DROP_RETRY_MS = 5_000;

@Injectable()
export class TikTokService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(TikTokService.name);
  private client: TikTokLiveClient | null = null;
  private username = '';
  private intentionalClose = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private connecting = false;

  constructor(
    private readonly config: ConfigService,
    private readonly race: RaceService,
    @Inject(TIKTOK_CONNECTION_FACTORY)
    private readonly createConnection: TikTokConnectionFactory,
  ) {}

  async onApplicationBootstrap() {
    const username = this.config.get<string>('TIKTOK_USERNAME') ?? '';
    if (!username) {
      this.publish('idle', '', '', '');
      return;
    }
    await this.connect(username);
  }

  async onModuleDestroy() {
    await this.disconnect();
  }

  status(): TikTokStatus {
    return this.race.status();
  }

  async connect(username?: string) {
    const nextUsername = (username ?? this.username).trim().replace(/^@/, '');
    if (!nextUsername) {
      this.publish('error', '', '', 'Укажите ник TikTok');
      return this.status();
    }

    this.clearRetry();
    this.intentionalClose = false;
    this.username = nextUsername;
    await this.closeClient();
    this.publish('connecting', nextUsername, '', '');

    const apiKey = this.config.get<string>('SIGN_API_KEY') ?? '';
    if (!apiKey) {
      this.logger.warn(
        'SIGN_API_KEY is empty: Euler Stream will use anonymous limits',
      );
    }

    const client = this.createConnection(nextUsername, apiKey || undefined);
    this.client = client;
    this.bind(client);
    this.connecting = true;

    try {
      const state = await client.connect();
      if (this.client !== client) return this.status();
      this.publish('connected', nextUsername, state.roomId, '');
      this.logger.log('Connected to TikTok LIVE', {
        username: nextUsername,
        roomId: state.roomId,
      });
    } catch (error) {
      if (this.client !== client) return this.status();
      this.client = null;
      const offline = error instanceof UserOfflineError;
      const message = offline
        ? 'Стример сейчас не в эфире'
        : error instanceof Error
          ? error.message
          : 'Не удалось подключиться к TikTok';
      this.publish(offline ? 'waiting' : 'error', nextUsername, '', message);
      this.logger.warn(message, { username: nextUsername });
      if (!this.intentionalClose) {
        this.scheduleRetry(offline ? OFFLINE_RETRY_MS : DROP_RETRY_MS);
      }
    } finally {
      this.connecting = false;
    }

    return this.status();
  }

  async disconnect() {
    this.intentionalClose = true;
    this.clearRetry();
    await this.closeClient();
    this.publish('idle', this.username, '', '');
    return this.status();
  }

  private bind(client: TikTokLiveClient) {
    client.on(WebcastEvent.CHAT, (event: WebcastChatMessage) => {
      this.race.handleChat({
        userId: event.user?.id,
        displayId: event.user?.displayId,
        nickname: event.user?.nickname,
        content: event.content,
      });
    });
    client.on(WebcastEvent.LIKE, (event: WebcastLikeMessage) => {
      this.race.handleLike({
        userId: event.user?.id,
        displayId: event.user?.displayId,
        nickname: event.user?.nickname,
        count: event.count,
      });
    });
    client.on(WebcastEvent.GIFT, (event: WebcastGiftMessage) => {
      this.race.handleGift({
        userId: event.user?.id,
        displayId: event.user?.displayId,
        nickname: event.user?.nickname,
        giftType: event.gift?.type,
        giftName: event.gift?.name ?? event.extendedGiftInfo?.name,
        repeatEnd: event.repeatEnd,
        repeatCount: event.repeatCount,
        diamondCount:
          event.gift?.diamondCount ?? event.extendedGiftInfo?.diamond_count,
      });
    });
    client.on(ControlEvent.DISCONNECTED, () => {
      if (this.client !== client || this.intentionalClose || this.connecting) {
        return;
      }
      this.client = null;
      this.publish(
        'waiting',
        this.username,
        '',
        'Соединение с эфиром оборвалось',
      );
      this.scheduleRetry(DROP_RETRY_MS);
    });
    client.on(ControlEvent.ERROR, (error: unknown) => {
      const message =
        error instanceof Error ? error.message : 'Ошибка соединения с TikTok';
      this.logger.warn(message);
    });
  }

  private async closeClient() {
    const client = this.client;
    this.client = null;
    if (!client) return;
    try {
      await client.disconnect();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'disconnect failed';
      this.logger.warn(message);
    }
  }

  private scheduleRetry(delay: number) {
    this.clearRetry();
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.connect(this.username);
    }, delay);
  }

  private clearRetry() {
    if (!this.retryTimer) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private publish(
    state: TikTokStatus['state'],
    username: string,
    roomId: string,
    error: string,
  ) {
    this.race.setTikTokStatus({ state, username, roomId, error });
  }
}
