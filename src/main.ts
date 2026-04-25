import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';
import { LoggingInterceptor } from './common/logging.interceptor';
import { AppLoggerService } from './common/logger/app-logger.service';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const logger = new AppLoggerService();

  const app = await NestFactory.create(AppModule, { logger });

  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Knowledge Hub')
    .setDescription('API documentation for the Knowledge Hub project')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('doc', app, document);

  const port = process.env.PORT || 4000;
  await app.listen(port);
  logger.log(`Application is running on port ${port}`, 'Bootstrap');

  const shutdown = async (signal: string, error?: Error): Promise<void> => {
    if (error) {
      logger.error(
        `Process error (${signal}): ${error.message}`,
        error.stack,
        'Process',
      );
    } else {
      logger.warn(`Received ${signal}, shutting down gracefully…`, 'Process');
    }
    try {
      await app.close();
    } finally {
      process.exit(1);
    }
  };

  process.on('uncaughtException', (error: Error) => {
    void shutdown('uncaughtException', error);
  });

  process.on('unhandledRejection', (reason: unknown) => {
    const error = reason instanceof Error ? reason : new Error(String(reason));
    void shutdown('unhandledRejection', error);
  });
}
bootstrap();
