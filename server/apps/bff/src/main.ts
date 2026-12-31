import { json, type RequestHandler } from 'express';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { AppModule } from '@bff/app';
import { registerKnowledgeBodyParser } from '@bff/assistant/middlewares/knowledge-body-parser.middleware';
import { tourPageBodyParser } from '@bff/booking/middlewares/tour-page-body-parser.middleware';
import { registerPaymentWebhookParser } from '@bff/payment/payment.module';

async function bootstrap() {
  try {
    const app = await NestFactory.create(AppModule);

    const globalPrefix = AppModule.CONFIGURATION.GLOBAL_PREFIX;
    const port = AppModule.CONFIGURATION.APP_CONFIG.PORT;

    app.setGlobalPrefix(globalPrefix);
    registerPaymentWebhookParser(app, globalPrefix);
    app.use(tourPageBodyParser(globalPrefix));
    registerKnowledgeBodyParser(app, globalPrefix);
    const taskParser = json({ limit: '3500kb' });
    const parseTask: RequestHandler = (request, response, next) => {
      if (
        request.method === 'POST' &&
        /\/departure-operations\/[^/]+\/(complete|tasks)\/?$/i.test(
          request.path,
        )
      ) {
        return taskParser(request, response, next);
      }

      next();
    };
    app.use(parseTask);
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    app.enableCors({
      origin: '*',
    });

    // Swagger Documentation
    const config = new DocumentBuilder()
      .setTitle('Backend BFF API')
      .setDescription('The Backend BFF API description')
      .setVersion('1.0.0')
      .addBearerAuth()
      .build();

    const documentFactory = () => SwaggerModule.createDocument(app, config);
    SwaggerModule.setup(`${globalPrefix}/docs`, app, documentFactory);

    await app.listen(port);

    Logger.log(
      `🚀 Application is running on: http://localhost:${port}/${globalPrefix}`,
      `📄 Documentation available at: http://localhost:${port}/${globalPrefix}/docs`,
    );
  } catch (error) {
    Logger.error('Application failed to start (bff service):', error);
  }
}

bootstrap();
