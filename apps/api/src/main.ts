import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import type { Express } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { PinoLoggerService } from './common/logger/pino-logger.service';
import type { AppEnv } from './config/env.schema';

async function bootstrap(): Promise<void> {
  const logger = new PinoLoggerService();
  const app = await NestFactory.create(AppModule, { logger, rawBody: true });

  const config = app.get(ConfigService<AppEnv, true>);
  const nodeEnv = config.get('NODE_ENV', { infer: true });
  const port = config.get('PORT', { infer: true });
  const allowedOrigins = Array.from(
    new Set(
      [
        ...config.get('CORS_ALLOWED_ORIGINS', { infer: true }),
        ...(process.env.WEB_PUBLIC_BASE_URL ? [process.env.WEB_PUBLIC_BASE_URL] : []),
      ]
        .map((item) => item.trim().replace(/\/+$/, ''))
        .filter((item) => item.length > 0 && item !== '*'),
    ),
  );
  const enableSwagger = config.get('ENABLE_SWAGGER', { infer: true });
  const trustProxy = config.get('TRUST_PROXY', { infer: true });

  if (trustProxy) {
    const httpAdapter = app.getHttpAdapter().getInstance() as Express;
    httpAdapter.set('trust proxy', 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      hsts: nodeEnv === 'production' ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );

  app.use(cookieParser());

  app.enableCors({
    origin: (origin, callback) => {
      // Allow server-to-server or mobile requests without an Origin header.
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedOrigins.includes(origin.trim().replace(/\/+$/, ''))) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by CORS policy'), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept-Language',
      'X-Request-Id',
      'X-Client-Platform',
      'X-Portal-Type',
      'X-Requested-With',
      'X-Playback-License',
      'X-Stream-Session',
      'X-Stream-Proof',
      'X-Video-Title',
      'X-Lesson-Id',
      'X-Video-Filename',
    ],
    exposedHeaders: ['X-Request-Id', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'Retry-After'],
  });

  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  // Swagger is automatically disabled in production unless explicitly permitted for temporary internal audits.
  const shouldExposeSwagger =
    enableSwagger && (nodeEnv !== 'production' || process.env.ALLOW_SWAGGER_IN_PRODUCTION === 'true');
  if (shouldExposeSwagger) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('INFINOX Trading Academy API')
      .setDescription(
        'Production REST API (/api/v1) for INFINOX Trading Academy — 3-Portal Isolation, RBAC, 2FA TOTP, Account Tiers, Anti-IDOR, and FXBO-ready core.',
      )
      .setVersion('1.1.0')
      .addBearerAuth()
      .addCookieAuth('infx_admin_at')
      .addCookieAuth('infx_instructor_at')
      .addCookieAuth('infx_client_at')
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
      swaggerOptions: { persistAuthorization: false },
    });
  }

  app.enableShutdownHooks();
  const bindHost = process.env.HOST?.trim();
  if (bindHost && !process.env.PASSENGER_APP_ENV) {
    await app.listen(port, bindHost);
  } else {
    await app.listen(port);
  }
  logger.log(
    {
      event: 'server_started',
      port,
      host: bindHost && !process.env.PASSENGER_APP_ENV ? bindHost : 'default',
      nodeEnv,
      swaggerEnabled: shouldExposeSwagger,
    },
    'Bootstrap',
  );
}

void bootstrap();
