import { Injectable } from '@nestjs/common';
import {
  TikTokLiveConnection,
  type TikTokLiveConnectionState,
  type TikTokLiveConstructorConnectionOptions,
} from 'tiktok-live-connector';

export const TIKTOK_CONNECTION_FACTORY = Symbol('TIKTOK_CONNECTION_FACTORY');

export type TikTokLiveClient = {
  connect(): Promise<TikTokLiveConnectionState>;
  disconnect(): Promise<void>;
  on(event: string, handler: (payload: any) => void): unknown;
  isConnected: boolean;
  roomId: string;
};

export type TikTokConnectionFactory = (
  username: string,
  apiKey?: string,
) => TikTokLiveClient;

@Injectable()
export class DefaultTikTokConnectionFactory {
  create(username: string, apiKey?: string): TikTokLiveClient {
    const options: TikTokLiveConstructorConnectionOptions = {
      enableExtendedGiftInfo: true,
    };
    if (apiKey) options.apiKey = apiKey;
    return new TikTokLiveConnection(
      username,
      options,
    ) as unknown as TikTokLiveClient;
  }
}
