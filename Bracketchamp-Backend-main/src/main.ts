import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { StructuredLoggerService } from './common/logger/structured-logger.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new StructuredLoggerService(),
  });

  const httpAdapter = app.getHttpAdapter();
  const instance = httpAdapter?.getInstance?.();
  if (instance && typeof instance.set === 'function') {
    instance.set('trust proxy', 1);
  }

  app.setGlobalPrefix('api', {
    exclude: ['.well-known/{*path}', 'apple-app-site-association'],
  });

  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  const allowedOrigins = new Set<string>();
  const rawOriginCandidates = [
    process.env.FRONTEND_URL,
    process.env.APP_BASE_URL,
    process.env.BACKEND_PUBLIC_URL,
    process.env.APP_URL,
    ...(process.env.CORS_ALLOWED_ORIGINS || '').split(','),
  ];
  for (const candidate of rawOriginCandidates) {
    const trimmed = String(candidate || '').trim();
    if (!trimmed) continue;
    try {
      allowedOrigins.add(new URL(trimmed).origin);
    } catch {
      // Ignore malformed origin entry
    }
  }
  const isProduction = process.env.NODE_ENV === 'production';

  app.enableCors({
    origin: (origin, callback) => {
      // Native mobile apps, curl, and server-to-server requests send no Origin header
      if (!origin) {
        return callback(null, true);
      }
      try {
        const parsedOrigin = new URL(origin);
        if (allowedOrigins.has(parsedOrigin.origin)) {
          return callback(null, true);
        }
        if (
          !isProduction &&
          (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1')
        ) {
          return callback(null, true);
        }
      } catch {
        // Malformed origin rejected below
      }
      return callback(null, false);
    },
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('BracTrac Backend')
    .setDescription('Infrastructure Foundation API documentation (Phase 1)')
    .setVersion('1.0')
    .addTag('Health')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0');
  
  console.log(`🚀 BracTrac Backend is running on: http://localhost:${port}/api/v1`);
  console.log(`📄 Swagger documentation available at: http://localhost:${port}/api/docs`);
}

bootstrap();
