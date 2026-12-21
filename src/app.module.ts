import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { envSchema } from './config/env.js';
import { TikTokModule } from './tiktok/tiktok.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envSchema,
    }),
    TikTokModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
