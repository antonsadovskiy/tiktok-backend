import { Module } from '@nestjs/common';
import { RaceGateway } from '../race/race.gateway.js';
import { RaceModule } from '../race/race.module.js';
import {
  DefaultTikTokConnectionFactory,
  TIKTOK_CONNECTION_FACTORY,
} from './tiktok.connection.js';
import { TikTokController } from './tiktok.controller.js';
import { TikTokService } from './tiktok.service.js';

@Module({
  imports: [RaceModule],
  controllers: [TikTokController],
  providers: [
    DefaultTikTokConnectionFactory,
    {
      provide: TIKTOK_CONNECTION_FACTORY,
      useFactory: (factory: DefaultTikTokConnectionFactory) =>
        factory.create.bind(factory),
      inject: [DefaultTikTokConnectionFactory],
    },
    TikTokService,
    RaceGateway,
  ],
})
export class TikTokModule {}
