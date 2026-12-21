import { StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WsAdapter } from '@nestjs/platform-ws';
import type { NestExpressApplication } from '@nestjs/platform-express';

export function configureApp(app: NestExpressApplication) {
  const origin =
    app.get(ConfigService).get<string>('FRONTEND_ORIGIN') ??
    'http://localhost:5173';
  app.enableCors({ origin: [origin] });
  app.useWebSocketAdapter(new WsAdapter(app));
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
}
