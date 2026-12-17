import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '#src/app.module';
import { loadEnv } from '#src/config/env';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: env.CORS_ORIGIN });
  app.enableShutdownHooks();
  await app.listen(env.PORT, '0.0.0.0');
}

void bootstrap();
