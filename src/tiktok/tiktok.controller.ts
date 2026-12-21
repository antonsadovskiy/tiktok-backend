import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { connectTikTokSchema, type ConnectTikTok } from './tiktok.schemas.js';
import { TikTokService } from './tiktok.service.js';

@Controller('tiktok')
export class TikTokController {
  constructor(private readonly tiktok: TikTokService) {}

  @Get()
  status() {
    return this.tiktok.status();
  }

  @Post('connect')
  @HttpCode(200)
  connect(@Body({ schema: connectTikTokSchema }) body: ConnectTikTok) {
    return this.tiktok.connect(body.username);
  }

  @Post('disconnect')
  @HttpCode(200)
  disconnect() {
    return this.tiktok.disconnect();
  }
}
