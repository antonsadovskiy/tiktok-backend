import { Module } from '@nestjs/common';
import { RaceService } from './race.service.js';

@Module({
  providers: [RaceService],
  exports: [RaceService],
})
export class RaceModule {}
